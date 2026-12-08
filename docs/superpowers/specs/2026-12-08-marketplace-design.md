# Marketplace d'exercices personnalisés — design

Date : 2026-12-08 · Branche : `feat/marketplace`

## Pourquoi

Le catalogue partagé (1 324 exercices, `ownerId` null) ne couvre pas tout :
pendulum squat, JM press à la Smith, RDL sur machine verticale… Chacun peut déjà
créer ses exercices perso, mais seul. Le marketplace permet aux utilisateurs de
combler ces trous entre eux : on publie un exercice perso, les autres le trouvent
et l'ajoutent à leur bibliothèque pour l'utiliser comme n'importe quel exercice.

## Objectifs

1. Publier / dépublier un de ses exercices perso.
2. Parcourir, rechercher, filtrer (groupe musculaire, équipement) les exercices
   publiés ; voir la fiche (nom, image/GIF, instructions, auteur, nombre d'ajouts).
3. Ajouter un exercice publié à sa bibliothèque ; il devient utilisable dans les
   modèles et les séances.
4. Signaler un exercice publié.

## Non-objectifs

- Mises à jour propagées aux copies (pas de « mise à jour dispo »).
- Notes, commentaires, profils publics, abonnements.
- Interface d'administration : la modération se tranche dans la base.
- Import serveur d'images par URL.

## Anti-objectifs (échec même si « ça marche »)

- Un exercice non publié, masqué ou supprimé visible par un autre utilisateur.
- L'email d'un utilisateur affiché ou renvoyé par une API du marketplace.
- Une action de l'auteur (modif, dépublication, suppression, suppression de
  compte) qui casse ou modifie les séances, l'historique ou les stats d'un autre.
- Le navigateur d'un utilisateur qui charge une image hébergée n'importe où.
- Une UI bavarde (paragraphes explicatifs, indices « clique pour… »).

## Approches considérées

- **A. La publication est un état de l'exercice perso** (retenue). `publishedAt`
  et `sourceId` sur `CustomExercise`. Le marketplace montre la version courante de
  l'auteur. Une seule source de vérité, s'appuie sur le cycle de vie existant.
- **B. Table `PublishedExercise` figée** : l'auteur republie pour mettre à jour.
  Empêche de remplacer le contenu après coup, mais duplique les données et les
  images, et le risque est faible puisque les copies ne bougent pas et que les
  signalements existent. Écartée.
- **Référence partagée** (ajouter = utiliser l'`Exercise` de l'auteur) : écartée
  par l'utilisateur. `Exercise.owner` est en `onDelete: Cascade`, la suppression
  du compte de l'auteur effacerait l'exercice des séances des autres.

## Décisions de l'utilisateur

| Sujet | Décision |
|---|---|
| Copie ou référence | **Copie indépendante + lien source** (`sourceId`) |
| Cycle de vie | Rien de ce que fait l'auteur ne touche les copies ; `sourceId` → null si l'original disparaît |
| Auteur | **Pseudo** (`User.displayName`, unique), demandé à la 1re publication, modifiable dans Profil ; email jamais affiché |
| Modération | **Publication directe + signalement** ; masqué dès 3 signalements distincts (`hiddenAt`) ; tranché dans la base |
| Limites | 20 exercices publiés par compte ; image ≤ 4 Mo (limite existante) |
| Images | **Uploads seulement** publiables (URL collées refusées) ; **blob copié** à l'ajout |
| Doublons | **Avertissement non bloquant** à la publication ; à l'ajout, collision de nom → proposer un autre nom |
| Signal social | **Nombre d'ajouts** ; tri Populaires / Récents |
| Navigation | ~~Onglets dans `/exercises`~~ → révisé le 2026-12-08 : **entrée de nav « Marketplace »** (6e entrée, mobile et desktop), page dédiée `/marketplace` façon extensions VS Code / plugins Obsidian, prête à accueillir les séances partagées plus tard |
| Sections | **Exercices** (parcourir) \| **Mes publications** ; un onglet « Séances » s'ajoutera le jour venu, sans placeholder |
| Sélecteur | Pendant la création d'une séance, la recherche montre une **section « Marketplace » sous les résultats** de la bibliothèque ; un tap = copie + ajout à la séance |

Calls de Claude (corrigeables) :
- La fiche marketplace = version courante de l'exercice de l'auteur.
- Une copie (`sourceId` non null) n'est pas publiable : pas de clones.
- Un exercice masqué par signalements n'est plus listé ni ajoutable ; l'auteur le
  voit toujours comme publié avec une mention « Masqué ».

