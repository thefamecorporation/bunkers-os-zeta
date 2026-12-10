/* Bunkers OS Zeta — fiche client (v1.3.64, en ligne).
 *
 * Carte du client connecté, affichée dans le tiroir « Votre accès client »
 * (#drawer), juste après le bloc du code identifiant (#zeta-user-code).
 * Pour Steve, c'est sa fiche créateur ; pour tout autre client, ses
 * propres données — la fiche est celle du client connecté lui-même.
 * Tout vient du serveur fame-server : GET /api/account/me/card (en-tête
 * X-Login-Session, jeton sessionStorage 'fame-pin-login-token'), réponse
 * 200 : { display_name, code, badge, handle, email, apps, version? } où
 * apps compte 7 entrées, une par application : { app, open, plan }.
 * Le handle est l'identifiant @ du compte, le même sur les 7 applications ;
 * il est affiché « @ » + handle et, s'il est null (ou absent / vide), la
 * ligne affiche « Indisponible pour le moment » — jamais de handle écrit
 * en dur dans le client. Le courriel vient du serveur (champ "email") ;
 * il n'est jamais écrit en dur dans le client et, s'il est null (ou
 * absent / vide), la ligne affiche « Indisponible pour le moment ».
 * Le client n'attribue jamais ni code ni forfait : un plan null s'affiche
 * « Aucun forfait », un compte non ouvert s'affiche « Fermé », et toute
 * indisponibilité (401, 404, 503, réseau, réponse malformée) s'affiche
 * « Indisponible pour le moment ». La valeur de plan servie par le
 * serveur pour le forfait créateur est la chaîne française
 * « Illimité gratuit » ; elle s'affiche « Illimité gratuit — Activé » /
 * « Unlimited Free — Activated ». La clé « creator_unlimited_free »
 * (nom interne de la règle serveur) est mappée de la même façon, en
 * défensif ; toute autre valeur de plan non nulle est affichée telle
 * que renvoyée par le serveur.
 * Aucune donnée figée : la fiche relit le serveur à chaque affichage
 * (connexion, ouverture du tiroir, retour de visibilité) et toutes les
 * 5 minutes tant qu'elle est affichée ; un événement personnalisé
 * « fame-client-card:refresh » (déclenché par tout parcours de
 * changement de forfait) force aussi une relecture. Chaque relecture
 * compare la réponse à la précédente (champ "version" du serveur si
 * présent, sinon comparaison du JSON) : changement détecté → re-rendu ;
 * inchangé → pas de re-rendu.
 * Le nom affiché est celui du serveur ; s'il est null, le repli
 * générique « Créateur » / « Creator » est utilisé — le nom du créateur
 * n'est jamais écrit en dur dans le client. Les noms des 7 applications
 * sont des libellés d'interface fixes ; seules les valeurs open/plan
 * viennent du serveur. Badge Diamant : pastille + libellé
 * « Créateur — Diamant » / « Creator — Diamond », rendus seulement quand
 * le serveur renvoie badge "diamant".
 * FR + EN : data-fr/data-en dans le HTML, t() ici pour les textes
 * générés. La langue est lue sur document.documentElement.lang, même
 * source que l'accueil et le gate. Ce fichier ne modifie ni
 * zeta-user-code.js, ni fame-pin.js, ni bunkers-app.js.
 */
