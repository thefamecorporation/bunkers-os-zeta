/* zeta-access-gate.js — Acces Bunkers OS Zeta reserve aux comptes inscrits (Steve, 2026-12-07).
 * Adapte de zeta-access-gate.js v1.1 (OMEGA AI, commits 9a6f619 / befd45d) :
 * meme principe — boite de connexion flottante auto-ouverte + blocage sans
 * compte actif VERIFIE COTE SERVEUR — applique au navigateur Zeta de Bunkers OS.
 * - La boite de connexion flottante s'ouvre AUTOMATIQUEMENT a l'ouverture
 *   de la page quand l'utilisateur n'est pas connecte / compte non verifie.
 *   Tant que l'acces n'est pas verifie, SEULE cette boite est visible :
 *   le navigateur Zeta (onglets, barre d'adresse, vue, Bouclier) est masque.
 * - v1.1 (Steve, 2026-12-07) : boite de RECONNEXION MANUELLE + session
 *   gardee 1 HEURE apres le dernier travail. Quand l'utilisateur a deja
 *   une session mais qu'elle n'est plus active / a expire (plus d'1 h sans
 *   activite, ou rejet cote serveur), une boite « Se reconnecter » est
 *   proposee a l'ouverture : l'utilisateur CLIQUE pour se reconnecter,
 *   aucune reconnexion automatique silencieuse n'est tentee. Tant que le
 *   retour a lieu dans l'heure qui suit le dernier travail et que la
 *   session FamePin est encore vivante, l'utilisateur reste connecte sans
 *   devoir se reconnecter.
 * - v1.2 (Steve, 2026-12-07) : boite SIMPLE et COMPACTE, style Zeta de
 *   l'image de reference (Bunkers OS Zeta — Secure Login) : fond noir,
 *   bordure fine rouge, COINS COUPES en biseau (clip-path), 340 px max,
 *   bouclier Fame Software + « BUNKERS OS ZETA » en capitales + « Connexion
 *   requise » en rouge, champs sombres avec icones (personne / cadenas,
 *   oeil pour le mot de passe), double PIN (PIN 1 + PIN 2 cote a cote),
 *   case « Rester connecté », gros bouton rouge « Se connecter », ligne
 *   de securite en bas. Connexion en haut, inscription repliée en dessous
 *   (« Créer un compte »), pied de boite en petits liens texte
 *   (« Mot de passe oublié », « PIN oublié », « Se reconnecter »).
 *   Aucun texte long. Aucun bouton Passer/Skip : fermer la boite la
 *   rouvre avec « Connexion requise ». Les claviers numeriques PIN sont
 *   masques dans la modale (saisie au clavier dans les cases) pour garder
 *   la boite courte ; la logique PIN (fame-pin.js) n'est pas touchee.
 *   La case « Rester connecté » est cochee par defaut (= comportement
 *   existant : connecte pendant l'utilisation, deconnexion auto apres
 *   1 h sans utilisation) ; decochée, elle supprime seulement la reprise
 *   silencieuse a la reouverture (reconnexion manuelle demandee) et ne
 *   contourne JAMAIS la regle d'1 h. L'appareil de confiance de Steve
 *   (fame-trusted-device.js) garde ses propres regles, inchangees.
 * - LIMITE HONNETE : les jetons FamePin vivent en sessionStorage et les
 *   sessions serveur durent 15 min (voir assets/fame-pin.js) : fermer
 *   l'onglet efface le jeton, donc la reconnexion complete (compte + PIN)
 *   reste necessaire apres une fermeture d'onglet tant que le serveur
 *   n'offre pas de session d'1 h / de rafraichissement. Ce fichier ne
 *   garde que l'horodatage de derniere activite (jamais un jeton ni un
 *   secret) et n'invente jamais un compte actif : seul le serveur
 *   (GET /api/pin/status avec X-Login-Session) valide l'acces.
 * - Le navigateur Zeta est bloque tant qu'aucun compte actif n'est VERIFIE
 *   COTE SERVEUR (GET /api/pin/status avec X-Login-Session). Si le serveur
 *   ne peut pas verifier, l'acces reste bloque avec un message clair.
 * - Aucun identifiant ni PIN n'est lu, stocke ou envoye ici : la connexion
 *   et les PIN passent par FamePin (assets/fame-pin.js), deja en place.
 *   Ce fichier ne fait que verifier la session et verrouiller l'interface.
 * - Particularite Bunkers : fame-pin.js ouvre deja sa propre boite de
 *   connexion (openLoginBox, auto-ouverture 900 ms, contournable par
 *   fermeture / « passer »). Pour ne pas avoir deux boites, le gate pose
 *   le marqueur de contournement fame-login-skipped-v1 en sessionStorage
 *   des le demarrage : la boite FamePin ne s'ouvre plus d'elle-meme, et
 *   c'est le gate qui affiche la section #fame-pin dans sa propre modale.
 *   Le menu « Sections / Écosystème » (liens vers les autres applications)
 *   a ete retire de index.html : Bunkers OS n'affiche plus que Zeta.
 * - Les amenagements compacts (icones, oeil, case a cocher, repli
 *   inscription, PIN cote a cote) sont poses par le gate dans la section
 *   #fame-pin quand elle entre dans la modale, et RETIRES quand elle en
 *   sort (unlock) : la page elle-meme n'est pas modifiee.
 * - v1.3 (2026-12-08, Safe Browsing) : la boite de connexion n'apparait
 *   plus a l'ouverture. La page s'ouvre sur un accueil neutre (section
 *   #zeta-landing dans index.html) avec un bouton « Se connecter » ; la
 *   section #fame-pin n'est plus dans le HTML servi — son balisage vit
 *   dans assets/fame-pin-template.js, charge UNIQUEMENT apres le clic
 *   (ensurePinSection), puis FamePin.init() est appele une fois. Sans
 *   session, aucune modale ne s'ouvre a l'arrivee ; si une session est
 *   deja active, l'application s'ouvre normalement sans boite.
 *   LIMITE : le balisage du formulaire existe dans le fichier JS (chaine
 *   de caracteres), mais il n'est ni dans le HTML servi, ni telecharge,
 *   ni injecte dans le DOM avant le clic.
 */
