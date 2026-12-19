<div align="center">
<img height="130px" width="130px" src="./src/assets/images/Logo.webp">
</div>

# GAME TIME, une application web de quiz multijoueur

[![CI](https://github.com/Brice150/GAMETIME/actions/workflows/ci.yml/badge.svg)](https://github.com/Brice150/GAMETIME/actions/workflows/ci.yml)

Frontend : Angular
<br>
Backend/BDD : Firebase
<br>

<details>
  <summary>Features</summary>

### 🔐 Connexion

- Connexion par email et mot de passe (adresse confirmée par lien, mot de passe oublié), avec Google ou en invité
- Un compte invité peut être lié plus tard à une adresse email ou à Google sans perdre sa progression
- Déconnexion accessible depuis le menu une fois connecté

---

### 🏠 Accueil

- Sélection du jeu auquel vous souhaitez jouer
- Choix des options de partie

---

### ⚙️ Paramètres

- Onglet Compte : modification du profil, liaison d'un compte invité, suppression du compte (avec confirmation obligatoire)
- Pseudo déjà pris : un pseudo numéroté est proposé et pré-rempli
- Onglet Amis : recherche d'un joueur par son nom, demandes d'ami à accepter ou refuser, retrait d'un ami
- Un ami déjà dans une salle est signalé, avec un bouton pour le rejoindre directement
- Interrupteur de confidentialité : masquer ses parties à ses amis, sans se rendre injoignable
- Téléchargement de toutes ses données (JSON) et suppression complète du compte, faites par le serveur

---

### 🎮 Salle

- Une seule fenêtre « Inviter » : liste d’amis, partage natif du lien, code de partie, url et QR code
- Code de la partie affiché en grand dans la salle d’attente, copiable d’un clic
- Notification d’invitation en temps réel dans l’application
- Pendant la partie, chrono en direct et classement provisoire (trophée ou position, manches gagnées, lettres trouvées par chacun) : les joueurs n’ont pas besoin d’être dans la même pièce
- Enchaînement automatique des manches, le résultat de la manche précédente restant rappelé au-dessus de la suivante
- Après une partie, comparaison des résultats avec les autres joueurs
- Vote de fin de partie : recommencer, changer de jeu ou « peu importe », qui montre aussi à l’hôte qui est prêt
- Choix « Aléatoire » à la configuration : le jeu est tiré au sort au lancement
- Un joueur qui arrive alors que la partie est déjà terminée est classé dernier, marqué spectateur, plutôt que de rejouer seul

---

### 📊 Classement

- Onglet Classement : votre position parmi vos amis (par défaut) ou parmi tous les joueurs
- Onglet Succès : découverte des succès à débloquer et des récompenses associées

---

### 🔤 Motus

- Trouver des mots en six essais, le nombre restant s’affichant du vert au rouge
- Indices : première lettre, couleur et soulignement des lettres (plein si bien placée, pointillé si mal placée)
- Récapitulatif de l’alphabet sous la saisie, les lettres exclues étant barrées

---

### 🏳️ Drapeaux

- Deviner des pays en six essais, le nombre restant s’affichant du vert au rouge
- Indices : drapeau, couleur et soulignement des lettres, alphabet récapitulatif

---

### 🏢 Marques

- Deviner des marques à partir de leur logo, en six essais
- Fonctionnement similaire au mode Drapeaux
- Indices : logo, couleur et soulignement des lettres, alphabet récapitulatif

---

### 📲 Application installable

- Proposition d'installation sur l'écran d'accueil, refusable définitivement
- Mise à jour appliquée en silence à la navigation suivante, jamais en pleine manche

---

### 🎲 Aléatoire

- Le jeu est tiré au sort parmi les trois au moment du lancement
- Filtres les plus larges, réglages communs

---

### 💡 Suggestions et avis

- Page Suggestions : proposer une idée, un bug ou une amélioration, voter, suivre son statut
  (en analyse, à faire, en cours, terminé)
- Texte modéré avant publication, notification quand l'admin répond
- Avis noté depuis Paramètres, affiché sur l'accueil public une fois validé

---

### 🛠️ Administration

- **Joueurs** : recherche, tri, fiche complète (médailles, amis, rooms, tickets, erreurs,
  historique), modification, blocage et suppression
- **Parties** : médailles des joueurs et rooms en cours
- **Analytics** : visites, inscriptions, joueurs actifs, parties, actions clés, par jour
- **Marketing** : générateur de liens UTM et QR codes, cohortes par origine et campagne
- **Publicité** : activation AdSense en direct, blocs, revenus et audience
- **Support** : tableau des suggestions par statut, modération des avis, messages
  de la page Contact
- **Santé** : erreurs regroupées par message, résolution
- **Système** : annonce, maintenance programmée, transfert du droit admin, journal d'audit

Mise en service : voir [ADMIN_SETUP.md](./ADMIN_SETUP.md).

---

</details>

<details>
  <summary>Installation locale</summary>

### Cloner le projet

```bash
  git clone https://github.com/Brice150/GAMETIME.git
```

### Installer les dépendances

```bash
  npm install
```

### Lancer l'application

```bash
  ng serve -o
```

### Lancer les tests

```bash
  npm test
```

### Vérifier le formatage et le style

```bash
  npm run format:check
  npm run lint
```

</details>

<details>
  <summary>Légal, données personnelles et publicité</summary>

### Ce qui est en place

- **Documents légaux** publics, prérendus et dans le sitemap : `/infos/mentions-legales`,
  `/infos/cgu`, `/infos/confidentialite`, `/infos/cookies`. Accessibles sans garde, liés depuis
  le pied de page de l'accueil, la page elle-même et Paramètres › Confidentialité. Les
  informations de l'éditeur sont dans `src/assets/data/entreprise.ts` (les mêmes que Life Rise).
- **Acceptation des CGU** : mention sous les boutons de connexion.
- **Droits RGPD** : fonctions `deleteAccount` (effacement complet : fiche, salons, invitations,
  jetons, journal d'erreurs, trace dans les listes d'amis des autres, compte Firebase) et
  `exportMyData` (accès et portabilité).
- **Durées de conservation** appliquées par `purgeExpiredData` (quotidienne) : journal des erreurs
  6 mois, comptes invités inactifs 12 mois. L'email n'est plus écrit dans le journal des erreurs.
- **Publicité prête mais éteinte** : `config/ads` (valeurs par défaut dans `environment.ads`),
  `ConsentService` (Consent Mode v2), `AdService`, `<app-ad-slot>` sur l'accueil, le classement,
  la salle d'attente et l'écran de résultats (jamais pendant une manche), `/ads.txt` généré par
  la fonction `adsTxt`. Désactivée, elle
  ne charge rien, n'affiche aucun bandeau et les pages légales disent qu'il n'y a aucune publicité ;
  activée, elles décrivent automatiquement AdSense.

### Avant la mise en ligne

1. Compléter `src/assets/data/entreprise.ts` (adresse, SIRET, RCS) et retirer les mentions en rouge
   des mentions légales.
2. Déployer les fonctions **avant** le front : `firebase deploy --only functions`. La suppression de
   compte du client appelle `deleteAccount`.
3. À chaque modification d'un document, changer `LEGAL_LAST_UPDATE` dans
   `src/app/infos/legal-documents.ts`.

### Activer la publicité (AdSense)

1. Faire approuver le site dans AdSense, puis dans « Confidentialité et messages », créer le message
   RGPD (CMP certifiée TCF, exigée par Google pour diffuser dans l'EEE et au Royaume-Uni).
2. Dans Admin › Publicité : identifiant `ca-pub-…`, identifiants de blocs, CMP Google, puis
   activer. Aucun redéploiement : tous les clients lisent `config/ads` en direct, et `/ads.txt`
   suit l'identifiant saisi. `internal` affiche le bandeau de l'application, à réserver à une
   régie qui l'accepte.
3. La CSP de `firebase.json` autorise déjà AdSense et Funding Choices ; vérifier la console du
   navigateur à la première diffusion.
4. Changer `LEGAL_LAST_UPDATE` : les pages Confidentialité et Cookies changent de contenu.

Le rapport de revenus demande un accès à l'API AdSense : voir [ADMIN_SETUP.md](./ADMIN_SETUP.md).

Une nouvelle finalité (mesure d'audience par exemple) impose d'incrémenter `CONSENT_VERSION` et de
compléter les pages Confidentialité et Cookies.

</details>

<details>
  <summary>Qualité et tests</summary>

### Socle technique

Angular 21, composants autonomes, détection de changement **zoneless**, routes chargées à la
demande. Les entrées et sorties des composants passent par les fonctions `input()` et `output()`,
les requêtes de vue par `viewChild()` : aucun décorateur de ce type ne subsiste.

### Couverture

La suite compte 953 tests côté application et 18 côté fonctions, exécutés à chaque push. La couverture est verrouillée : le
lancement échoue sous 99 % des instructions, 97 % des branches, 99 % des fonctions et 99 % des
lignes. Elle ne peut donc plus baisser sans que la CI le refuse.

```bash
  npm run test:ci
```

### Intégration continue

Chaque push et chaque pull request déclenchent un job unique : installation, vérification du
formatage Prettier, ESLint, build et tests des fonctions, tests unitaires sur jsdom, puis build
de production. Un nouveau
push sur une branche annule le run encore en cours.

Dependabot suit les dépendances npm et les actions GitHub, groupées par famille. Les majors
d'Angular en sont exclus : ils se migrent avec `ng update`, pas en fusionnant un bot.

</details>