(function () {
  'use strict';

  var CODE_RE = /^[1-9][0-9]{9}$/;
  var SERVER_FALLBACK = 'https://fame-server.thastevefame.workers.dev';
  var REFRESH_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

  /* Ordre d'affichage fixe ; les libellés sont des noms d'applications,
   * identiques en FR et en EN. */
  var APPS = [
    { key: 'relay', label: 'Relay' },
    { key: 'marketpulse', label: 'MarketPulse' },
    { key: 'business-ultimum', label: 'Business Ultimum' },
    { key: 'omega-ai', label: 'OMEGA AI' },
    { key: 'bunkers-os-zeta', label: 'Bunkers OS Zeta' },
    { key: 'wb1', label: 'WB1' },
    { key: 'xchange', label: 'XchanGe' }
  ];
  var APP_KEYS = {};
  APPS.forEach(function (a) { APP_KEYS[a.key] = true; });

  var creatorState = 'unknown'; // 'unknown' | 'unavailable' | 'ready'
  var creatorData = null; // { display_name, code, badge, handle, email, apps } (200 valide)
  var lastCardSignature = null; // 'v:<version>' | 'j:<json>' | 'unavailable'
  var refreshInFlight = null; // promesse de relecture en cours, anti-doublon

  function isEnglish() {
    var l = (document.documentElement.lang || '').toLowerCase();
    return l.indexOf('en') === 0;
  }
  function t(fr, en) { return isEnglish() ? en : fr; }

  function toast(msg) {
    if (window.Fame && typeof Fame.toast === 'function') Fame.toast(msg);
  }

  function serverBase() {
    if (window.Fame && Fame.activeServer && Fame.activeServer.base) return Fame.activeServer.base;
    if (window.Fame && Fame.SERVER) return Fame.SERVER;
    return SERVER_FALLBACK;
  }

  function loginToken() {
    try { return window.sessionStorage.getItem('fame-pin-login-token') || ''; } catch (e) { return ''; }
  }

  function loggedIn() {
    try { return !!(window.FamePin && typeof FamePin.isLoggedIn === 'function' && FamePin.isLoggedIn()); } catch (e) { return false; }
  }

  /* Appel GET avec bascule principal -> secours (Fame.fetchRaw) quand
   * disponible, sinon fetch direct sur le serveur actif. Renvoie la
   * Response, pour que l'appelant lise le statut (401/404/503). */
  function apiGet(path) {
    var headers = { 'X-Login-Session': loginToken() };
    if (window.Fame && typeof Fame.fetchRaw === 'function') {
      return Fame.fetchRaw(path, { headers: headers }).then(function (r) { return r.response; });
    }
    return fetch(serverBase() + path, { headers: headers });
  }

  /* --- Textes statiques FR/EN (le script de l'accueil ne couvre que
   * #zeta-landing ; le gate retraduit sa modale à chaque ouverture). --- */
  function applyStaticLang() {
    var card = document.getElementById('zeta-creator');
    if (!card) return;
    var els = card.querySelectorAll('[data-fr]');
    for (var i = 0; i < els.length; i++) {
      var v = els[i].getAttribute(isEnglish() ? 'data-en' : 'data-fr');
      if (v !== null) els[i].textContent = v;
    }
  }

  /* --- Section « Compte sur les 7 applications » --- */
  function isValidApps(apps) {
    if (!Array.isArray(apps) || apps.length !== APPS.length) return false;
    var seen = {};
    for (var i = 0; i < apps.length; i++) {
      var e = apps[i];
      if (!e || typeof e !== 'object') return false;
      if (typeof e.app !== 'string' || !APP_KEYS[e.app] || seen[e.app]) return false;
      seen[e.app] = true;
      if (typeof e.open !== 'boolean') return false;
      if (!(e.plan === null || typeof e.plan === 'string')) return false;
    }
    return true;
  }

  /* Forfait créateur : la valeur servie par le serveur (« Illimité
   * gratuit ») et la clé interne de la règle (« creator_unlimited_free »)
   * s'affichent « Illimité gratuit — Activé » / « Unlimited Free —
   * Activated » ; un plan null s'affiche « Aucun forfait » / « No plan » ;
   * toute autre valeur de plan non nulle est affichée telle que renvoyée. */
  function formatPlan(plan) {
    if (plan === null) return t('Aucun forfait', 'No plan');
    if (plan === 'Illimité gratuit' || plan === 'creator_unlimited_free') return t('Illimité gratuit — Activé', 'Unlimited Free — Activated');
    return plan;
  }

  function renderApps(apps) {
    var list = document.getElementById('zeta-creator-apps-list');
    var err = document.getElementById('zeta-creator-apps-error');
    if (!list) return;
    if (err) err.hidden = true;
    var byKey = {};
    apps.forEach(function (e) { byKey[e.app] = e; });
    list.replaceChildren();
    APPS.forEach(function (a) {
      var e = byKey[a.key];
      var li = document.createElement('li');
      li.className = 'zeta-creator-app';
      var name = document.createElement('span');
      name.className = 'zeta-creator-app-name';
      name.textContent = a.label;
      var status = document.createElement('span');
      status.className = 'zeta-creator-app-status ' + (e.open ? 'is-open' : 'is-closed');
      status.textContent = e.open ? t('Ouvert', 'Account open') : t('Fermé', 'Account closed');
      var plan = document.createElement('span');
      plan.className = 'zeta-creator-app-plan' + (e.plan === null ? ' is-none' : '');
      plan.textContent = formatPlan(e.plan);
      li.appendChild(name);
      li.appendChild(status);
      li.appendChild(plan);
      list.appendChild(li);
    });
  }

  function applyAppsUnavailable() {
    var list = document.getElementById('zeta-creator-apps-list');
    var err = document.getElementById('zeta-creator-apps-error');
    if (list) list.replaceChildren();
    if (err) err.hidden = false;
  }

  /* --- Fiche client --- */
  /* Handle servi par le serveur uniquement : chaîne non vide (un « @ »
   * initial éventuel est retiré, l'affichage ajoute « @ »), sinon null. */
  function normalizeHandle(h) {
    if (typeof h !== 'string') return null;
    var v = h.trim().replace(/^@/, '').trim();
    return v || null;
  }

  function applyHandle(handle) {
    var el = document.getElementById('zeta-creator-handle');
    if (!el) return;
    if (handle === null) {
      el.textContent = t('Indisponible pour le moment', 'Unavailable right now');
      el.classList.add('is-none');
    } else {
      el.textContent = '@' + handle;
      el.classList.remove('is-none');
    }
  }

  /* Courriel servi par le serveur uniquement : chaîne non vide, sinon
   * null (ligne « Indisponible pour le moment », jamais inventé). */
  function normalizeEmail(m) {
    if (typeof m !== 'string') return null;
    var v = m.trim();
    return v || null;
  }

  function applyEmail(email) {
    var el = document.getElementById('zeta-creator-email');
    if (!el) return;
    if (email === null) {
      el.textContent = t('Indisponible pour le moment', 'Unavailable right now');
      el.classList.add('is-none');
    } else {
      el.textContent = email;
      el.classList.remove('is-none');
    }
  }

  function applyState() {
    var card = document.getElementById('zeta-creator');
    if (!card) return;
    if (creatorState === 'unknown') { card.hidden = true; return; }
    card.hidden = false;
    var nameEl = document.getElementById('zeta-creator-name');
    var codeEl = document.getElementById('zeta-creator-code');
    var copyBtn = document.getElementById('zeta-creator-copy');
    var badgeEl = document.getElementById('zeta-creator-badge');
    if (creatorState === 'unavailable') {
      if (nameEl) nameEl.textContent = t('Créateur', 'Creator');
      applyHandle(null);
      applyEmail(null);
      if (codeEl) codeEl.textContent = t('Indisponible pour le moment', 'Unavailable right now');
      if (copyBtn) copyBtn.disabled = true;
      if (badgeEl) badgeEl.hidden = true;
      applyAppsUnavailable();
      return;
    }
    // ready : nom, handle, courriel, code et badge viennent du serveur ; le nom null
    // utilise le repli générique (jamais de nom en dur dans le client).
    var d = creatorData;
    var name = (d && typeof d.display_name === 'string') ? d.display_name.trim() : '';
    if (nameEl) nameEl.textContent = name || t('Créateur', 'Creator');
    applyHandle(d.handle);
    applyEmail(d.email);
    if (codeEl) codeEl.textContent = d.code;
    if (copyBtn) copyBtn.disabled = false;
    if (badgeEl) badgeEl.hidden = !(d.badge === 'diamant');
    if (isValidApps(d.apps)) renderApps(d.apps);
    else applyAppsUnavailable();
  }

  /* Signature de comparaison pour l'auto-rafraîchissement : champ
   * "version" du serveur si présent, sinon JSON des données normalisées. */
  function cardSignature(data, version) {
    if (version !== null && version !== undefined) return 'v:' + String(version);
    return 'j:' + JSON.stringify(data);
  }

  /* Relecture serveur. soft=true (auto-rafraîchissement : tiroir ouvert,
   * retour de visibilité, événement, périodique) : si la réponse est
   * identique à la précédente, pas de re-rendu. soft=false (connexion,
   * premier affichage) : rendu systématique. Une relecture déjà en cours
   * n'est pas relancée (la même promesse est renvoyée). Renvoie une
   * promesse : true si un (re-)rendu a eu lieu, false sinon. */
  function refreshCreator(soft) {
    if (!loggedIn() || !loginToken()) {
      creatorState = 'unknown'; creatorData = null; lastCardSignature = null;
      applyState();
      return Promise.resolve(false);
    }
    if (refreshInFlight) return refreshInFlight;
    refreshInFlight = apiGet('/api/account/me/card')
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (d) {
        if (!d || typeof d.code !== 'string' || !CODE_RE.test(d.code)) {
          var wasUnavailable = (creatorState === 'unavailable' && creatorData === null);
          creatorState = 'unavailable'; creatorData = null; lastCardSignature = 'unavailable';
          if (!soft || !wasUnavailable) applyState();
          return false;
        }
        var data = {
          display_name: (typeof d.display_name === 'string' ? d.display_name : null),
          code: d.code,
          badge: (typeof d.badge === 'string' ? d.badge : null),
          handle: normalizeHandle(d.handle),
          email: normalizeEmail(d.email),
          apps: d.apps
        };
        var version = (d && (typeof d.version === 'string' || typeof d.version === 'number')) ? d.version : null;
        var sig = cardSignature(data, version);
        if (soft && sig === lastCardSignature) return false; // inchangé : pas de re-rendu
        creatorState = 'ready';
        creatorData = data;
        lastCardSignature = sig;
        applyState();
        return true;
      })
      .catch(function () {
        var wasUnavailable = (creatorState === 'unavailable' && creatorData === null);
        creatorState = 'unavailable'; creatorData = null; lastCardSignature = 'unavailable';
        if (!soft || !wasUnavailable) applyState();
        return false;
      })
      .then(function (changed) { refreshInFlight = null; return changed; });
    return refreshInFlight;
  }

  /* La fiche n'est affichée à l'écran que si le client est connecté et
   * que le tiroir est ouvert (le tiroir fermé cache la fiche). */
  function isCardOnScreen() {
    if (creatorState === 'unknown' || document.hidden) return false;
    var drawer = document.getElementById('drawer');
    return !drawer || drawer.classList.contains('open');
  }

  function copyCreatorCode() {
    if (creatorState !== 'ready' || !creatorData) {
      toast(t('Aucun code à copier pour le moment.', 'No code to copy right now.'));
      return;
    }
    var code = creatorData.code;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(function () {
        toast(t('Code copié : ', 'Code copied: ') + code);
      }, function () {
        toast(t('Copie impossible dans ce navigateur — sélectionnez le code à la main.', 'Copy failed in this browser — select the code manually.'));
      });
    } else {
      toast(t('Copie automatique indisponible — sélectionnez le code à la main.', 'Automatic copy unavailable — select the code manually.'));
    }
  }

  /* --- Initialisation --- */
  function init() {
    applyStaticLang();
    var copyBtn = document.getElementById('zeta-creator-copy');
    if (copyBtn) copyBtn.addEventListener('click', copyCreatorCode);
    // Changement de langue FR/EN : réafficher les textes statiques et
    // les lignes d'applications (textes générés).
    var tog = document.getElementById('zeta-lang-toggle');
    if (tog) tog.addEventListener('click', function () {
      setTimeout(function () { applyStaticLang(); applyState(); }, 0);
    });
    refreshCreator(false);
    document.addEventListener('fame-pin:login', function () { refreshCreator(false); });
    document.addEventListener('fame-pin:logout', function () {
      creatorState = 'unknown'; creatorData = null; lastCardSignature = null; applyState();
    });
    // Changement de forfait (ou autre) : relecture immédiate.
    document.addEventListener('fame-client-card:refresh', function () { refreshCreator(true); });
    // Retour de visibilité : relecture si la fiche est affichée.
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && isCardOnScreen()) refreshCreator(true);
    });
    // Ouverture du tiroir : relecture à chaque affichage.
    var drawer = document.getElementById('drawer');
    if (drawer && typeof MutationObserver !== 'undefined') {
      var drawerWasOpen = drawer.classList.contains('open');
      var drawerObs = new MutationObserver(function () {
        var isOpen = drawer.classList.contains('open');
        if (isOpen && !drawerWasOpen) refreshCreator(true);
        drawerWasOpen = isOpen;
      });
      drawerObs.observe(drawer, { attributes: true, attributeFilter: ['class'] });
    }
    // Relecture périodique (5 min) tant que la fiche est affichée.
    setInterval(function () {
      if (isCardOnScreen()) refreshCreator(true);
    }, REFRESH_INTERVAL_MS);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
