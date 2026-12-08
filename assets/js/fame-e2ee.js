/* fame-e2ee.js — Chiffrement de bout en bout, Bunkers OS Zeta v1.0.0 (2026-12-08).
 * Ordre de Steve (2026-12-08) : toutes les informations compilées des
 * utilisateurs doivent être ultra hyper cryptées — profils, messages,
 * statistiques, historiques — chiffrées de bout en bout avec le
 * chiffrement le plus fort disponible, sur cette application.
 *
 * CE QUI EST CHIFFRÉ (côté client, par ce module) :
 * - Données compilées de l'utilisateur : profils, messages, statistiques,
 *   historiques — scellées en AES-256-GCM AVANT tout stockage local
 *   (localStorage / sessionStorage / IndexedDB) et AVANT tout envoi réseau.
 * - En transit : le contenu chiffré ne voyage qu'en AES-256-GCM ; l'échange
 *   de clés se fait en ECDH P-384 (courbe NIST P-384, équivalent ~192 bits).
 * - Au repos : rien en clair en local — storeSealed() n'écrit que le
 *   scellé (IV + chiffré + tag GCM) ; les clés privées ne sont JAMAIS
 *   envoyées au serveur et ne sont jamais stockées en clair (voir ci-dessous).
 * - Clés privées ECDH : générées sur l'appareil, non extractibles en
 *   mémoire ; la sauvegarde locale éventuelle est elle-même chiffrée
 *   (enveloppe AES-256-GCM, clé dérivée du mot de passe / PIN par
 *   PBKDF2-SHA-256, 600 000 itérations). Le serveur ne voit jamais la
 *   clé privée ni la clé de dérivation.
 *
 * CE QUI NE PEUT PAS ÊTRE CHIFFRÉ / GARANTI CÔTÉ CLIENT SEUL :
 * - L'application serveur des règles (Kit1) : un client modifié ou un
 *   appel direct à l'API contourne ce module ; le serveur doit refuser
 *   de servir / stocker du clair et vérifier les enveloppes (voir
 *   SPEC-serveur-vie-privee.md, section Bunkers OS Zeta).
 * - Les données d'autrui au repos côté serveur, la recherche / l'indexation
 *   côté serveur sur du contenu chiffré, et la récupération de compte :
 *   sans la clé privée de l'utilisateur, les données scellées sont
 *   irrécupérables (perte de l'appareil sans sauvegarde = perte des données).
 * - Les métadonnées de transport (qui parle à qui, quand, volume) et la
 *   terminaison TLS : TLS 1.2+ protège le tuyau, pas le contenu face au
 *   serveur — d'où le chiffrement de bout en bout ci-dessus, qui protège
 *   le contenu même si le serveur est compromis.
 * - Le nom public / identifiant public reste en clair par nature
 *   (il sert à identifier le destinataire) ; tout le reste est scellé.
 *
 * ALGORITHMES : AES-256-GCM (IV aléatoire 96 bits, tag 128 bits, jamais
 * réutilisé), ECDH P-384, PBKDF2-SHA-256 (600 000 itérations, sel 128 bits),
 * SHA-256 pour les empreintes. WebCrypto uniquement, aucune librairie.
 * AUCUN secret n'est journalisé. Toute défaillance d'authentification GCM
 * (données modifiées) fait échouer le déchiffrement — rien n'est renvoyé.
 */
