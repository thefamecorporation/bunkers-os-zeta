/* Bunkers OS Zeta — code identifiant central (v1.3.64, en ligne).
 *
 * Chaque compte possède un code à 10 chiffres (1000000000-9999999999),
 * unique et persistant, attribué par le serveur fame-server
 * (table user_codes, endpoints centraux /api/account/me/code et
 * /api/account/lookup). Un compte = un code, le même sur les 7
 * applications ; le code de Steve est 7777777777. Le code sert à
 * s'identifier et à se retrouver entre clients, comme un numéro de
 * téléphone : il n'expose ni courriel ni mot de passe. Le serveur ne
 * renvoie jamais l'email d'un autre compte (nom affiché + code
 * seulement) et le client n'attribue jamais de code lui-même.
 *
 * Ce fichier ne fait qu'ajouter : affichage du code dans la section
 * « Mon compte » (+ bouton copier, injecté car #mon-compte est
 * re-rendue par bunkers-app.js à chaque navigation) et dans le tiroir
 * « Votre accès client » (+ bouton copier, recherche par code avec
 * carte résultat). Bunkers n'a pas de messagerie : la carte résultat
 * suffit, aucune action inventée — seul un bouton « Copier le code »
 * (presse-papiers réel) est proposé sur la carte trouvée.
 * FR + EN : data-fr/data-en dans le HTML, t() ici pour les textes
 * générés en JavaScript. La langue est lue sur
 * document.documentElement.lang, même source que l'accueil et le gate.
 */
