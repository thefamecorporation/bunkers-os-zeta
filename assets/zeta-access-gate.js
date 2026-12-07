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
  var ACTIVITY_THROTTLE_MS = 30000;
  var lastActivityWrite = 0;
  var locked = true, verifiedOnce = false, overlay = null, pinSection = null, pinPlaceholder = null, reconnectMode = false;
  var STR = {
    fr: {
      title: "Connexion requise — Bunkers OS Zeta",
      lede: "Le navigateur Zeta est réservé aux comptes inscrits. Connectez-vous ou créez un compte pour utiliser Bunkers OS Zeta.",
      notLoggedIn: "Vous n'êtes pas connecté. Connectez-vous ou créez un compte ci-dessous.",
      sessionInvalid: "Votre session n'est plus valable côté serveur. Reconnectez-vous.",
      serverDown: "Vérification impossible : le serveur ne répond pas. Accès bloqué — réessayez dans un instant, aucune connexion n'est accordée sans vérification.",
      closeBlocked: "Connexion requise : Bunkers OS Zeta est réservé aux comptes inscrits et actifs.",
      close: "Fermer", retry: "Revérifier ma connexion",
      reconnectTitle: "Session expirée — Reconnectez-vous",
      reconnectLede: "Votre session Bunkers OS Zeta est gardée 1 heure après votre dernier travail. Ce délai est dépassé, ou la session n'est plus valable côté serveur : cliquez sur « Se reconnecter » pour reprendre. Aucune reconnexion automatique n'est faite.",
      sessionExpired: "Votre session a expiré après 1 heure sans activité (ou n'est plus valable côté serveur). Cliquez sur « Se reconnecter ».",
      reconnect: "Se reconnecter"
    },
    en: {
      title: "Sign-in required — Bunkers OS Zeta",
      lede: "The Zeta browser is for registered accounts only. Sign in or create an account to use Bunkers OS Zeta.",
      notLoggedIn: "You are not signed in. Sign in or create an account below.",
      sessionInvalid: "Your session is no longer valid on the server. Please sign in again.",
      serverDown: "Verification impossible: the server is not answering. Access blocked — try again in a moment; no access is granted without verification.",
      closeBlocked: "Sign-in required: Bunkers OS Zeta is for registered, active accounts only.",
      close: "Close", retry: "Check my sign-in again",
      reconnectTitle: "Session expired — Reconnect",
      reconnectLede: "Your Bunkers OS Zeta session is kept for 1 hour after your last work. That time is over, or the session is no longer valid on the server: click “Reconnect” to resume. No automatic reconnection is attempted.",
      sessionExpired: "Your session expired after 1 hour without activity (or is no longer valid on the server). Click “Reconnect”.",
      reconnect: "Reconnect"
    }
  };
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
      "#zeta-login-modal-overlay .zeta-login-modal{background:#000;color:#fff;border:1px solid #fff;border-radius:16px;max-width:420px;width:100%;padding:20px;box-sizing:border-box;font-family:Georgia,'Times New Roman',Times,serif}" +
      "#zeta-login-modal-overlay .zeta-login-modal h3{margin:0 0 8px;font-size:1.1rem}" +
      "#zeta-login-modal-overlay .zeta-login-lede{color:#d8d8d8;font-size:.92rem;margin:0 0 12px}" +
      "#zeta-login-modal-overlay .zeta-login-status{color:#ffd700;font-size:.92rem;margin:0 0 12px;min-height:1.2em}" +
      "#zeta-login-modal-overlay .zeta-login-status.error{color:#ff8a80}" +
      "#zeta-login-modal-overlay #fame-pin{display:block!important;position:static!important;margin:0!important;max-width:none!important;width:100%!important}" +
      "#zeta-login-modal-overlay #fame-pin .fame-pin-title{display:none}" +
      "body.zeta-locked .tabstrip,body.zeta-locked .toolbar,body.zeta-locked #view,body.zeta-locked #drawer,body.zeta-locked #fame-nav-btn{display:none!important}" +
      "body.zeta-locked #zeta-login-modal-overlay{pointer-events:auto;opacity:1}";
    document.head.appendChild(s);
  }

  function buildOverlay() {
    if (overlay) return overlay;
    injectStyle();
    overlay = document.createElement("div");
    overlay.id = "zeta-login-modal-overlay";
    overlay.hidden = true;
    overlay.innerHTML =
      '<div class="zeta-login-modal" role="dialog" aria-modal="true" aria-labelledby="zeta-gate-title">' +
      '<h3 id="zeta-gate-title"></h3><p class="zeta-login-lede"></p>' +
      '<p class="zeta-login-status" id="zeta-gate-status" role="status" aria-live="polite"></p>' +
      '<div id="zeta-gate-pin-slot"></div>' +
      '<div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap">' +
      '<button type="button" class="zeta-login-bigbtn zeta-login-bigbtn-primary" id="zeta-gate-retry"></button>' +
      '<button type="button" class="zeta-login-bigbtn" id="zeta-gate-close"></button>' +
      "</div></div>";
    document.body.appendChild(overlay);
    overlay.querySelector("#zeta-gate-retry").addEventListener("click", function () { verify(true); });
    overlay.querySelector("#zeta-gate-close").addEventListener("click", function () {
      if (locked) { setStatus(t("closeBlocked"), true); setTimeout(function () { if (locked) openLogin(); }, 600); }
      else hideOverlay();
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
    if (reconnectMode) {
      o.querySelector("#zeta-gate-title").textContent = t("reconnectTitle");
      o.querySelector(".zeta-login-lede").textContent = t("reconnectLede");
      o.querySelector("#zeta-gate-retry").textContent = t("reconnect");
    } else {
      o.querySelector("#zeta-gate-title").textContent = t("title");
      o.querySelector(".zeta-login-lede").textContent = t("lede");
      o.querySelector("#zeta-gate-retry").textContent = t("retry");
    }
    o.querySelector("#zeta-gate-close").textContent = t("close");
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
  }
  function unmountPinSection() {
    if (pinSection && pinPlaceholder && pinPlaceholder.parentNode) pinPlaceholder.parentNode.insertBefore(pinSection, pinPlaceholder);
  }

  function openLogin() {
    buildOverlay(); applyLabels(); mountPinSection();
    overlay.hidden = false;
    var email = $("fame-pin-email-new") || $("fame-pin-email");
    if (email) setTimeout(function () { try { email.focus(); } catch (e) {} }, 100);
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
      applyLabels("reconnect"); mountPinSection();
      setStatus(t("sessionExpired"), true);
    } else {
      applyLabels(); mountPinSection();
      setStatus(t(reason === "session-invalid" ? "sessionInvalid" : reason === "server-down" ? "serverDown" : "notLoggedIn"), true);
    }
    overlay.hidden = false;
  }
  function unlock() {
    locked = false;
    document.body.classList.remove("zeta-locked");
    setControlsDisabled(false);
    hideOverlay();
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
    return fetch(SERVER + "/api/pin/status?email=" + encodeURIComponent(email), { headers: headers })
      .then(function (r) { return r.json().catch(function () { return null; }).then(function (d) { return { ok: r.ok, status: r.status, data: d }; }); })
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
     seul le clic sur « Se reconnecter » relance la verification. */
  function resumeOrReconnect() {
    var pin = pinApi();
    if (!pin || !pin.isLoggedIn) return;
    if (pin.isLoggedIn()) {
      if (sessionKeptExpired()) {
        /* Session expiree : on efface le jeton local avant de verrouiller
           (comme expireSession/autoLogout des autres applications), sinon
           la modale n'affiche plus le formulaire de connexion. */
        if (pin && pin.isLoggedIn && pin.isLoggedIn() && pin.logout) { try { pin.logout(); } catch (e) {} }
        lock("session-expired"); return;
      }
      verify(true);
    } else if (hadSession()) {
      lock("session-expired");
    } else {
      verify(true);
    }
  }

  function start() {
    var td = trusted(); if (td) td.init({ app: APP }); // appareil de confiance : enregistrement + restauration du miroir de session
    /* Ne pas laisser fame-pin.js ouvrir sa propre boite (contournable) :
       le gate affiche la section #fame-pin dans sa propre modale. */
    try { window.sessionStorage.setItem("fame-login-skipped-v1", "1"); } catch (e) {}
    buildOverlay(); applyLabels();
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      if (pinApi() && pinApi().isLoggedIn) {
        clearInterval(timer);
        resumeOrReconnect();
      } else if (tries > 40) { clearInterval(timer); lock("server-down"); }
    }, 500);
    document.addEventListener("fame-pin:login", function () { setTimeout(function () { verify(true); }, 300); });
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
      verify(false);
    });
    setInterval(function () {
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
      verify(false);
    }, 60000);
    document.addEventListener("pointerdown", function () { touchActivity(false); });
    document.addEventListener("keydown", function () { touchActivity(false); });
    ["omniform", "bigsearch", "analyze-form"].forEach(function (fid) { var form = $(fid); if (form) form.addEventListener("submit", function (ev) { if (locked) { ev.preventDefault(); ev.stopPropagation(); openLogin(); } else touchActivity(true); }, true); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