## Modèle de données (migration)

```prisma
model User {
  // …
  // Public name on the marketplace; asked at first publication. Never the email.
  displayName     String?   @unique
  exerciseReports ExerciseReport[]
}

model CustomExercise {
  // …
  // Set while listed on the marketplace; null = private.
  publishedAt DateTime?
  // Set by the 3rd distinct report: off the marketplace until cleared by hand.
  hiddenAt    DateTime?
  // The published exercise this one was copied from; null for an original or
  // once the source is gone. A copy can't be published.
  sourceId    String?
  source      CustomExercise?  @relation("Copies", fields: [sourceId], references: [id], onDelete: SetNull)
  copies      CustomExercise[] @relation("Copies")
  reports     ExerciseReport[]

  @@index([publishedAt])
  @@index([sourceId])
}

model ExerciseReport {
  id               String         @id @default(cuid())
  customExerciseId String
  customExercise   CustomExercise @relation(fields: [customExerciseId], references: [id], onDelete: Cascade)
  reporterId       String
  reporter         User           @relation(fields: [reporterId], references: [id], onDelete: Cascade)
  createdAt        DateTime       @default(now())

  @@unique([customExerciseId, reporterId])
}
```

Tout est additif et nullable : sans risque pour la prod. Unicité de
`displayName` : comparaison insensible à la casse côté serveur (on stocke la forme
saisie, on vérifie `lower()` avant écriture ; SQLite `@unique` est sensible à la
casse, donc le contrôle applicatif fait foi, l'index attrape la course).

Migration relue par **migration-guard**. **À appliquer sur la base Turso de prod
avant de pousser dev** (la preview utilise la base de prod).

## Règles serveur (`src/lib/server/marketplace.ts`)

« Listé » = `publishedAt != null` ET `hiddenAt == null` ET
`exercise.deletedAt == null`. (`hiddenAt` est posé par le 3e signalement : Prisma
ne sait pas filtrer sur un nombre de relations ; pour rétablir, tu remets
`hiddenAt` à null et supprimes les `ExerciseReport`.) Toute lecture marketplace passe par un seul
`listedWhere()`.

- **publish(userId, exerciseId)** : exercice à moi (`findOwnCustomExercise`), non
  supprimé, `sourceId == null`, image null ou `imageKind == "upload"`, pseudo
  défini, moins de 20 publiés. Renvoie aussi `similarTo` (catalogue ou autre
  publié, via `findSimilarName`) : si présent et que le client n'a pas confirmé
  (`force`), on ne publie pas et on renvoie l'avertissement. Idempotent.
- **unpublish(userId, exerciseId)** : à moi seulement ; `publishedAt = null`.
- **edit** (existant `updateCustomExercise`) : si publié et que la nouvelle image
  est une URL → refusé (« Dépublie d'abord ou envoie un fichier »).
- **delete** (existant) : dépublie toujours ; chemin « hidden » (utilisé en
  séance) met aussi `publishedAt = null` ; chemin « deleted » supprime la ligne
  → `sourceId` des copies passe à null (SetNull).
- **Suppression de compte** : cascade existante ; copies des autres intactes.
- **list(userId, { q, muscleGroup, equipment, sort, cursor })** : seulement
  listés ; ses propres exercices publiés y figurent avec un badge « À toi », sans
  bouton Ajouter. Renvoie nom, image, groupe, équipement,
  `displayName` de l'auteur, nombre d'ajouts (`count(copies)`), et si l'utilisateur
  l'a déjà ajouté (une de ses copies a ce `sourceId`). Jamais `ownerId` ni email.
- **get(userId, exerciseId)** : 404 si non listé (et pas à moi). Même forme + instructions.
- **add(userId, exerciseId, name?)** : listé, pas à moi, pas déjà ajouté (une de
  mes copies non supprimées a ce `sourceId`). Nom : `name` fourni ou celui de la
  source ; collision via `findSimilarExercise` → `{ ok:false, similarTo }` et le
  client propose de renommer. Crée via `createCustomExercise` + `sourceId`. Image :
  `copy()` du blob vers `exercises/<userId>/…` (`@vercel/blob` 2.8) ; échec de
  copie → exercice créé sans image plutôt que pas d'exercice (log).
- **report(userId, exerciseId)** : listé, pas à moi ; upsert (idempotent). Les
  signalements survivent à une dépublication : republier un exercice masqué le
  laisse masqué (tu remets à zéro en supprimant ses `ExerciseReport`).
- Supprimer sa copie puis rajouter l'original est permis (« déjà ajouté » ne
  compte que les copies non supprimées).
- **setDisplayName(userId, name)** : 3–24 caractères `[\p{L}\p{N}_.-]`, trim,
  unique insensible à la casse.

Validation zod sur toutes les entrées. Toutes les routes : `requireUserId()`,
401 sinon ; « pas à moi » et « non listé » répondent 404 (pas de fuite d'existence).

## Routes

- `GET /marketplace` (page, Server Component) — liste + filtres via
  search params, comme `/exercises`.
- `GET /marketplace/[id]` (page) — fiche (mobile) ; sur desktop la fiche
  s'ouvre en colonne latérale (`?ex=`), comme `LibraryDesk`.
- `GET /marketplace/mine` (page) — Mes publications (`listMyPublications`).
- `GET /api/marketplace?q=` — recherche du sélecteur (`searchMarketplace` : listés,
  hors les siens et ceux déjà ajoutés, les plus ajoutés d'abord, 10 au plus).
- `POST /api/marketplace/[id]/add` (renvoie aussi le résumé `exercise` de la copie,
  pour que le sélecteur l'ajoute à la séance), `POST /api/marketplace/[id]/report`
- `POST|DELETE /api/exercises/[id]/publish` (body `{ force?: boolean }`)
- `PATCH /api/account` : ajouter `displayName` au schéma existant.

Vérifier les conventions de route handlers / `PageProps` dans
`node_modules/next/dist/docs` avant d'écrire.

## UI

Sobre : pas de paragraphe explicatif, aide derrière un bouton « i », `ArrowRight`
lucide jamais « → », pas d'indice « clique pour ».

**Navigation** (révisé deux fois le 2026-12-08) : Accueil, Séances, Marketplace
(icône `Store`), Stats, Profil. « Exercices » quitte la nav : la bibliothèque
s'ouvre depuis le menu ⋯ de la page Séances (« Bibliothèque d'exercices ») sur
mobile, et un bouton « Exercices » à côté de « Simuler ma semaine » sur desktop ;
Séances reste l'entrée active sur `/exercises/*`. Libellé court « Market » dans
la barre du bas mobile (« Marketplace » ne tient pas sur iPhone SE).
`/exercises` retrouve son titre, sans onglets.

**Onglets** en haut de `/marketplace` : `Exercices | Mes publications` (même
composant visuel que `StatsTabs`). Mes publications : image, nom, groupe ·
équipement, « Publié · N ajouts » ou « Masqué », bouton « Dépublier ».

**Sélecteur d'exercices** (mobile `ExercisePicker`, desktop `CatalogPanel` et
`NewWorkoutDesk`) — révisé le 2026-12-08 : **une seule liste** avec les exercices
du catalogue, ceux de l'utilisateur (tag « Perso ») et ceux du marketplace (tag
« Market »), dans cet ordre : Perso, Market, catalogue (le catalogue est coupé à
30/100 par le serveur, un tri par nom cacherait les autres). Les exos Market
n'apparaissent que pendant une recherche ; le filtre muscle ne s'y applique pas.
Un tap copie l'exercice (dialogue de renommage si collision) puis l'ajoute à la
séance. Un exercice ajouté depuis le marketplace garde le tag « Market »
partout où « Perso » s'affiche (listes, sélecteurs, fiches), via `sourceId` ;
si l'original disparaît (`sourceId` → null), il repasse en « Perso ».
Chaque ligne Market a un bouton « i » : la fiche complète du marketplace (auteur,
ajouts, instructions, Signaler) avant d'ajouter, servie par `GET /api/marketplace/[id]`
(plein écran sur mobile, dialogue sur desktop), avec « Ajouter cet exercice ».
Un exo Market pas encore ajouté se distingue d'un exo Market déjà dans la
bibliothèque : contour pointillé orange, et un « + » (aussi sur mobile, où les
lignes ajoutées n'en ont pas).

**Mobile — liste**
```
Bibliothèque | Marketplace          (i)
[ Rechercher…                       ]
[Groupe ▾] [Équipement ▾] [Populaires ▾]
┌───────────────────────────────────┐
│ [GIF] Pendulum squat              │
│       Jambes · Machine            │
│       vic_lifts · 12 ajouts   [+] │
└───────────────────────────────────┘
```
`[+]` devient une coche quand déjà ajouté ; badge « À toi » sur les siens.

**Mobile — fiche** : image, nom, groupe · équipement, « par pseudo »,
instructions, bouton principal « Ajouter à ma bibliothèque », menu ⋯ →
« Signaler ». Après ajout : « Ajouté » + lien vers l'exercice (icône ArrowRight).

**Desktop** : comme `LibraryDesk` — `DesktopTopBar` + grille
`[filtres 300px | grille de cartes | fiche 360px]` (xl : 270/360, 2xl : 300/380).
Cartes de la grille à hauteur égale par rangée (`grid auto-rows-fr`), pas de trous.

**Publier** (page de l'exercice perso `/exercises/[id]` et `ExerciseSheet`) :
bouton « Publier » / « Dépublier » à côté des actions existantes, absent sur une
copie. Pas de pseudo → petit dialogue « Choisis un pseudo ». Image URL → message
« Remplace l'image par un fichier pour publier ». Doublon → dialogue
« Ressemble à X » avec « Publier quand même ». Statut « Publié · 12 ajouts » ou
« Masqué ».

**Ajouter** avec collision de nom : dialogue avec champ nom prérempli
(« Pendulum squat (2) ») et message « Tu as déjà X ».

**Page de son exercice perso** (révisé le 2026-12-08) : Modifier et Supprimer
dans un menu ⋯ (en haut à droite sur mobile, à côté du titre sur desktop) ;
« Publier sur le marketplace » / « Dépublier » est un bouton pleine largeur en
bas de la fiche (absent sur une copie) ; « Publié · N ajouts » sous le titre.

**Création d'un exercice** (ajout du 2026-12-08) : interrupteur « Public » dans le
formulaire de création (pas en modification). L'exercice est créé puis publié
aussitôt via la même route que « Publier » : pseudo demandé dans le bloc s'il
manque, image URL refusée avant l'envoi, « Ressemble à X » → « Publier quand
même » / « Garder privé ». Si la publication échoue, l'exercice reste créé, privé,
avec un message.

**Profil** : champ « Pseudo » dans les réglages du compte.

**Confidentialité** : `PrivacyPolicy.tsx` — paragraphe : un exercice publié est
visible par tous les utilisateurs avec ton pseudo ; ton email n'est jamais
affiché ; dépublier le retire du marketplace mais pas des bibliothèques de ceux
qui l'ont déjà ajouté. Mettre à jour `PRIVACY_LAST_UPDATED`.

## Tests (vitest, `createTestDb`)

`src/lib/server/marketplace.test.ts` :
- publier : à moi OK ; d'un autre → not_found ; copie → refus ; image URL →
  refus ; sans pseudo → refus ; 21e → refus ; doublon sans force → avertissement,
  avec force → publié.
- dépublier : à moi OK ; d'un autre → not_found.
- liste/fiche : non publié, supprimé, masqué (3 signalements) absents ; aucun
  champ email/ownerId dans le résultat ; filtres et tri.
- ajouter : crée une copie à moi avec `sourceId` ; le mien → refus ; déjà ajouté
  → refus ; non listé → not_found ; collision de nom → similarTo, puis OK avec
  un autre nom ; nombre d'ajouts.
- cycle de vie : l'auteur modifie → copie inchangée ; dépublie → copie intacte ;
  supprime (utilisé/non utilisé) → dépublié, copie intacte avec `sourceId` null ;
  supprime son compte → copie et séances de l'autre intactes.
- signaler : idempotent, 3 distincts → masqué ; signaler le sien → refus.
- pseudo : format, unicité insensible à la casse.

Copie du blob : mockée dans les tests (fonction injectée).

## Livraison

- Commits clairs sur `feat/marketplace` ; entrée en tête de `changelog.ts`.
- Vérification visuelle locale (`db:dev`, comptes démo, Playwright) mobile +
  desktop. Les uploads Blob n'existent pas en local sans token : prévoir des
  données démo avec `imageKind: "upload"` pointant vers une image locale.
- **next16-checker** avant le merge ; **migration-guard** sur la migration.
- Pas de merge dans dev ni de push sans validation.

## Laissé au builder

Découpage des composants, pagination (curseur ou `take` 100 comme `/exercises`),
libellés exacts, contenu de l'aide « i ».