(function () {
  'use strict';

  var CODE_RE = /^[1-9][0-9]{9}$/;
  var SERVER_FALLBACK = 'https://fame-server.thastevefame.workers.dev';

  var lastLookup = null; // { user_code, display_name } — dernier résultat affiché.
  var myCodeState = 'unknown'; // 'unknown' | 'unavailable' | code à 10 chiffres.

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

  function displayNameOf(person) {
    var n = person && typeof person.display_name === 'string' ? person.display_name.trim() : '';
    return n || t('Utilisateur Bunkers', 'Bunkers user');
  }

  /* Appel GET avec bascule principal -> secours (Fame.fetchRaw) quand
   * disponible, sinon fetch direct sur le serveur actif. Renvoie la
   * Response, pour que l'appelant lise le statut (400/401/404/503). */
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
    var scopes = [];
    var drawer = document.getElementById('zeta-user-code');
    if (drawer) scopes.push(drawer);
    var line = document.getElementById('zeta-user-code-line');
    if (line) scopes.push(line);
    scopes.forEach(function (scope) {
      var els = scope.querySelectorAll('[data-fr]');
      for (var i = 0; i < els.length; i++) {
        var v = els[i].getAttribute(isEnglish() ? 'data-en' : 'data-fr');
        if (v !== null) els[i].textContent = v;
      }
    });
  }

  /* --- Mon code (tiroir « Votre accès client » + section « Mon compte ») --- */
  function applyCodeState() {
    var vals = document.querySelectorAll('[data-zeta-code-val]');
    var copies = document.querySelectorAll('[data-zeta-code-copy]');
    var wraps = document.querySelectorAll('[data-zeta-code-wrap]');
    if (myCodeState === 'unknown') {
      wraps.forEach(function (w) { w.hidden = true; });
      return;
    }
    wraps.forEach(function (w) { w.hidden = false; });
    if (myCodeState === 'unavailable') {
      vals.forEach(function (v) { v.textContent = t('Indisponible pour le moment', 'Unavailable right now'); });
      copies.forEach(function (b) { b.disabled = true; });
    } else {
      vals.forEach(function (v) { v.textContent = myCodeState; });
      copies.forEach(function (b) { b.disabled = false; });
    }
  }

  function refreshMyCode() {
    if (!loggedIn() || !loginToken()) { myCodeState = 'unknown'; applyCodeState(); return; }
    apiGet('/api/account/me/code')
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (d) {
        if (d && typeof d.user_code === 'string' && CODE_RE.test(d.user_code)) myCodeState = d.user_code;
        else myCodeState = 'unavailable';
        applyCodeState();
      })
      .catch(function () { myCodeState = 'unavailable'; applyCodeState(); });
  }

  function copyCode(code) {
    if (!code || !CODE_RE.test(code)) { toast(t('Aucun code à copier pour le moment.', 'No code to copy right now.')); return; }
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

  function copyMyCode() {
    if (myCodeState === 'unavailable' || myCodeState === 'unknown') {
      toast(t('Aucun code à copier pour le moment.', 'No code to copy right now.'));
      return;
    }
    copyCode(myCodeState);
  }

  /* --- Ligne « Mon compte » : #mon-compte est re-rendue par
   * bunkers-app.js (homeHtml) à chaque navigation / connexion /
   * déconnexion, donc la ligne est réinjectée après chaque rendu. --- */
  function ensureMonCompteLine() {
    var card = document.querySelector('#mon-compte .card');
    if (!card) return;
    var old = document.getElementById('zeta-user-code-line');
    if (!loggedIn()) { if (old) old.remove(); return; }
    if (old) return;
    var line = document.createElement('p');
    line.id = 'zeta-user-code-line';
    line.className = 'zeta-user-code-line';
    line.setAttribute('data-zeta-code-wrap', '');
    var label = document.createElement('span');
    label.setAttribute('data-fr', 'Mon code identifiant : ');
    label.setAttribute('data-en', 'My ID code: ');
    label.textContent = t('Mon code identifiant : ', 'My ID code: ');
    var val = document.createElement('b');
    val.className = 'zeta-user-code-val';
    val.setAttribute('data-zeta-code-val', '');
    var copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'zeta-user-code-copy';
    copy.setAttribute('data-zeta-code-copy', '');
    copy.setAttribute('data-fr', 'Copier');
    copy.setAttribute('data-en', 'Copy');
    copy.textContent = t('Copier', 'Copy');
    copy.addEventListener('click', copyMyCode);
    line.appendChild(label);
    line.appendChild(val);
    line.appendChild(document.createTextNode(' '));
    line.appendChild(copy);
    card.appendChild(line);
    applyStaticLang();
    applyCodeState();
  }

  /* --- Recherche par code (tiroir « Votre accès client ») --- */
  function renderResult(person) {
    var box = document.getElementById('zeta-code-result');
    if (!box) return;
    box.replaceChildren();
    var card = document.createElement('div');
    card.className = 'zeta-user-code-result-card';
    var name = document.createElement('b');
    name.textContent = displayNameOf(person);
    var code = document.createElement('span');
    code.textContent = t('Code identifiant ', 'ID code ') + person.user_code;
    var note = document.createElement('span');
    note.className = 'zeta-user-code-result-note';
    note.textContent = t('Seul le nom affiché et le code sont visibles — ni courriel, ni téléphone.', 'Only the display name and code are shown — no email, no phone number.');
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn';
    btn.textContent = t('Copier le code', 'Copy the code');
    btn.addEventListener('click', function () { copyCode(person.user_code); });
    card.appendChild(name);
    card.appendChild(code);
    card.appendChild(note);
    card.appendChild(btn);
    box.appendChild(card);
  }

  function renderResultError(msg) {
    var box = document.getElementById('zeta-code-result');
    if (!box) return;
    box.replaceChildren();
    var p = document.createElement('p');
    p.className = 'zeta-user-code-error';
    p.textContent = msg;
    box.appendChild(p);
  }

  function doLookup() {
    var input = document.getElementById('zeta-code-input');
    if (!input) return;
    var code = input.value.replace(/\D/g, '').slice(0, 10);
    input.value = code;
    if (!CODE_RE.test(code)) {
      renderResultError(t('Code invalide — entrez 10 chiffres, de 1000000000 à 9999999999.', 'Invalid code — enter 10 digits, from 1000000000 to 9999999999.'));
      return;
    }
    if (!loggedIn()) {
      renderResultError(t('Connectez-vous pour rechercher un code.', 'Sign in to search for a code.'));
      return;
    }
    if (!loginToken()) {
      renderResultError(t('Session introuvable — reconnectez-vous.', 'Session not found — please sign in again.'));
      return;
    }
    renderResultError(t('Recherche en cours…', 'Searching…'));
    apiGet('/api/account/lookup?code=' + encodeURIComponent(code))
      .then(function (r) {
        if (r.status === 400) throw { kind: 'bad' };
        if (r.status === 401) throw { kind: 'auth' };
        if (r.status === 404) throw { kind: 'notfound' };
        if (!r.ok) throw { kind: 'http' };
        return r.json();
      })
      .then(function (d) {
        if (!d || typeof d.user_code !== 'string') throw { kind: 'http' };
        lastLookup = { user_code: d.user_code, display_name: (typeof d.display_name === 'string' ? d.display_name : null) };
        renderResult(lastLookup);
      })
      .catch(function (err) {
        var kind = err && err.kind;
        if (kind === 'bad') renderResultError(t('Code invalide — entrez 10 chiffres, de 1000000000 à 9999999999.', 'Invalid code — enter 10 digits, from 1000000000 to 9999999999.'));
        else if (kind === 'auth') renderResultError(t('Session expirée — reconnectez-vous pour rechercher.', 'Session expired — please sign in again to search.'));
        else if (kind === 'notfound') renderResultError(t('Aucun compte avec le code ', 'No account with code ') + code + '.');
        else renderResultError(t('Serveur injoignable — réessayez plus tard.', 'Server unreachable — please try again later.'));
      });
  }

  /* --- Initialisation --- */
  function init() {
    applyStaticLang();
    var copyBtn = document.getElementById('zeta-my-code-copy');
    if (copyBtn) copyBtn.addEventListener('click', copyMyCode);
    var searchBtn = document.getElementById('zeta-code-search');
    if (searchBtn) searchBtn.addEventListener('click', doLookup);
    var input = document.getElementById('zeta-code-input');
    if (input) input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); doLookup(); } });
    // Changement de langue FR/EN : réafficher les textes statiques et
    // le dernier résultat de recherche.
    var tog = document.getElementById('zeta-lang-toggle');
    if (tog) tog.addEventListener('click', function () {
      setTimeout(function () {
        applyStaticLang();
        applyCodeState();
        if (lastLookup) renderResult(lastLookup);
      }, 0);
    });
    // #mon-compte est re-rendue par bunkers-app.js : réinjecter la ligne.
    var view = document.getElementById('view');
    if (view && typeof MutationObserver === 'function') {
      var obs = new MutationObserver(function () { ensureMonCompteLine(); });
      obs.observe(view, { childList: true, subtree: true });
    }
    ensureMonCompteLine();
    refreshMyCode();
    document.addEventListener('fame-pin:login', function () { ensureMonCompteLine(); refreshMyCode(); });
    document.addEventListener('fame-pin:logout', function () {
      lastLookup = null;
      myCodeState = 'unknown';
      applyCodeState();
      ensureMonCompteLine();
      var box = document.getElementById('zeta-code-result');
      if (box) box.replaceChildren();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