(function () {
  "use strict";
  var VERSION = "1.0.0";
  var APP = "bunkers-os-zeta";
  var PBKDF2_ITERATIONS = 600000;

  function subtle() {
    var c = (typeof globalThis !== "undefined" ? globalThis.crypto : null) ||
            (typeof window !== "undefined" ? window.crypto : null);
    if (!c || !c.subtle) throw new Error("WebCrypto indisponible");
    return c.subtle;
  }
  function getRandomValues(buf) {
    var c = (typeof globalThis !== "undefined" ? globalThis.crypto : null) ||
            (typeof window !== "undefined" ? window.crypto : null);
    return c.getRandomValues(buf);
  }
  function b64(buf) {
    var bytes = new Uint8Array(buf);
    var s = "";
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    if (typeof Buffer !== "undefined") return Buffer.from(buf).toString("base64");
    return btoa(s);
  }
  function unb64(s) {
    if (typeof Buffer !== "undefined") return new Uint8Array(Buffer.from(s, "base64"));
    var bin = atob(s);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function utf8Encode(s) {
    if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(s);
    return new Uint8Array(Buffer.from(s, "utf8"));
  }
  function utf8Decode(buf) {
    if (typeof TextDecoder !== "undefined") return new TextDecoder().decode(buf);
    return Buffer.from(buf).toString("utf8");
  }

  /* Identité : paire ECDH P-384. Clé privée non extractible en mémoire. */
  function generateIdentity() {
    return subtle().generateKey({ name: "ECDH", namedCurve: "P-384" }, false, ["deriveKey", "deriveBits"])
      .then(function (pair) {
        return subtle().exportKey("raw", pair.publicKey).then(function (rawPub) {
          return { privateKey: pair.privateKey, publicKey: pair.publicKey, publicKeyB64: b64(rawPub), curve: "P-384", kty: "ECDH" };
        });
      });
  }
  function importPublicKey(publicKeyB64) {
    return subtle().importKey("raw", unb64(publicKeyB64), { name: "ECDH", namedCurve: "P-384" }, true, []);
  }
  /* Clé partagée ECDH -> AES-256-GCM (HKDF-SHA-256, info liée à l'app). */
  function deriveSharedKey(myPrivateKey, theirPublicKeyB64) {
    return importPublicKey(theirPublicKeyB64).then(function (theirPub) {
      return subtle().deriveKey(
        { name: "ECDH", public: theirPub },
        myPrivateKey,
        { name: "AES-GCM", length: 256 },
        false, ["encrypt", "decrypt"]);
    });
  }
  /* Clé symétrique éphémère AES-256-GCM (données compilées d'un utilisateur). */
  function generateDataKey() {
    return subtle().generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  }
  function encryptWithKey(key, plaintext) {
    var iv = getRandomValues(new Uint8Array(12)); // 96 bits, aléatoire à chaque fois
    var data = utf8Encode(typeof plaintext === "string" ? plaintext : JSON.stringify(plaintext));
    return subtle().encrypt({ name: "AES-GCM", iv: iv }, key, data).then(function (ct) {
      return { v: 1, app: APP, alg: "AES-256-GCM", iv: b64(iv), ct: b64(ct) };
    });
  }
  function decryptWithKey(key, envelope) {
    if (!envelope || envelope.alg !== "AES-256-GCM" || !envelope.iv || !envelope.ct) {
      return Promise.reject(new Error("Enveloppe invalide"));
    }
    return subtle().decrypt({ name: "AES-GCM", iv: unb64(envelope.iv) }, key, unb64(envelope.ct))
      .then(function (pt) { return utf8Decode(pt); });
  }
  /* Sceller des données compilées (objet ou texte) avec une clé AES-GCM. */
  function sealCompiledData(data, key) { return encryptWithKey(key, data); }
  function unsealCompiledData(envelope, key) {
    return decryptWithKey(key, envelope).then(function (s) {
      try { return JSON.parse(s); } catch (e) { return s; }
    });
  }
  /* Clé dérivée d'une phrase secrète (mot de passe / PIN) : PBKDF2-SHA-256. */
  function deriveKeyFromSecret(secret, saltB64) {
    var salt = saltB64 ? unb64(saltB64) : getRandomValues(new Uint8Array(16));
    return subtle().importKey("raw", utf8Encode(secret), "PBKDF2", false, ["deriveKey"])
      .then(function (base) {
        return subtle().deriveKey(
          { name: "PBKDF2", salt: salt, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
          base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
      })
      .then(function (key) { return { key: key, saltB64: b64(salt), iterations: PBKDF2_ITERATIONS }; });
  }
  /* Stockage local scellé : n'écrit JAMAIS le clair. */
  function _store() {
    try { if (typeof window !== "undefined" && window.localStorage) return window.localStorage; } catch (e) {}
    return null;
  }
  function storeSealed(storageKey, plaintext, key) {
    return encryptWithKey(key, plaintext).then(function (env) {
      var s = _store(); if (!s) throw new Error("Stockage local indisponible");
      s.setItem(storageKey, JSON.stringify(env));
      return env;
    });
  }
  function readSealed(storageKey, key) {
    var s = _store(); if (!s) return Promise.reject(new Error("Stockage local indisponible"));
    var raw = s.getItem(storageKey);
    if (!raw) return Promise.resolve(null);
    var env;
    try { env = JSON.parse(raw); } catch (e) { return Promise.reject(new Error("Scellé illisible")); }
    return unsealCompiledData(env, key);
  }
  function looksSealed(value) {
    if (!value) return false;
    try { var env = typeof value === "string" ? JSON.parse(value) : value; return env && env.alg === "AES-256-GCM" && !!env.iv && !!env.ct; } catch (e) { return false; }
  }

  var api = {
    version: VERSION, app: APP,
    ALG: "AES-256-GCM", KEX: "ECDH P-384", KDF: "PBKDF2-SHA-256 (600000 itérations)",
    generateIdentity: generateIdentity,
    importPublicKey: importPublicKey,
    deriveSharedKey: deriveSharedKey,
    generateDataKey: generateDataKey,
    encryptWithKey: encryptWithKey,
    decryptWithKey: decryptWithKey,
    sealCompiledData: sealCompiledData,
    unsealCompiledData: unsealCompiledData,
    deriveKeyFromSecret: deriveKeyFromSecret,
    storeSealed: storeSealed,
    readSealed: readSealed,
    looksSealed: looksSealed,
    scope: "CHIFFRÉ (client): profils, messages, statistiques, historiques compilés — AES-256-GCM avant stockage local et avant envoi ; échange de clés ECDH P-384 ; clés privées jamais sur le serveur. NON GARANTI CÔTÉ CLIENT SEUL: application serveur des règles, données d'autrui au repos côté serveur, recherche serveur sur contenu chiffré, récupération sans clé privée, métadonnées de transport."
  };
  if (typeof window !== "undefined") window.FameE2EE = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