(function () {
  "use strict";
  var SERVER = "https://fame-server.thastevefame.workers.dev";
  var APP = "bunkers-os-zeta";
  /* Appareil de confiance de Steve (owner) — voir assets/fame-trusted-device.js. */
  function trusted() { return window.FameTrustedDevice || null; }
  var SESSION_KEEP_MS = 3600000; // 1 heure apres le dernier travail
  var LS_LAST_ACTIVITY = "zeta-last-activity"; // horodatage (ms) — jamais un jeton
  var LS_HAD_SESSION = "zeta-had-session"; // "1" si une session a deja ete ouverte ici
  var LS_STAY_SIGNED_IN = "zeta-stay-signed-in"; // "0" = reprise silencieuse refusee ; defaut coche (comportement existant)
  var ACTIVITY_THROTTLE_MS = 30000;
  var lastActivityWrite = 0;
  var locked = true, verifiedOnce = false, overlay = null, pinSection = null, pinPlaceholder = null, reconnectMode = false;
  var pinTemplateLoading = false, pinInitDone = false, pinPendingCbs = [];

  /* Phase 0.1 (2026-12-08) — sondage PIN allege : plus de minuteur fixe
     a 60 s vers le Worker (GET /api/pin/status). Onglet visible : la
     verification serveur part sur activite seulement (au plus 1x / 5 min).
     Onglet masque : 1 verification / 5 min. Trafic Worker divise par 5.
     Le battement du verrou local (localStorage, 0 requete Worker) garde
     son rythme : il ne depend pas du sondage. */
  var VERIFY_IDLE_MS = 5 * 60 * 1000;       // 5 min : onglet inactif
  var VERIFY_ACTIVE_MIN_MS = 5 * 60 * 1000; // 5 min : delai minimal entre 2 verifications sur activite
  var lastServerVerifyAt = 0;               // horodatage de la derniere verification serveur

  function periodicServerCheck() {
    if (!verifiedOnce) return;
    if (locked && reconnectMode) return; // boite manuelle : on attend le clic « Se reconnecter »
    if (!locked && sessionKeptExpired()) {
      /* Session expiree : on efface le jeton local avant de verrouiller
         (comme ci-dessus), sinon la modale n'affiche plus le formulaire. */
      var pin = pinApi();
      if (pin && pin.isLoggedIn && pin.isLoggedIn() && pin.logout) { try { pin.logout(); } catch (e) {} }
      lock("session-expired"); return;
    }
    if (window.FameTrustedDevice) FameTrustedDevice.maybeRefresh(); // appareil de confiance : rafraîchissement anticipé (404 tant que le backend ne l'offre pas)
    lastServerVerifyAt = Date.now();
    verify(false);
  }

  function serverCheckOnActivity() {
    if (document.hidden || !verifiedOnce) return;
    var now = Date.now();
    if (now - lastServerVerifyAt < VERIFY_ACTIVE_MIN_MS) return;
    periodicServerCheck();
  }
  var compactDone = false, signupPrevHidden = false;
  /* Bouclier existant de Bunkers OS (bouton « Bouclier » de index.html),
     icones personne / cadenas / oeil — SVG en ligne, aucun asset externe. */
  var SVG_SHIELD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 3v5c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10V6z"/><path d="M9 12l2 2 4-4"/></svg>';
  var SVG_PERSON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg>';
  var SVG_LOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="1"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
  var SVG_EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>';
  var STR = {
    fr: {
      loginRequired: "Connexion requise",
      notLoggedIn: "Vous n'êtes pas connecté. Connectez-vous ou créez un compte ci-dessous.",
      sessionInvalid: "Votre session n'est plus valable côté serveur. Reconnectez-vous.",
      serverDown: "Vérification impossible : le serveur ne répond pas. Accès bloqué — réessayez dans un instant, aucune connexion n'est accordée sans vérification.",
      closeBlocked: "Connexion requise : Bunkers OS Zeta est réservé aux comptes inscrits et actifs.",
      close: "Fermer",
      sessionExpired: "Votre session a expiré après 1 heure sans activité (ou n'est plus valable côté serveur). Cliquez sur « Se reconnecter ».",
      reconnect: "Se reconnecter",
      staySignedIn: "Rester connecté",
      createAccount: "Créer un compte",
      hideSignup: "Masquer l'inscription",
      forgotPassword: "Mot de passe oublié",
      forgotPin: "PIN oublié",
      forgotPasswordHint: "Mot de passe oublié : seul l'administrateur (Steve) peut le réinitialiser. Contactez-le par votre canal habituel.",
      pinResetHint: "Seul l'administrateur (Steve) peut réinitialiser les PIN. Contactez-le par votre canal habituel : il réinitialisera vos PIN, puis vous pourrez en définir de nouveaux après connexion.",
      showPassword: "Afficher le mot de passe",
      loginSubmit: "Se connecter",
      landingServerDown: "Le service de connexion ne répond pas pour le moment — réessayez dans un instant.",
      verifyPinsSubmit: "Vérifier mes PIN",
      createAccountSubmit: "Créer mon compte"
    },
    en: {
      loginRequired: "Login required",
      notLoggedIn: "You are not signed in. Sign in or create an account below.",
      sessionInvalid: "Your session is no longer valid on the server. Please sign in again.",
      serverDown: "Verification impossible: the server is not answering. Access blocked — try again in a moment; no access is granted without verification.",
      closeBlocked: "Sign-in required: Bunkers OS Zeta is for registered, active accounts only.",
      close: "Close",
      sessionExpired: "Your session expired after 1 hour without activity (or is no longer valid on the server). Click “Reconnect”.",
      reconnect: "Reconnect",
      staySignedIn: "Stay signed in",
      createAccount: "Create an account",
      hideSignup: "Hide sign-up",
      forgotPassword: "Forgot password",
      forgotPin: "Forgot PIN",
      forgotPasswordHint: "Forgot your password: only the administrator (Steve) can reset it. Contact him through your usual channel.",
      pinResetHint: "Only the administrator (Steve) can reset PINs. Contact him through your usual channel: he will reset your PINs, then you can set new ones after signing in.",
      showPassword: "Show password",
      loginSubmit: "Connect",
      landingServerDown: "The sign-in service is not answering right now — please try again in a moment.",
      verifyPinsSubmit: "Verify my PINs",
      createAccountSubmit: "Create my account"
    }
  };
  /* Ligne de securite en bas de boite, reprise telle quelle de l'image. */
  var SECURE_LINE = "Encrypted Session \u2022 Quantum TLS 1.4 \u2022 Do not share your access credentials";
  function lang() { return (document.documentElement.lang || "fr").slice(0, 2) === "en" ? "en" : "fr"; }
  function t(k) { return STR[lang()][k] || STR.fr[k]; }
  function $(id) { return document.getElementById(id); }
  function pinApi() { return window.FamePin || null; }

  /* Session gardee 1 h : on ne stocke que des horodatages / un marqueur,
     jamais un jeton, un mot de passe ou un PIN. */
  function lsGet(k) { try { return window.localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { window.localStorage.removeItem(k); } catch (e) {} }
  function hadSession() { return lsGet(LS_HAD_SESSION) === "1"; }
  function markHadSession() { lsSet(LS_HAD_SESSION, "1"); }
  function clearSessionMarkers() { lsDel(LS_HAD_SESSION); lsDel(LS_LAST_ACTIVITY); }
  function readLastActivity() { var n = parseInt(lsGet(LS_LAST_ACTIVITY), 10); return isNaN(n) ? 0 : n; }
  function staySignedIn() { return lsGet(LS_STAY_SIGNED_IN) !== "0"; } // defaut : coche = comportement existant
  function touchActivity(force) {
    if (locked) return;
    var now = Date.now();
    if (!force && now - lastActivityWrite < ACTIVITY_THROTTLE_MS) return;
    lastActivityWrite = now;
    lsSet(LS_LAST_ACTIVITY, String(now));
  }
  function sessionKeptExpired() {
    if (window.FameTrustedDevice && FameTrustedDevice.isOwnerTrusted()) return false; // appareil de confiance de Steve : pas de déconnexion après 1 h
    var last = readLastActivity();
    return last > 0 && (Date.now() - last) > SESSION_KEEP_MS;
  }

  function injectStyle() {
    if ($("zeta-access-gate-style")) return;
    var s = document.createElement("style");
    s.id = "zeta-access-gate-style";
    s.textContent =
      "#zeta-login-modal-overlay{position:fixed;inset:0;background:rgba(0,0,0,.88);z-index:9995;display:flex;align-items:flex-start;justify-content:center;padding:24px 16px;box-sizing:border-box;overflow-y:auto}" +
      "#zeta-login-modal-overlay[hidden]{display:none!important}" +
      /* Cadre rouge fin (1 px) aux coins coupes, modale noire 340 px max. */
      "#zeta-login-modal-overlay .zeta-login-frame{width:100%;max-width:340px;background:linear-gradient(180deg,#ff2a2a,#7a0000);padding:1px;box-sizing:border-box;clip-path:polygon(14px 0,100% 0,100% calc(100% - 14px),calc(100% - 14px) 100%,0 100%,0 14px)}" +
      "#zeta-login-modal-overlay .zeta-login-modal{position:relative;background:#050505;color:#e8e8e8;width:100%;padding:16px 18px;box-sizing:border-box;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;clip-path:polygon(13px 0,100% 0,100% calc(100% - 13px),calc(100% - 13px) 100%,0 100%,0 13px)}" +
      "#zeta-login-modal-overlay .zeta-login-x{position:absolute;top:12px;right:12px;z-index:2;background:none;border:none;color:#8a9096;font-size:1rem;line-height:1;padding:6px;cursor:pointer}" +
      "#zeta-login-modal-overlay .zeta-login-x:hover{color:#ff2a2a}" +
      "#zeta-login-modal-overlay .zeta-login-brand{display:flex;align-items:center;justify-content:center;gap:8px;color:#ff2a2a}" +
      "#zeta-login-modal-overlay .zeta-login-brand svg{width:30px;height:30px}" +
      "#zeta-login-modal-overlay .zeta-login-brand span{font-size:.98rem;font-weight:700;letter-spacing:.02em}" +
      "#zeta-login-modal-overlay .zeta-login-app{text-align:center;color:#fff;font-size:1.05rem;font-weight:800;letter-spacing:.14em;margin:10px 0 2px}" +
      "#zeta-login-modal-overlay .zeta-login-required{text-align:center;color:#ff2a2a;font-size:.9rem;margin:0 0 10px}" +
      "#zeta-login-modal-overlay .zeta-login-status{color:#ffd700;font-size:.85rem;margin:0 0 10px;min-height:1.2em;text-align:center}" +
      "#zeta-login-modal-overlay .zeta-login-status.error{color:#ff8a80}" +
      "#zeta-login-modal-overlay .zeta-sep{border:none;border-top:1px solid #2a2e33;margin:14px 0 10px}" +
      "#zeta-login-modal-overlay .zeta-toggle{display:block;width:100%;background:transparent;border:1px solid #3a3f45;color:#fff;padding:10px;font:inherit;font-weight:700;font-size:.92rem;cursor:pointer;border-radius:0;clip-path:polygon(6px 0,100% 0,100% calc(100% - 6px),calc(100% - 6px) 100%,0 100%,0 6px)}" +
      "#zeta-login-modal-overlay .zeta-toggle:hover{border-color:#ff2a2a}" +
      "#zeta-login-modal-overlay .zeta-links{display:flex;justify-content:center;gap:14px;flex-wrap:wrap;margin-top:12px}" +
      "#zeta-login-modal-overlay .zeta-link{background:none;border:none;padding:2px 0;color:#9aa0a6;font:inherit;font-size:.8rem;cursor:pointer;text-decoration:underline;text-underline-offset:2px}" +
      "#zeta-login-modal-overlay .zeta-link:hover{color:#ff2a2a}" +
      "#zeta-login-modal-overlay .zeta-login-secure{text-align:center;color:#6b7280;font-size:.72rem;margin:12px 0 0;letter-spacing:.01em}" +
      /* Section #fame-pin dans la modale : fond transparent, compacte. */
      "#zeta-login-modal-overlay #fame-pin{display:block!important;position:static!important;margin:0!important;max-width:none!important;width:100%!important;background:transparent!important;border:none!important;padding:0!important;color:#e8e8e8}" +
      "#zeta-login-modal-overlay #fame-pin .fame-pin-title,#zeta-login-modal-overlay #fame-pin .fame-pin-lede{display:none!important}" +
      "#zeta-login-modal-overlay #fame-pin .fame-pin-panel{margin:0!important;padding:0!important;border:none!important;background:transparent!important}" +
      "#zeta-login-modal-overlay #fame-pin-forms .fame-pin-panel{margin-top:12px!important}" +
      "#zeta-login-modal-overlay #fame-pin-login .fame-pin-subtitle,#zeta-login-modal-overlay #fame-pin-create-account .fame-pin-subtitle{display:none}" +
      "#zeta-login-modal-overlay #fame-pin .fame-pin-subtitle{color:#fff;font-size:.9rem;margin:0 0 8px}" +
      "#zeta-login-modal-overlay #fame-pin .fame-pin-label{display:block;color:#bdbdbd;font-size:.8rem;font-weight:600;margin:0 0 4px}" +
      "#zeta-login-modal-overlay #fame-pin .fame-pin-input{display:block;width:100%!important;max-width:none!important;background:#101216!important;color:#fff!important;border:1px solid #3a3f45!important;border-radius:0!important;padding:10px 12px!important;margin-bottom:10px!important;font:inherit;clip-path:polygon(6px 0,100% 0,100% calc(100% - 6px),calc(100% - 6px) 100%,0 100%,0 6px)}" +
      "#zeta-login-modal-overlay #fame-pin .fame-pin-input::placeholder{color:#6b7280}" +
      "#zeta-login-modal-overlay #fame-pin .fame-pin-input:focus{border-color:#ff2a2a!important;outline:none;box-shadow:inset 0 0 0 1px #ff2a2a}" +
      "#zeta-login-modal-overlay .zeta-field{position:relative}" +
      "#zeta-login-modal-overlay .zeta-field .fame-pin-input{padding-left:34px!important}" +
      "#zeta-login-modal-overlay .zeta-field.has-eye .fame-pin-input{padding-right:36px!important}" +
      "#zeta-login-modal-overlay .zeta-field-icon{position:absolute;left:10px;top:50%;transform:translateY(-50%);width:16px;height:16px;color:#ff2a2a;pointer-events:none;display:flex}" +
      "#zeta-login-modal-overlay .zeta-field-icon svg{width:16px;height:16px}" +
      "#zeta-login-modal-overlay .zeta-eye{position:absolute;right:6px;top:50%;transform:translateY(-50%);background:none;border:none;color:#9aa0a6;padding:4px;cursor:pointer;display:flex}" +
      "#zeta-login-modal-overlay .zeta-eye svg{width:18px;height:18px}" +
      "#zeta-login-modal-overlay .zeta-eye.on{color:#ff2a2a}" +
      "#zeta-login-modal-overlay .zeta-stay{display:flex;align-items:center;gap:8px;margin:2px 0 12px;color:#d8d8d8;font-size:.88rem;cursor:pointer}" +
      "#zeta-login-modal-overlay .zeta-stay input{accent-color:#e8112d;width:16px;height:16px;margin:0;cursor:pointer}" +
      /* Double PIN cote a cote ; claviers numeriques masques (saisie clavier). */
      "#zeta-login-modal-overlay .zeta-pin-row{display:flex;gap:10px}" +
      "#zeta-login-modal-overlay .zeta-pin-col{flex:1;min-width:0}" +
      "#zeta-login-modal-overlay #fame-pin .fame-pin-group{display:flex;gap:4px;margin-bottom:0}" +
      "#zeta-login-modal-overlay #fame-pin .fame-pin-group-label{font-size:.78rem;color:#bdbdbd;margin:8px 0 4px}" +
      "#zeta-login-modal-overlay #fame-pin .fame-pin-box{width:auto!important;flex:1 1 0;min-width:0;height:38px;font-size:1.05rem;padding:4px 0;background:#101216!important;color:#fff!important;border:1px solid #3a3f45!important;border-radius:0!important;clip-path:polygon(4px 0,100% 0,100% calc(100% - 4px),calc(100% - 4px) 100%,0 100%,0 4px)}" +
      "#zeta-login-modal-overlay #fame-pin .fame-pin-box:focus{border-color:#ff2a2a!important;outline:none;box-shadow:inset 0 0 0 1px #ff2a2a}" +
      "#zeta-login-modal-overlay #fame-pin .fame-pin-keypad{display:none!important}" +
      "#zeta-login-modal-overlay #fame-pin .fame-pin-actions{display:block}" +
      "#zeta-login-modal-overlay #fame-pin .fame-pin-btn-primary{display:block!important;width:100%!important;background:linear-gradient(180deg,#e8112d,#a80000)!important;border:1px solid #ff2a2a!important;color:#fff!important;border-radius:0!important;padding:12px!important;font-size:1rem!important;font-weight:800!important;letter-spacing:.02em;clip-path:polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px)}" +
      "#zeta-login-modal-overlay #fame-pin .fame-pin-btn:not(.fame-pin-btn-primary){background:transparent;color:#d8d8d8;border:1px solid #3a3f45;border-radius:0;padding:8px 12px}" +
      "#zeta-login-modal-overlay #fame-pin .fame-pin-actions .fame-pin-btn:not(.fame-pin-btn-primary){width:100%;margin-top:8px}" +
      "#zeta-login-modal-overlay #fame-pin .fame-pin-btn-small{padding:6px 10px!important;font-size:.82rem!important}" +
      "#zeta-login-modal-overlay #fame-pin .fame-pin-status{margin:10px 0 0;font-size:.85rem;color:#ffd700}" +
      "#zeta-login-modal-overlay #fame-pin .fame-pin-status.error{color:#ff8a80}" +
      "#zeta-login-modal-overlay #fame-pin .fame-pin-note{font-size:.8rem;color:#9aa0a6;margin:8px 0 0}" +
      "#zeta-login-modal-overlay #fame-pin .fame-pin-server-note{border:1px solid #b3261e;border-radius:0;padding:8px 10px;margin:0 0 10px;font-size:.85rem;background:rgba(179,38,30,.12)}" +
      "#zeta-login-modal-overlay #fame-pin-logged-in{font-size:.85rem;color:#d8d8d8;margin:0 0 10px}" +
      "body.zeta-locked .tabstrip,body.zeta-locked .toolbar,body.zeta-locked #view,body.zeta-locked #drawer,body.zeta-locked #fame-nav-btn{display:none!important}" +
      "body.zeta-locked #zeta-login-modal-overlay{pointer-events:auto;opacity:1}";
    document.head.appendChild(s);
  }

  /* ---------- section #fame-pin : injection paresseuse (v1.3) ----------
     Le balisage du formulaire vit dans assets/fame-pin-template.js et
     n'est charge qu'apres le clic sur « Se connecter » (ou une
     reconnexion demandee) : aucun champ d'identifiant dans le HTML servi,
     ni telecharge, ni injecte dans le DOM avant ce clic. */
  function flushPinCbs(ok) {
    var cbs = pinPendingCbs; pinPendingCbs = [];
    cbs.forEach(function (cb) { try { cb(ok); } catch (e) {} });
  }
  function ensurePinSection(cb) {
    if ($("fame-pin")) { if (cb) cb(true); return; }
    if (cb) pinPendingCbs.push(cb);
    if (pinTemplateLoading) return;
    pinTemplateLoading = true;
    var s = document.createElement("script");
    s.src = "assets/fame-pin-template.js";
    s.onload = function () {
      pinTemplateLoading = false;
      var tpl = window.FAME_PIN_TEMPLATE;
      if (typeof tpl !== "string" || tpl.indexOf('id="fame-pin"') === -1) { flushPinCbs(false); return; }
      var host = document.getElementById("toasts");
      if (host && host.parentNode) host.parentNode.insertBefore(document.createRange().createContextualFragment(tpl), host);
      else document.body.insertAdjacentHTML("beforeend", tpl);
      if (!pinInitDone && window.FamePin && window.FamePin.init) {
        try { window.FamePin.init({ app: APP }); pinInitDone = true; } catch (e) {}
      }
      flushPinCbs(!!(window.FamePin && pinInitDone));
    };
    s.onerror = function () { pinTemplateLoading = false; flushPinCbs(false); };
    document.head.appendChild(s);
  }
  /* Formulaire « Verifier mon acces » du tiroir Bouclier : injecte
     seulement apres deverrouillage, pour qu'aucun champ courriel ne
     figure dans le HTML servi au visiteur anonyme. */
  function injectRoleForm() {
    if ($("role-form") || !$("role-form-slot")) return;
    var slot = $("role-form-slot");
    slot.innerHTML = '<form class="role-row" id="role-form"><input id="role-email" type="email" placeholder="votre@email.com" aria-label="Votre adresse e-mail" /><button class="btn" type="submit">Vérifier mon accès</button></form><div class="role-result" id="role-result"></div>';
  }
  /* Accueil neutre : visible tant que l'acces est verrouille (classe
     zeta-locked posee dans le HTML). Aucune modale a l'arrivee. */
  function showLanding() {
    document.body.classList.add("zeta-locked");
    setControlsDisabled(true);
  }
  function landingServerDown() {
    showLanding();
    var note = $("zeta-landing-note");
    if (note) note.textContent = t("landingServerDown");
  }

  function buildOverlay() {
    if (overlay) return overlay;
    injectStyle();
    overlay = document.createElement("div");
    overlay.id = "zeta-login-modal-overlay";
    overlay.hidden = true;
    overlay.innerHTML =
      '<div class="zeta-login-frame"><div class="zeta-login-modal" role="dialog" aria-modal="true" aria-labelledby="zeta-gate-app">' +
      '<button type="button" class="zeta-login-x" id="zeta-gate-close" aria-label="Fermer">&#10005;</button>' +
      '<div class="zeta-login-brand">' + SVG_SHIELD + '<span>Fame Software</span></div>' +
      '<div class="zeta-login-app" id="zeta-gate-app">BUNKERS OS ZETA</div>' +
      '<p class="zeta-login-required" id="zeta-gate-required"></p>' +
      '<p class="zeta-login-status" id="zeta-gate-status" role="status" aria-live="polite"></p>' +
      '<div id="zeta-gate-pin-slot"></div>' +
      '<div class="zeta-links">' +
      '<button type="button" class="zeta-link" id="zeta-gate-forgot-password"></button>' +
      '<button type="button" class="zeta-link" id="zeta-gate-forgot-pin"></button>' +
      '<button type="button" class="zeta-link" id="zeta-gate-reconnect"></button>' +
      '</div>' +
      '<p class="zeta-login-secure">' + SECURE_LINE + '</p>' +
      "</div></div>";
    document.body.appendChild(overlay);
    overlay.querySelector("#zeta-gate-close").addEventListener("click", function () {
      if (locked) { setStatus(t("closeBlocked"), true); setTimeout(function () { if (locked) openLogin(); }, 600); }
      else hideOverlay();
    });
    overlay.querySelector("#zeta-gate-reconnect").addEventListener("click", function () { verify(true); });
    overlay.querySelector("#zeta-gate-forgot-password").addEventListener("click", function () { setStatus(t("forgotPasswordHint"), true); });
    overlay.querySelector("#zeta-gate-forgot-pin").addEventListener("click", function () {
      var fb = $("fame-pin-forgot-btn");
      if (fb) fb.click(); /* fame-pin.js affiche le message de reinitialisation admin */
      else setStatus(t("pinResetHint"), true);
    });
    overlay.addEventListener("click", function (ev) { if (ev.target === overlay && locked) setStatus(t("closeBlocked"), true); });
    return overlay;
  }

  function setStatus(msg, isError) {
    var el = $("zeta-gate-status");
    if (el) { el.textContent = msg || ""; el.className = "zeta-login-status" + (isError ? " error" : ""); }
  }
  function applyLabels(mode) {
    var o = buildOverlay();
    reconnectMode = (mode === "reconnect");
    o.querySelector("#zeta-gate-required").textContent = t("loginRequired");
    o.querySelector("#zeta-gate-close").setAttribute("aria-label", t("close"));
    o.querySelector("#zeta-gate-reconnect").textContent = t("reconnect");
    o.querySelector("#zeta-gate-forgot-password").textContent = t("forgotPassword");
    o.querySelector("#zeta-gate-forgot-pin").textContent = t("forgotPin");
    applyPinTexts();
  }
  /* Textes des elements poses dans la section #fame-pin (sans toucher au
     mode reconnect : mountPinSection l'appelle separement). */
  function applyPinTexts() {
    var stay = $("zeta-stay-signed-in");
    if (stay) { stay.checked = staySignedIn(); var lab = stay.parentNode.querySelector("span"); if (lab) lab.textContent = t("staySignedIn"); }
    var tog = $("zeta-gate-signup-toggle");
    var signup = $("fame-pin-create-account");
    if (tog) tog.textContent = (signup && !signup.hidden) ? t("hideSignup") : t("createAccount");
    var loginBtn = $("fame-pin-login-btn"); if (loginBtn) loginBtn.textContent = t("loginSubmit");
    var verifyBtn = $("fame-pin-verify-btn"); if (verifyBtn) verifyBtn.textContent = t("verifyPinsSubmit");
    var createBtn = $("fame-pin-create-account-btn"); if (createBtn) createBtn.textContent = t("createAccountSubmit");
  }

  /* ---------- amenagements compacts (poses a l'entree, retires a la sortie) ---------- */
  function wrapField(input, iconSvg, withEye) {
    if (!input || !input.parentNode) return;
    var wrap = input.parentNode;
    if (wrap.classList && wrap.classList.contains("zeta-field")) return;
    var w = document.createElement("div");
    w.className = "zeta-field" + (withEye ? " has-eye" : "");
    wrap.insertBefore(w, input);
    w.appendChild(input);
    var ic = document.createElement("span");
    ic.className = "zeta-field-icon";
    ic.setAttribute("aria-hidden", "true");
    ic.innerHTML = iconSvg;
    w.insertBefore(ic, input);
    if (withEye) {
      var eye = document.createElement("button");
      eye.type = "button";
      eye.className = "zeta-eye";
      eye.setAttribute("aria-label", t("showPassword"));
      eye.setAttribute("aria-pressed", "false");
      eye.innerHTML = SVG_EYE;
      eye.addEventListener("click", function () {
        var show = input.type === "password";
        input.type = show ? "text" : "password";
        eye.setAttribute("aria-pressed", show ? "true" : "false");
        eye.className = "zeta-eye" + (show ? " on" : "");
      });
      w.appendChild(eye);
    }
  }
  function unwrapField(input) {
    if (!input) return;
    var w = input.parentNode;
    if (w && w.classList && w.classList.contains("zeta-field")) {
      w.parentNode.insertBefore(input, w);
      w.parentNode.removeChild(w);
    }
  }
  function layoutVerifyPins() {
    var panel = $("fame-pin-verify");
    if (!panel || panel.dataset.zetaPinCols === "1") return;
    var labels = panel.querySelectorAll(".fame-pin-group-label");
    var groups = panel.querySelectorAll(".fame-pin-group");
    if (labels.length < 2 || groups.length < 2) return;
    var row = document.createElement("div");
    row.className = "zeta-pin-row";
    var col1 = document.createElement("div"); col1.className = "zeta-pin-col";
    var col2 = document.createElement("div"); col2.className = "zeta-pin-col";
    col1.appendChild(labels[0]); col1.appendChild(groups[0]);
    col2.appendChild(labels[1]); col2.appendChild(groups[1]);
    var keypad = $("fame-pin-keypad-verify");
    if (keypad) panel.insertBefore(row, keypad); else panel.appendChild(row);
    row.appendChild(col1); row.appendChild(col2);
    panel.dataset.zetaPinCols = "1";
  }
  function unlayoutVerifyPins() {
    var panel = $("fame-pin-verify");
    if (!panel || panel.dataset.zetaPinCols !== "1") return;
    var row = panel.querySelector(".zeta-pin-row");
    var keypad = $("fame-pin-keypad-verify");
    if (row) {
      var cols = [row.children[0], row.children[1]];
      cols.forEach(function (col) {
        if (!col) return;
        while (col.firstChild) {
          if (keypad) panel.insertBefore(col.firstChild, keypad);
          else panel.insertBefore(col.firstChild, row);
        }
      });
      row.parentNode.removeChild(row);
    }
    delete panel.dataset.zetaPinCols;
  }
  function compactifyPinSection() {
    if (compactDone) return;
    wrapField($("fame-pin-email"), SVG_PERSON, false);
    wrapField($("fame-pin-password"), SVG_LOCK, true);
    /* Case « Rester connecté » avant le bouton, comme sur l'image. */
    var loginPanel = $("fame-pin-login");
    var actions = loginPanel ? loginPanel.querySelector(".fame-pin-actions") : null;
    if (loginPanel && actions && !$("zeta-stay-signed-in")) {
      var lab = document.createElement("label");
      lab.className = "zeta-stay";
      var cb = document.createElement("input");
      cb.type = "checkbox";
      cb.id = "zeta-stay-signed-in";
      cb.checked = staySignedIn();
      cb.addEventListener("change", function () { lsSet(LS_STAY_SIGNED_IN, cb.checked ? "1" : "0"); });
      var sp = document.createElement("span");
      sp.textContent = t("staySignedIn");
      lab.appendChild(cb); lab.appendChild(sp);
      loginPanel.insertBefore(lab, actions);
    }
    /* Inscription repliee par defaut, avec separateur + bouton depliable. */
    var signup = $("fame-pin-create-account");
    if (signup && !$("zeta-gate-signup-toggle")) {
      signupPrevHidden = !!signup.hidden;
      signup.hidden = true;
      var sep = document.createElement("hr");
      sep.className = "zeta-sep";
      sep.id = "zeta-gate-sep";
      var tog = document.createElement("button");
      tog.type = "button";
      tog.className = "zeta-toggle";
      tog.id = "zeta-gate-signup-toggle";
      tog.setAttribute("aria-expanded", "false");
      tog.textContent = t("createAccount");
      tog.addEventListener("click", function () {
        signup.hidden = !signup.hidden;
        tog.setAttribute("aria-expanded", signup.hidden ? "false" : "true");
        tog.textContent = signup.hidden ? t("createAccount") : t("hideSignup");
        if (!signup.hidden) { var em = $("fame-pin-email-new"); if (em) em.focus(); }
      });
      signup.parentNode.insertBefore(sep, signup);
      signup.parentNode.insertBefore(tog, signup);
    }
    layoutVerifyPins();
    compactDone = true;
  }
  function restorePinSection() {
    if (!compactDone) return;
    unwrapField($("fame-pin-email"));
    unwrapField($("fame-pin-password"));
    var stay = $("zeta-stay-signed-in");
    if (stay && stay.parentNode) stay.parentNode.parentNode.removeChild(stay.parentNode);
    var tog = $("zeta-gate-signup-toggle");
    if (tog && tog.parentNode) tog.parentNode.removeChild(tog);
    var sep = $("zeta-gate-sep");
    if (sep && sep.parentNode) sep.parentNode.removeChild(sep);
    var signup = $("fame-pin-create-account");
    if (signup) signup.hidden = signupPrevHidden;
    unlayoutVerifyPins();
    compactDone = false;
  }

  function mountPinSection() {
    pinSection = $("fame-pin");
    if (!pinSection) return;
    if (!pinPlaceholder) {
      pinPlaceholder = document.createComment("zeta-gate: fame-pin placeholder");
      pinSection.parentNode.insertBefore(pinPlaceholder, pinSection);
    }
    var slot = $("zeta-gate-pin-slot");
    if (slot && pinSection.parentNode !== slot) slot.appendChild(pinSection);
    compactifyPinSection();
    applyPinTexts();
  }
  function unmountPinSection() {
    restorePinSection();
    if (pinSection && pinPlaceholder && pinPlaceholder.parentNode) pinPlaceholder.parentNode.insertBefore(pinSection, pinPlaceholder);
  }

  function openLogin() {
    buildOverlay(); applyLabels();
    ensurePinSection(function (ok) {
      if (ok) mountPinSection();
      else setStatus(t("serverDown"), true);
      overlay.hidden = false;
      var email = $("fame-pin-email") || $("fame-pin-email-new");
      if (email) setTimeout(function () { try { email.focus(); } catch (e) {} }, 100);
    });
  }
  function hideOverlay() { if (overlay) overlay.hidden = true; }

  function setControlsDisabled(disabled) {
    ["tabstrip", "toolbar", "view", "drawer"].forEach(function (id) {
      var root = $(id); if (!root) return;
      root.querySelectorAll("input,textarea,select,button").forEach(function (el) {
        if (overlay && overlay.contains(el)) return;
        /* Ne jamais desactiver la section #fame-pin elle-meme : elle est
           deplacee dans la modale de connexion, ses champs doivent rester
           utilisables tant que l'acces est verrouille. */
        if (el.closest && el.closest("#fame-pin")) return;
        if (disabled) { if (!el.disabled) { el.dataset.zetaGateDisabled = "1"; el.disabled = true; } }
        else if (el.dataset.zetaGateDisabled === "1") { delete el.dataset.zetaGateDisabled; el.disabled = false; }
      });
    });
  }

  function lock(reason) {
    locked = true;
    document.body.classList.add("zeta-locked");
    setControlsDisabled(true);
    buildOverlay();
    if (reason === "session-expired") {
      applyLabels("reconnect");
      setStatus(t("sessionExpired"), true);
    } else {
      applyLabels();
      setStatus(t(reason === "session-invalid" ? "sessionInvalid" : reason === "server-down" ? "serverDown" : "notLoggedIn"), true);
    }
    ensurePinSection(function (ok) {
      if (ok) mountPinSection();
      overlay.hidden = false;
    });
  }
  function unlock() {
    locked = false;
    document.body.classList.remove("zeta-locked");
    setControlsDisabled(false);
    hideOverlay();
    injectRoleForm();
    unmountPinSection();
    markHadSession();
    touchActivity(true);
  }

  function verify(openIfLocked) {
    var pin = pinApi();
    if (!pin || !pin.isLoggedIn) return Promise.resolve("pending");
    if (!pin.isLoggedIn()) { lock("not-logged-in"); return Promise.resolve("need-login"); }
    var email = (pin.getEmail && pin.getEmail()) || "";
    var headers = (pin.authHeaders && pin.authHeaders()) || {};
    /* Cache client v1.0.0 (fame-cache.js, 8 déc. 2026) : le statut PIN est
       mis en cache 10 min et les appels simultanés sont dédupliqués — le
       gate et FamePin partagent la même vérification au lieu d'en faire
       deux. Les vérifications manuelles (openIfLocked) forcent une
       lecture fraîche ; les vérifications périodiques utilisent le cache.
       Sans fame-cache.js, repli sur l'appel direct (comportement d'avant). */
    var pinStatusPromise = (window.FameCache && FameCache.getPinStatus)
      ? FameCache.getPinStatus(email, headers, openIfLocked)
      : fetch(SERVER + "/api/pin/status?email=" + encodeURIComponent(email), { headers: headers })
          .then(function (r) { return r.json().catch(function () { return null; }).then(function (d) { return { ok: r.ok, status: r.status, data: d }; }); });
    return pinStatusPromise
      .then(function (res) {
        verifiedOnce = true;
        if (res.ok && res.data && typeof res.data.role === "string") { var td = trusted(); if (td) td.noteVerified(email, res.data.role); unlock(); return "open"; }
        if (res.status === 401 || res.status === 404) {
          var td = trusted(); if (td) { td.clearMirror(); td.noteLocked(); }
          /* Session rejetee par le serveur : on efface le jeton local avant
             de verrouiller, sinon la modale n'affiche plus le formulaire
             de connexion (fame-pin.js cache le panneau compte tant qu'un
             jeton est present). Le miroir de l'appareil de confiance est
             deja efface ci-dessus : pas de restauration du jeton. */
          if (pin && pin.isLoggedIn && pin.isLoggedIn() && pin.logout) { try { pin.logout(); } catch (e) {} }
          lock(hadSession() ? "session-expired" : "session-invalid"); return "session-invalid";
        }
        lock("server-down"); return "server-down";
      })
      .catch(function () { verifiedOnce = true; lock("server-down"); return "server-down"; });
  }

  /* Ouverture : reprise dans l'heure sans clic, boite de reconnexion
     MANUELLE sinon (session connue mais plus active / delai d'1 h depasse),
     boite de connexion automatique actuelle pour un visiteur jamais connecte.
     En mode reconnexion, AUCUNE verification automatique n'est tentee :
     seul le clic sur « Se reconnecter » relance la verification.
     « Rester connecté » decoché : pas de reprise silencieuse a la
     reouverture (reconnexion manuelle demandee) — la regle d'1 h reste
     la limite haute dans tous les cas, jamais contournee. */
  function resumeOrReconnect() {
    var pin = pinApi();
    if (!pin || !pin.isLoggedIn) return;
    if (pin.isLoggedIn()) {
      if (!staySignedIn()) {
        if (pin && pin.isLoggedIn && pin.isLoggedIn() && pin.logout) { try { pin.logout(); } catch (e) {} }
        showLanding(); return;
      }
      if (sessionKeptExpired()) {
        /* Session expiree : on efface le jeton local avant de verrouiller
           (comme expireSession/autoLogout des autres applications), sinon
           la modale n'affiche plus le formulaire de connexion. */
        if (pin && pin.isLoggedIn && pin.isLoggedIn() && pin.logout) { try { pin.logout(); } catch (e) {} }
        showLanding(); return;
      }
      verify(true);
    } else {
      /* Visiteur anonyme ou session terminee : accueil neutre, la boite
         de connexion n'apparait qu'apres le clic « Se connecter ». */
      showLanding();
    }
  }

  function start() {
    var td = trusted(); if (td) td.init({ app: APP }); // appareil de confiance : enregistrement + restauration du miroir de session
    /* Ne pas laisser fame-pin.js ouvrir sa propre boite (contournable) :
       le gate affiche la section #fame-pin dans sa propre modale. */
    try { window.sessionStorage.setItem("fame-login-skipped-v1", "1"); } catch (e) {}
    buildOverlay(); applyLabels();
    var signinBtn = $("zeta-landing-signin");
    if (signinBtn) signinBtn.addEventListener("click", function () { openLogin(); });
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      if (pinApi() && pinApi().isLoggedIn) {
        clearInterval(timer);
        resumeOrReconnect();
      } else if (tries > 40) { clearInterval(timer); landingServerDown(); }
    }, 500);
    document.addEventListener("fame-pin:login", function () { setTimeout(function () { verify(true); }, 300); });
    /* Apres verification / definition des PIN, re-verifier tout de suite
       (au lieu d'attendre le prochain passage de l'intervalle 60 s) : la
       boite se ferme des que le serveur valide l'acces. */
    document.addEventListener("fame-pin:verified", function () { setTimeout(function () { verify(true); }, 300); });
    document.addEventListener("fame-pin:pins-set", function () { setTimeout(function () { verify(true); }, 300); });
    document.addEventListener("fame-pin:logout", function () { var td = trusted(); if (td && td.handleLogoutEvent()) { setTimeout(function () { verify(true); }, 400); return; } clearSessionMarkers(); setTimeout(function () { verify(true); }, 400); });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden || !verifiedOnce) return;
      if (locked && reconnectMode) return; // boite manuelle : on attend le clic « Se reconnecter »
      if (!locked && sessionKeptExpired()) {
        /* Session expiree : on efface le jeton local avant de verrouiller
           (comme ci-dessus), sinon la modale n'affiche plus le formulaire. */
        var pin = pinApi();
        if (pin && pin.isLoggedIn && pin.isLoggedIn() && pin.logout) { try { pin.logout(); } catch (e) {} }
        lock("session-expired"); return;
      }
      lastServerVerifyAt = Date.now(); verify(false);
    });
        /* Phase 0.1 (2026-12-08) — sondage PIN allege : le minuteur fixe
       a 60 s est remplace. Onglet visible : la verification serveur
       part sur activite seulement (serverCheckOnActivity, au plus
       1x / 5 min). Onglet masque : 1 verification / 5 min. */
    setInterval(function () {
      if (!document.hidden) return; // onglet visible : l'activite pilote la verification
      periodicServerCheck();
    }, VERIFY_IDLE_MS);
    document.addEventListener("pointerdown", function () { touchActivity(false); serverCheckOnActivity(); });
    document.addEventListener("keydown", function () { touchActivity(false); serverCheckOnActivity(); });
    ["omniform", "bigsearch", "analyze-form"].forEach(function (fid) { var form = $(fid); if (form) form.addEventListener("submit", function (ev) { if (locked) { ev.preventDefault(); ev.stopPropagation(); openLogin(); } else { touchActivity(true); serverCheckOnActivity(); } }, true); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
