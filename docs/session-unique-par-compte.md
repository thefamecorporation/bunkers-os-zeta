# Session unique par compte — Bunkers OS Zeta (Steve, 2026-12-07)

## Décision

**REFUSER la deuxième connexion.** Quand un compte déjà connecté sur
Bunkers OS Zeta essaie de se connecter une deuxième fois (autre onglet,
autre appareil, autre navigateur), le serveur refuse avec :

- HTTP **409**
- `error: "already_connected"`
- message exact : **« Ce compte est déjà connecté sur cette application »**

La première session n'est **jamais** déconnectée par une tentative de
deuxième connexion.

Pourquoi refuser plutôt que déconnecter la première session :

- **Plus sûr** : un attaquant qui aurait le mot de passe ne peut pas
  éjecter le titulaire légitime en se connectant ; la session active
  reste intacte et la tentative refusée est journalisable.
- **Plus simple à vérifier côté serveur** : un seul contrôle au login
  (une recherche de session active), vérifiable par deux appels :
  1re connexion → 200, 2e connexion → 409 + message exact.
- **Portée** : une seule connexion par compte **et par application**.
  Le même compte peut être connecté sur OMEGA AI et sur Bunkers OS Zeta
  en même temps (applications différentes) ; jamais deux fois sur la
  même application.

## Contrat serveur (travail Kit1 — pas encore en ligne)

`POST /api/accounts/login` — avant d'émettre un jeton :

1. Chercher une session **active** (non expirée) pour
   `(account_id, app = "bunkers-os-zeta")` dans le registre de sessions
   existant : table D1 `sessions` (`account_id`, `token_hash`,
   `expires_at` — voir `schema.sql` du serveur assistants-synchronisés)
   ou KV `session:<token>` si c'est là que vivent les sessions.
   Le stockage exact doit être confirmé par Kit1 (blocage B2 déjà
   connu) — le contrôle doit se faire sur le vrai registre, jamais
   sur une valeur envoyée par le navigateur.
2. Si une session active existe → **409**
   `{ "error": "already_connected",
      "message": "Ce compte est déjà connecté sur cette application" }`.
   Aucun jeton n'est émis.
3. Si seules des sessions **expirées** existent → les ignorer
   (les supprimer si possible) et procéder normalement.
4. À chaque connexion acceptée, enregistrer `app` avec la session
   (nouveau champ `app` sur `sessions` / dans la valeur KV).
   Une session existante sans `app` enregistré compte comme active
   pour ce contrôle (refus fermé, jamais d'accès par défaut).
5. Journaliser la tentative refusée (compte, application, heure —
   jamais le jeton ni le mot de passe).

## Compagnon requis : déconnexion côté serveur

Aujourd'hui `FamePin.logout()` (client) ne fait que vider le stockage
local : aucune route de déconnexion serveur n'existe dans le contrat
connu. Sans elle, après une fermeture d'onglet ou une déconnexion
normale, l'entrée de registre survit jusqu'à son expiration
(15 min max) et une reconnexion immédiate serait refusée à tort.

Kit1 doit donc ajouter **`POST /api/accounts/logout`** (avec
`X-Login-Session`, qui invalide la session en base) et le client
l'appellera dans `logout()`. En attendant, la borne est connue :
après fermeture d'onglet / déconnexion, reconnexion possible au plus
tard à l'expiration de la session (15 min).

## Travail client déjà fait

`assets/fame-pin.js` — les deux parcours de connexion affichent le
refus du serveur quand il arrive :

- connexion depuis la section `#fame-pin` (`login()`) ;
- connexion depuis la boîte de connexion (`doLoginModal()`).

Branche ajoutée dans chaque gestion d'erreur (avant 429/401) :
`err.status === 409` → message `alreadyConnected` :
« Ce compte est déjà connecté sur cette application. »
(version anglaise : « This account is already signed in on this
application. »). Un 409 sur `/api/accounts/login` ne peut signifier
que ce refus (aucun autre 409 n'existe sur cette route aujourd'hui).

Aucun changement de comportement pour un utilisateur connecté :
le 409 n'existe pas côté serveur aujourd'hui, la branche ne se
déclenche jamais tant que le serveur ne l'émet pas.

## Limite honnête

**L'unicité n'est PAS appliquée aujourd'hui.** Le serveur live
(v1.3.41, vérifié le 2026-12-07) ne renvoie pas de 409
`already_connected` : rien ne prouve qu'un registre de sessions
actives est consulté au login. Le navigateur seul ne peut pas
garantir l'unicité (il ne voit ni les autres onglets en navigation
privée, ni les autres appareils, ni les autres navigateurs) — ce
fichier ne prétend pas le faire. L'unicité réelle dépend du travail
serveur ci-dessus (Kit1).

## Vérification (une fois le serveur déployé)

1. Compte de test : connexion sur Bunkers OS Zeta → 200, accès ouvert.
2. Même compte, autre onglet / autre navigateur : tentative de
   connexion → **409** + message exact affiché dans la boîte.
3. Première session toujours active (rechargement, navigation OK).
4. Déconnexion de la première session (via `POST /api/accounts/logout`
   une fois en place), puis reconnexion → 200.
5. Même compte sur OMEGA AI en parallèle → accepté (autre application).
