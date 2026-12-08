/* fame-privacy-lockdown.js — Verrouillage vie privée, Bunkers OS Zeta v1.0.0 (2026-12-08).
 * Ordre de Steve (2026-12-08) : bloquer sur les 7 applications tout accès aux
 * informations personnelles des utilisateurs, même pour le compte créateur de Steve.
 * Ce module couvre UNIQUEMENT Bunkers OS Zeta.
 *
 * RÈGLE DE PORTÉE — écrite noir sur blanc :
 * - BLOQUÉ : courriel, mot de passe / PIN, téléphone / appareil, localisation,
 *   date de naissance, données et fichiers d'autrui, informations de paiement,
 *   export de données personnelles d'autrui. Aucun accès administrateur ni
 *   créateur aux données personnelles d'autrui, même le compte créateur de Steve.
 *   Le rôle (owner / créateur / admin / client) ne donne JAMAIS accès aux
 *   données personnelles d'un autre utilisateur.
 * - RESTE VISIBLE : nom public / identifiant public, le cas échéant.
 * - RESTE POSSIBLE : chacun voit et modifie SES propres informations
 *   personnelles et SES propres données ; statistiques agrégées anonymes
 *   sans identification.
 *
 * - « Données personnelles = compte connecté seulement » : une donnée
 *   personnelle n'est lisible / modifiable que par le compte auquel elle
 *   appartient (le compte connecté, vérifié côté serveur par la gate).
 * - Masquage : tout champ privé appartenant à un autre utilisateur est
 *   masqué dans le DOM (texte remplacé, jamais affiché en clair).
 * - Refus d'export : toute tentative d'exporter les données personnelles
 *   d'autrui est refusée avant tout envoi / téléchargement.
 * - Journalisation locale : chaque tentative refusée est journalisée en
 *   local SANS contenu privé (action + horodatage seulement, jamais
 *   d'adresse, de valeur ou d'identifiant d'autrui).
 * - Révocation : efface les copies locales de données personnelles
 *   d'autrui (caches, brouillons, blobs chiffrés d'autrui).
 *
 * LIMITE HONNÊTE : protection côté client uniquement. Elle ne remplace pas
 * l'application côté serveur (Kit1) : le serveur doit aussi refuser ces
 * accès (voir SPEC-serveur-vie-privee.md, section Bunkers OS Zeta). Un
 * client modifié ou un appel direct à l'API peut contourner ce module ;
 * seul le serveur peut rendre le blocage réel pour tout le monde.
 * Ce module ne lit, ne stocke et n'envoie JAMAIS de mot de passe ni de PIN.
 */
