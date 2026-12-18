# Espace admin : mise en service

L'espace `/admin` regroupe Joueurs, Parties, Analytics, Marketing, Publicité, Support, Santé et
Système. Ce document liste ce qu'il faut faire une fois, au déploiement de cette version.

## 1. Ordre de déploiement

```bash
  cd functions && npm ci && npm run build && cd ..
  firebase deploy --only functions
  firebase deploy --only firestore:rules
  npm run build && firebase deploy --only hosting
```

Les fonctions passent **avant** les règles et le front : les nouvelles règles lisent le droit
admin dans le jeton (claim `admin`), que seule la fonction `syncAdminClaim` pose, et `/ads.txt`
est servi par la fonction `adsTxt`.

## 2. Droit d'administration

- Le droit vit dans le jeton Firebase (custom claim `admin`). Le champ `isAdmin` de la fiche
  joueur ne sert plus qu'à l'affichage.
- À chaque connexion, l'application compare les deux ; s'ils divergent, elle appelle
  `syncAdminClaim`, qui donne le droit au seul compte dont l'email est celui de `config/admin`
  (champ `email`), ou à défaut `BOOTSTRAP_ADMIN_EMAIL` (`functions/src/admin/guard.ts`).
- **Si le compte admin actuel n'utilise pas cet email**, créer avant la première connexion le
  document Firestore `config/admin` avec `{ email: "<email du compte admin>" }` depuis la console.
  Sinon la synchronisation retire le droit au compte actuel.
- Après le premier déploiement, se déconnecter puis se reconnecter si l'onglet Admin n'apparaît
  pas : le jeton est rafraîchi à la connexion.
- Système › Transférer l'administration change de compte admin sans passer par la console.

## 3. Publicité (AdSense)

Tout se règle depuis Admin › Publicité, sans modifier `environment.ts` ni redéployer :

1. Faire approuver le site dans AdSense et créer le message RGPD (« Confidentialité et messages »).
2. Saisir l'identifiant éditeur `ca-pub-…`, les identifiants de blocs, garder la CMP Google, puis
   activer. La configuration est lue en direct par tous les clients (`config/ads`).
3. `/ads.txt` est généré par la fonction `adsTxt` à partir de cet identifiant : rien à éditer.
4. La CSP de `firebase.json` autorise déjà les domaines AdSense et Funding Choices.
5. Changer `LEGAL_LAST_UPDATE` si le contenu des pages Confidentialité et Cookies change.

### Rapport de revenus (facultatif)

Le rapport de la page Publicité interroge l'API AdSense Management côté serveur. Les accès sont
stockés dans `adminSecrets/adsense`, illisible par tout client, et ne repassent jamais au
navigateur.

1. Dans Google Cloud (le projet Firebase convient), activer **AdSense Management API**.
2. Créer un ID client OAuth de type « Application Web » avec l'URI de redirection
   `https://developers.google.com/oauthplayground`.
3. Sur [OAuth Playground](https://developers.google.com/oauthplayground), roue crantée › « Use
   your own OAuth credentials » avec cet ID et ce secret, autoriser le scope
   `https://www.googleapis.com/auth/adsense.readonly` avec le compte AdSense, puis échanger le code
   contre un **refresh token**.
4. Coller ID client, secret et refresh token dans Admin › Publicité › Accès AdSense. La fonction
   vérifie le jeton avant de l'enregistrer. Le rapport est mis en cache une heure.

## 4. Ce que mesure Analytics

Comptages agrégés par jour (`analytics/{jour}`), sans cookie ni identifiant : pages publiques
d'arrivée, origine de l'inscription (UTM, moteur, réseau, lien de room), joueurs actifs, parties
terminées, actions clés (rooms créées, invitations, partages, installation, consentement, pubs
affichées, suggestions, avis). Les pages Confidentialité et Cookies le décrivent déjà.