(function () {
  "use strict";
  var VERSION = "1.0.0";
  var APP = "bunkers-os-zeta";
  var MASK = "[masqué — vie privée]";
  var LOG_KEY = "fame-privacy-denied-log";
  var LOG_MAX = 100;

  /* Champs personnels bloqués pour autrui. Le nom / identifiant PUBLIC
     n'y figure pas : il reste visible (voir PUBLIC_FIELDS). */
  var PRIVATE_FIELDS = [
    "email", "courriel", "password", "motdepasse", "mot_de_passe",
    "pin", "pin1", "pin2", "phone", "telephone", "tel",
    "device", "appareil", "imei", "serial",
    "location", "localisation", "adresse", "address",
    "birthdate", "date_naissance", "naissance",
    "payment", "paiement", "card", "carte", "iban", "paypal",
    "files", "fichiers", "documents", "messages", "historique",
    "stats", "statistiques", "profil_prive", "private_profile"
  ];
  var PUBLIC_FIELDS = ["nom_public", "public_name", "identifiant_public", "public_id", "username", "display_name", "handle"];

  function norm(v) { return String(v == null ? "" : v).trim().toLowerCase(); }
  function isPrivateField(name) {
    var n = norm(name).replace(/[^a-z0-9]/g, "");
    for (var i = 0; i < PRIVATE_FIELDS.length; i++) {
      if (n === PRIVATE_FIELDS[i].replace(/[^a-z0-9]/g, "")) return true;
    }
    return false;
  }
  function isPublicField(name) {
    var n = norm(name).replace(/[^a-z0-9]/g, "");
    for (var i = 0; i < PUBLIC_FIELDS.length; i++) {
      if (n === PUBLIC_FIELDS[i].replace(/[^a-z0-9]/g, "")) return true;
    }
    return false;
  }

  /* Compte connecté : source unique = FamePin (vérifié côté serveur par la
     gate). Aucun rôle ne modifie le résultat : owner / créateur / admin
     n'ont aucun droit supplémentaire ici. */
  var _testUser = null;
  function currentUser() {
    if (_testUser) return _testUser;
    try {
      if (typeof window !== "undefined" && window.FamePin && window.FamePin.getEmail) {
        return norm(window.FamePin.getEmail());
      }
    } catch (e) {}
    return "";
  }
  function isOwn(owner) {
    var me = currentUser();
    if (!me) return false; // sans compte connecté : rien n'est « à moi »
    return norm(owner) !== "" && norm(owner) === me;
  }
  /* canView : seul le propriétaire voit une donnée personnelle. Le rôle
     (même « owner » / créateur Steve) ne donne aucun accès à autrui. */
  function canView(owner, field) {
    if (isPublicField(field)) return true; // nom / identifiant public
    if (!isPrivateField(field)) return true; // champ non personnel
    return isOwn(owner);
  }

  /* ---------- journal local des tentatives refusées (sans contenu privé) ---------- */
  function _store() {
    try {
      if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
    } catch (e) {}
    return null;
  }
  function logDenied(action) {
    var entry = { ts: new Date().toISOString(), app: APP, action: String(action || "acces-refuse"), cible: "autrui" };
    try {
      var s = _store(); if (!s) return entry;
      var log = [];
      try { log = JSON.parse(s.getItem(LOG_KEY) || "[]"); if (!Array.isArray(log)) log = []; } catch (e) { log = []; }
      log.push(entry);
      while (log.length > LOG_MAX) log.shift();
      s.setItem(LOG_KEY, JSON.stringify(log));
    } catch (e) {}
    return entry;
  }
  function getDeniedLog() {
    try {
      var s = _store(); if (!s) return [];
      var log = JSON.parse(s.getItem(LOG_KEY) || "[]");
      return Array.isArray(log) ? log : [];
    } catch (e) { return []; }
  }

  /* ---------- masquage ---------- */
  function maskValue() { return MASK; }
  function scrubObject(obj, owner) {
    if (obj == null || typeof obj !== "object") return obj;
    if (Array.isArray(obj)) return obj.map(function (v) { return scrubObject(v, owner); });
    var out = {};
    Object.keys(obj).forEach(function (k) {
      var v = obj[k];
      if (isPrivateField(k) && !isOwn(owner)) { out[k] = MASK; return; }
      out[k] = (v && typeof v === "object") ? scrubObject(v, owner) : v;
    });
    return out;
  }
  function scrubElement(el) {
    if (!el || !el.getAttribute) return false;
    var owner = el.getAttribute("data-fame-owner") || "";
    var field = el.getAttribute("data-fame-private-field") || el.getAttribute("data-fame-field") || "";
    var isPrivateEl = el.hasAttribute("data-fame-private") || isPrivateField(field);
    if (!isPrivateEl) return false;
    if (isOwn(owner)) return false; // mes propres données : affichées
    if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") el.value = "";
    else el.textContent = MASK;
    el.setAttribute("data-fame-masked", "1");
    logDenied("affichage-masque:" + (field ? norm(field).replace(/[^a-z0-9-]/g, "") : "champ-prive"));
    return true;
  }
  function scrubDocument(doc) {
    doc = doc || (typeof document !== "undefined" ? document : null);
    if (!doc || !doc.querySelectorAll) return 0;
    var n = 0;
    var els = doc.querySelectorAll("[data-fame-private], [data-fame-private-field]");
    for (var i = 0; i < els.length; i++) if (scrubElement(els[i])) n++;
    return n;
  }

  /* ---------- refus d'export ---------- */
  function guardExport(owner, kind) {
    if (isOwn(owner)) return { allowed: true };
    logDenied("export-refuse:" + (kind ? norm(kind).replace(/[^a-z0-9-]/g, "") : "donnees-personnelles"));
    return { allowed: false, reason: "Export refusé : les données personnelles d'autrui sont bloquées, même pour le compte créateur." };
  }
  function guardRead(owner, field) {
    if (canView(owner, field)) return { allowed: true };
    logDenied("lecture-refusee:" + (field ? norm(field).replace(/[^a-z0-9-]/g, "") : "champ-prive"));
    return { allowed: false, reason: "Accès refusé : données personnelles d'autrui." };
  }

  /* ---------- révocation : efface les copies locales de données d'autrui ---------- */
  var OWN_KEYS = ["zeta-last-activity", "zeta-had-session", "zeta-stay-signed-in", "zeta-landing-lang", "fame-login-skipped-v1"];
  var OTHER_KEY_RE = /(autrui|other|others|_others|users-list|liste-utilisateurs|cache-utilisateurs|user-cache)/i;
  function revoke() {
    var removed = [];
    var me = currentUser();
    ["localStorage", "sessionStorage"].forEach(function (storeName) {
      var store = null;
      try { store = (typeof window !== "undefined") ? window[storeName] : null; } catch (e) {}
      if (!store) return;
      var keys = [];
      try { for (var i = 0; i < store.length; i++) keys.push(store.key(i)); } catch (e) {}
      keys.forEach(function (k) {
        if (!k || OWN_KEYS.indexOf(k) !== -1 || k === LOG_KEY) return;
        var val = null;
        try { val = store.getItem(k); } catch (e) {}
        var isOther = OTHER_KEY_RE.test(k);
        if (!isOther && val) {
          /* Copie locale contenant le courriel d'un autre utilisateur
             dans un champ personnel -> copie d'autrui, à effacer. */
          try {
            var parsed = JSON.parse(val);
            var hay = JSON.stringify(parsed);
            var m = hay.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi);
            if (m) {
              for (var j = 0; j < m.length; j++) {
                if (me && norm(m[j]) !== me) { isOther = true; break; }
                if (!me) { isOther = true; break; }
              }
            }
          } catch (e) { /* valeur non JSON : on ne touche pas sans indice */ }
        }
        if (isOther) { try { store.removeItem(k); removed.push(storeName + ":" + k); } catch (e) {} }
      });
    });
    try { if (typeof document !== "undefined") scrubDocument(document); } catch (e) {}
    return { removed: removed, count: removed.length };
  }

  var api = {
    version: VERSION, app: APP,
    PRIVATE_FIELDS: PRIVATE_FIELDS.slice(), PUBLIC_FIELDS: PUBLIC_FIELDS.slice(),
    MASK: MASK,
    currentUser: currentUser, isOwn: isOwn, canView: canView,
    isPrivateField: isPrivateField, isPublicField: isPublicField,
    maskValue: maskValue, scrubObject: scrubObject,
    scrubElement: scrubElement, scrubDocument: scrubDocument,
    guardExport: guardExport, guardRead: guardRead,
    logDenied: logDenied, getDeniedLog: getDeniedLog, revoke: revoke,
    /* Test uniquement : fixer le compte connecté sans FamePin. */
    _setTestUser: function (email) { _testUser = norm(email || ""); },
    scope: "BLOQUÉ: courriel, mot de passe/PIN, téléphone/appareil, localisation, date de naissance, données et fichiers d'autrui, informations de paiement, export de données personnelles d'autrui — même pour le compte créateur de Steve. RESTE VISIBLE: nom public / identifiant public. RESTE POSSIBLE: chacun voit et modifie SES propres informations et SES propres données ; statistiques agrégées anonymes."
  };

  if (typeof window !== "undefined") {
    window.FamePrivacyLockdown = api;
    var boot = function () {
      try { scrubDocument(document); } catch (e) {}
      try {
        if (typeof MutationObserver !== "undefined" && document.body) {
          var obs = new MutationObserver(function (muts) {
            muts.forEach(function (m) {
              for (var i = 0; i < m.addedNodes.length; i++) {
                var n = m.addedNodes[i];
                if (n && n.nodeType === 1) {
                  if (n.hasAttribute && (n.hasAttribute("data-fame-private") || n.hasAttribute("data-fame-private-field"))) scrubElement(n);
                  if (n.querySelectorAll) {
                    var els = n.querySelectorAll("[data-fame-private], [data-fame-private-field]");
                    for (var j = 0; j < els.length; j++) scrubElement(els[j]);
                  }
                }
              }
            });
          });
          obs.observe(document.body, { childList: true, subtree: true });
        }
      } catch (e) {}
      try { document.addEventListener("fame-pin:logout", function () { api.revoke(); }); } catch (e) {}
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
    else boot();
  }
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
