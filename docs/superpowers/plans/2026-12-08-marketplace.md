# Marketplace d'exercices — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Les utilisateurs publient leurs exercices perso, parcourent ceux des autres et les ajoutent (copie) à leur bibliothèque.

**Architecture:** La publication est un état de `CustomExercise` (`publishedAt`, `hiddenAt`, `sourceId`). Toute la logique vit dans `src/lib/server/marketplace.ts` (fonctions pures qui prennent `prisma`, testées sur SQLite réel). Des route handlers minces exposent ces fonctions ; les pages sont des Server Components qui appellent directement les fonctions de lecture.

**Tech Stack:** Next 16.3 (App Router), Prisma 6 + libSQL/Turso, zod 4, vitest 3, @vercel/blob 2.8 (`copy`), Tailwind 4, lucide-react.

**Spec:** `docs/superpowers/specs/2026-12-08-marketplace-design.md`

## Global Constraints

- Lire la doc concernée dans `node_modules/next/dist/docs/` avant d'écrire une page ou un route handler (AGENTS.md).
- UI sobre : aucun paragraphe explicatif ; aide derrière un bouton « i » ; icône lucide `ArrowRight`, jamais « → » ; pas d'indice « clique pour… ». Textes en français, tutoiement.
- Desktop : colonnes latérales 300–380 px, cartes d'une même rangée à hauteur égale (`auto-rows-fr`), pas de trous.
- Jamais d'email ni d'`ownerId` dans une réponse ou une prop du marketplace.
- « Pas à moi » et « non listé » → 404 (`{ error: "Exercice introuvable." }`).
- Constantes : `MAX_PUBLISHED = 20`, `REPORTS_TO_HIDE = 3`, pseudo 3–24 caractères `/^[\p{L}\p{N}_.-]+$/u`.
- Images publiables : null ou `imageKind === "upload"` uniquement.
- Commits sur `feat/marketplace` uniquement ; pas de push ni de merge dans dev sans validation.

## Review Focus

1. Un auteur qui a des exercices publiés efface son pseudo → la carte afficherait un auteur vide. Attendu : refusé tant qu'il a un exercice publié (test Task 2).
2. Un exercice publié dont l'auteur repasse l'image en URL via l'édition → l'URL tierce fuirait. Attendu : édition refusée (test Task 3).
3. Ajouter un exercice dont la copie précédente a été supprimée (`deletedAt`) → doit être permis (test Task 5).
4. Une réponse JSON/props du marketplace qui embarque `ownerId`/email via un `include` trop large (test Task 4 sur les clés).
5. Renommage à l'ajout avec un nom invalide (vide, > limite du schéma) → 400, pas d'exercice créé (test Task 5).

---

### Task 1: Schéma et migration

**Files:**
- Modify: `prisma/schema.prisma` (User, CustomExercise ; nouveau modèle ExerciseReport)
- Create: `prisma/migrations/20261208120000_marketplace/migration.sql`
- Test: `src/lib/server/marketplaceSchema.test.ts`

**Interfaces:**
- Produces: `User.displayName String? @unique`, `User.exerciseReports`; `CustomExercise.publishedAt DateTime?`, `hiddenAt DateTime?`, `sourceId String?` (relation `"Copies"`, `onDelete: SetNull`), `copies`, `reports`, `@@index([publishedAt])`, `@@index([sourceId])`; `ExerciseReport { id, customExerciseId (Cascade), reporterId → User (Cascade), createdAt, @@unique([customExerciseId, reporterId]) }` — exactement comme dans le spec.

- [ ] **Step 1: Tests de schéma** — avec `createTestDb()` : (a) supprimer le `CustomExercise` source met `sourceId` à null sur la copie ; (b) supprimer l'utilisateur auteur supprime ses `ExerciseReport` et ceux visant ses exercices ; (c) deux `ExerciseReport` même couple → erreur d'unicité ; (d) deux `displayName` identiques → erreur.
- [ ] **Step 2:** `npx vitest run src/lib/server/marketplaceSchema.test.ts` → FAIL (colonnes inconnues).
- [ ] **Step 3:** Modifier `schema.prisma`, générer le SQL avec `npx prisma migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma --script` (shadow DB si demandé), le relire, commentaire SQL en tête comme les migrations existantes ; `npx prisma generate`.
- [ ] **Step 4:** Tests → PASS ; `npm test` complet → PASS.
- [ ] **Step 5:** Faire relire par l'agent **migration-guard** ; corriger ses retours.
- [ ] **Step 6: Commit** `feat(db): marketplace columns and ExerciseReport`

### Task 2: Pseudo

**Files:**
- Create: `src/lib/server/displayName.ts`, `src/lib/server/displayName.test.ts`
- Modify: `src/app/api/account/route.ts`, `src/components/account/SettingsForm.tsx`, `src/app/settings/page.tsx` (sélectionner `displayName`)

**Interfaces:**
- Produces: `displayNameSchema` (zod, trim, 3–24, regex ci-dessus) ; `setDisplayName(prisma, userId, raw: string | null): Promise<{ ok: true; displayName: string | null } | { ok: false; reason: "invalid"; message: string } | { ok: false; reason: "taken" } | { ok: false; reason: "required_while_published" }>`.

- [ ] **Step 1: Tests** — valide → enregistré tel que saisi (trim) ; `"ab"`, `"a b"`, 25 caractères → invalid ; `"Vic"` quand un autre a `"vic"` → taken ; même pseudo que le sien (casse changée) → ok ; `null` sans exercice publié → ok ; `null` avec un publié → required_while_published.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implémenter (unicité : `findFirst` sur les autres users dont `lower(displayName) = lower(x)` via `$queryRaw` ou comparaison applicative ; attraper `P2002` → taken).
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** `PATCH /api/account` : si le body contient `displayName`, appeler `setDisplayName` (taken → 409 « Ce pseudo est déjà pris. », invalid → 400 message, required → 400 « Garde un pseudo tant que tu as des exercices publiés. »). Champ « Pseudo » dans `SettingsForm` (input + enregistrer, même style que les autres réglages).
- [ ] **Step 6: Commit** `feat: display name for the marketplace`

### Task 3: Publier / dépublier et garde-fous sur édition/suppression

**Files:**
- Create: `src/lib/server/marketplace.ts`, `src/lib/server/marketplace.test.ts`
- Modify: `src/lib/server/customExercises.ts`, `src/lib/server/customExercises.test.ts`

**Interfaces:**
- Produces (marketplace.ts) : `MAX_PUBLISHED`, `REPORTS_TO_HIDE`, `listedWhere(): Prisma.CustomExerciseWhereInput` (`publishedAt not null, hiddenAt null, exercise.deletedAt null`) ;
  `publishExercise(prisma, userId, exerciseId, opts: { force?: boolean }): Promise<PublishResult>` avec `PublishResult = { ok: true } | { ok: false; reason: "not_found" | "is_copy" | "url_image" | "no_display_name" | "limit" } | { ok: false; reason: "similar"; similarTo: string }` ;
  `unpublishExercise(prisma, userId, exerciseId): Promise<{ ok: true } | { ok: false; reason: "not_found" }>`.
- Produces (customExercises.ts) : `UpdateResult` gagne `{ ok: false; reason: "published_url_image" }` ; `createCustomExercise(..., image, opts?: { sourceId?: string })`.
- Similarité à la publication : `findSimilarName(name, [noms du catalogue ownerId null] ∪ [noms des listés d'autres users])`. Publier quand on est déjà publié → ok sans toucher `publishedAt`.

- [ ] **Step 1: Tests publish/unpublish** — les 8 cas du spec (à moi OK ; d'un autre → not_found ; copie → is_copy ; image URL → url_image ; sans pseudo → no_display_name ; 21e → limit ; « pull up » vs catalogue « pull-up » sans force → similar, avec force → publié ; supprimé → not_found) ; unpublish à moi / d'un autre.
- [ ] **Step 2: Tests cycle de vie** (customExercises.test.ts) — publié + update avec image `kind: "url"` → `published_url_image` ; publié + update sans changer l'image → OK et reste publié ; delete chemin « hidden » → `publishedAt` null ; delete chemin « deleted » → copie d'un autre user a `sourceId` null et reste intacte.
- [ ] **Step 3:** Run → FAIL.
- [ ] **Step 4:** Implémenter.
- [ ] **Step 5:** Run → PASS ; `npm test` → PASS.
- [ ] **Step 6: Commit** `feat: publish and unpublish custom exercises`

### Task 4: Lire et signaler

**Files:** Modify `src/lib/server/marketplace.ts`, `src/lib/server/marketplace.test.ts`

**Interfaces:**
- Produces :
  `type MarketplaceCard = { exerciseId: string; name: string; image: string | null; muscleGroup: MuscleSlug; equipment: EquipmentGroupKey; author: string; adds: number; mine: boolean; added: boolean }`
  `type MarketplaceDetail = MarketplaceCard & { instructions: string; publishedAt: Date }`
  `type MarketplaceFilters = { q?: string; muscleGroup?: string; equipment?: string; sort: "popular" | "recent" }` + `parseMarketplaceFilters(sp: Record<string, string | string[] | undefined>): MarketplaceFilters` (valeurs inconnues ignorées, sort défaut `"popular"`)
  `listMarketplace(prisma, userId, f): Promise<MarketplaceCard[]>` (take 100 ; `adds` = copies non supprimées ; `added` = j'ai une copie non supprimée ; tri popular = adds desc puis publishedAt desc)
  `getMarketplaceExercise(prisma, userId, exerciseId): Promise<MarketplaceDetail | null>` (listé, ou à moi et publié)
  `reportExercise(prisma, userId, exerciseId): Promise<{ ok: true } | { ok: false; reason: "not_found" | "own" }>` — upsert ; au `REPORTS_TO_HIDE`-ième distinct pose `hiddenAt`.

- [ ] **Step 1: Tests** — non publié / supprimé / masqué absents de la liste et `get` → null ; `Object.keys` d'une carte = exactement les champs du type (pas d'email/ownerId) ; filtres q, muscleGroup, equipment ; tri popular vs recent ; `mine`/`added` ; report idempotent (2× même user = 1 ligne) ; 3 users → `hiddenAt` posé et absent de la liste ; signaler le sien → own ; masqué toujours visible de l'auteur via `get`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implémenter (select explicite, jamais `include: { owner: true }`). **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat: browse and report marketplace exercises`

### Task 5: Ajouter à sa bibliothèque

**Files:** Modify `src/lib/server/marketplace.ts`, `src/lib/server/marketplace.test.ts`, `src/lib/server/customExerciseForm.ts`

**Interfaces:**
- Produces :
  `type CopyImage = (sourceUrl: string, userId: string) => Promise<string | null>`
  `addFromMarketplace(prisma, userId, exerciseId, opts: { name?: string; copyImage: CopyImage }): Promise<AddResult>`
  `AddResult = { ok: true; exerciseId: string } | { ok: false; reason: "not_found" | "own" | "already_added" } | { ok: false; reason: "invalid_name"; message: string } | { ok: false; reason: "similar"; similarTo: string }`
  `copyUploadedImage: CopyImage` dans customExerciseForm.ts (`copy(url, \`exercises/${userId}/image.<ext>\`, { access: "public", addRandomSuffix: true })` ; pas de token ou erreur → `null` + `console.error`).
- Ordre : contrôles → nom validé par `customExerciseSchema.shape.name` → similarité (`findSimilarExercise`) → `copyImage` → `createCustomExercise(..., { url, kind: "upload" } | null, { sourceId })`.

- [ ] **Step 1: Tests** (copyImage simulé qui renvoie `"https://blob/copie.gif"` et compte ses appels) — copie à moi avec `sourceId`, mêmes champs, image copiée `kind upload` ; le mien → own ; déjà ajouté → already_added ; copie précédente supprimée (`deletedAt`) → OK ; non listé → not_found ; nom proche d'un des miens → similar et `copyImage` non appelé ; ensuite avec `name: "Pendulum squat (2)"` → OK ; `name: ""` / 200 caractères → invalid_name ; copyImage renvoie null → créé sans image ; `adds` de la source passe à 1.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implémenter. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat: add a marketplace exercise to your library`

### Task 6: Route handlers

**Files:**
- Create: `src/app/api/exercises/[id]/publish/route.ts` (POST body `{ force?: boolean }`, DELETE), `src/app/api/marketplace/[id]/add/route.ts` (POST body `{ name?: string }`), `src/app/api/marketplace/[id]/report/route.ts` (POST)

**Interfaces:**
- Consumes : fonctions des tâches 3–5.
- Produces (statuts) : 401 non connecté ; not_found → 404 ; similar → 409 `{ error, similarTo }` ; is_copy/url_image/no_display_name/limit/own/already_added/invalid_name → 400 (ou 409 pour already_added) avec un message français court ; succès → 200 `{ ok: true }` (+ `exerciseId` pour add). Body validé par zod.

- [ ] **Step 1:** Lire `node_modules/next/dist/docs` sur les route handlers (params `Promise`), puis écrire les trois routes sur le modèle de `src/app/api/exercises/[id]/route.ts`.
- [ ] **Step 2:** `npx tsc --noEmit` et `npm run lint` → OK.
- [ ] **Step 3: Commit** `feat: marketplace API routes`

### Task 7: Pages mobiles — onglets, liste, fiche

**Files:**
- Create: `src/components/exercises/ExerciseTabs.tsx` (« Bibliothèque » `/exercises` exact, « Marketplace » `/exercises/marketplace`, même style que `StatsTabs`), `src/app/exercises/marketplace/page.tsx`, `src/app/exercises/marketplace/[id]/page.tsx`, `src/components/marketplace/MarketplaceCard.tsx`, `MarketplaceFilters.tsx` (recherche + groupe + équipement + tri, via `useUrlParams`), `AddButton.tsx` (client : POST add ; similar → dialogue avec champ nom prérempli `"<nom> (2)"` et « Tu as déjà <similarTo> » ; succès → « Ajouté » + lien `ArrowRight` vers `/exercises/<newId>`), `ReportButton.tsx` (menu ⋯ → « Signaler », confirmation, toast)
- Modify: `src/app/exercises/page.tsx` (onglets en tête mobile)

**Interfaces:** Consumes `listMarketplace`, `getMarketplaceExercise`, `parseMarketplaceFilters`, `ExerciseImage`, `MUSCLE_GROUP_OPTIONS`, `EQUIPMENT_OPTIONS`.

- [ ] **Step 1:** Lire la doc Next sur `PageProps`/searchParams et `notFound`. Implémenter liste (carte : image 56 px, nom, « Groupe · Équipement », « pseudo · N ajouts », bouton `+` ou coche ; badge « À toi ») et fiche (`notFound()` si null). Bouton « i » à côté des onglets : une phrase sur ce qu'est le marketplace.
- [ ] **Step 2:** `npx tsc --noEmit`, `npm run lint` → OK.
- [ ] **Step 3: Commit** `feat: marketplace pages (mobile)`

### Task 8: Publier depuis l'exercice perso

**Files:**
- Create: `src/components/marketplace/PublishToggle.tsx` (client)
- Modify: `src/components/exercises/CustomExerciseActions.tsx` (ou à côté), `src/app/exercises/[id]/page.tsx`, `src/components/exercises/desktop/ExerciseSheet.tsx` (passer `published`, `hidden`, `isCopy`, `adds`, `hasDisplayName`), `src/lib/server/exerciseLibrary.ts` si la fiche desktop y lit ses données

**Interfaces:** Consumes `POST/DELETE /api/exercises/[id]/publish`, `PATCH /api/account { displayName }`.

- [ ] **Step 1:** `PublishToggle` : absent si `isCopy` ; « Publier » / « Dépublier » ; statut « Publié · N ajouts » ou « Masqué ». Réponses : `no_display_name` → dialogue « Choisis un pseudo » (PATCH puis republie) ; `url_image` → message « Remplace l'image par un fichier pour publier » + lien modifier ; `similar` → dialogue « Ressemble à <X> » avec « Publier quand même » (`force: true`) ; `router.refresh()` au succès.
- [ ] **Step 2:** tsc + lint → OK.
- [ ] **Step 3: Commit** `feat: publish toggle on custom exercises`

### Task 9: Vue desktop du marketplace

**Files:**
- Create: `src/components/marketplace/desktop/MarketplaceDesk.tsx`, `MarketplaceSheet.tsx`
- Modify: `src/app/exercises/marketplace/page.tsx` (bloc `hidden lg:block`, même découpage que `/exercises` avec `isPhoneUserAgent`), `src/app/exercises/page.tsx` + `LibraryDesk.tsx` (onglets dans l'en-tête desktop)

- [ ] **Step 1:** `DesktopTopBar` + grille `grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[270px_minmax(0,1fr)_360px] 2xl:grid-cols-[300px_minmax(0,1fr)_380px]` : filtres | grille de cartes `grid auto-rows-fr` (2 colonnes, 3 en 2xl) | fiche sélectionnée via `?ex=<id>` (`getMarketplaceExercise`), mêmes boutons Ajouter / Signaler. Sans sélection : première carte.
- [ ] **Step 2:** tsc + lint → OK.
- [ ] **Step 3: Commit** `feat: marketplace desktop view`

### Task 10: Confidentialité, changelog, données de démo

**Files:** Modify `src/components/legal/PrivacyPolicy.tsx` (+ `PRIVACY_LAST_UPDATED` = « 8 décembre 2026 » au format existant), `src/lib/changelog.ts`, `scripts/dev-db.ts`

- [ ] **Step 1:** Confidentialité : section ou puce selon le spec (exercice publié visible par tous avec ton pseudo ; email jamais affiché ; dépublier retire du marketplace mais pas des bibliothèques de ceux qui l'ont ajouté).
- [ ] **Step 2:** Changelog : nouvelle entrée en tête `{ version: "1.5.0", date: "2026-12-08", changes: ["Marketplace : publie tes exercices perso et ajoute ceux des autres à ta bibliothèque", "Pseudo dans les réglages, affiché sur tes exercices publiés"] }`.
- [ ] **Step 3:** dev-db : compte `coach@local.dev` (pseudo `coach_demo`) avec 4 exercices perso publiés (pendulum squat, JM press Smith, RDL machine verticale, un sans image), images `imageKind: "upload"` pointant vers des fichiers de `public/media/images` ; `test@local.dev` reçoit le pseudo `test_demo` et une copie de l'un d'eux (`sourceId`) ; 1 signalement sur un autre. Mettre à jour le log final.
- [ ] **Step 4:** `npm run db:dev` → OK.
- [ ] **Step 5: Commit** `chore: marketplace privacy note, changelog, demo data`

### Task 11: Vérification finale

- [ ] **Step 1:** `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build` → tout vert (sortie copiée dans le compte rendu).
- [ ] **Step 2:** Vérification visuelle locale (recette Playwright de la note dev-db) : mobile 390 px et desktop 1440/1920 px — onglets, liste, filtres, fiche, ajout (y compris collision de nom), publication (pseudo manquant, image URL, doublon), signalement ; captures relues ; cartes alignées sans trous.
- [ ] **Step 3:** Agent **next16-checker** sur la branche ; corriger.
- [ ] **Step 4:** Rappeler à l'utilisateur : migration `20261208120000_marketplace` à appliquer sur Turso prod **avant** de pousser dev ; attendre sa validation pour merger `feat/marketplace` dans dev (`--no-ff`), sans push.

---

## Révision du 2026-12-08 : page Marketplace dédiée + sélecteur

Validée par l'utilisateur après la vérification finale (avant merge).

### Task 12: Recherche du sélecteur et Mes publications (serveur)
- `searchMarketplace(prisma, userId, q, limit = PICKER_RESULTS)` et
  `listMyPublications(prisma, userId)` dans `marketplace.ts`, tests d'abord
  (`searchMarketplace (exercise picker)`, `listMyPublications`).
- `GET /api/marketplace?q=` ; `POST /api/marketplace/[id]/add` renvoie `exercise`.

### Task 13: Page `/marketplace` et navigation
- Déplacer `src/app/exercises/marketplace` → `src/app/marketplace`, ajouter `/marketplace/mine`.
- `ExerciseTabs` → `MarketplaceTabs` (Exercices | Mes publications) ; `/exercises` et `LibraryDesk` reviennent à leur version de `dev`.
- `NAV_ITEMS` : Marketplace (+ `shortLabel` « Market » pour la barre du bas) ; `nav.test.ts` mis à jour.

### Task 14: Section Marketplace dans les sélecteurs
- Hook `useMarketplaceAdd` extrait de `AddButton` ; `MarketplaceResults` (variante `compact` pour le desktop) dans `ExercisePicker`, `CatalogPanel`, `NewWorkoutDesk`.
- Contrôle visuel mobile (iPhone 13, SE) et desktop (1440, 1920).

### Task 15: La bibliothèque quitte la nav
- `NAV_ITEMS` sans Exercices ; `NavItem.also` garde Séances active sur `/exercises` (tests `nav.test.ts`).
- Menu ⋯ de `WorkoutsView` : « Bibliothèque d'exercices » ; `WorkoutsDesk` : bouton « Exercices ».

### Task 16: Une seule liste taguée dans les sélecteurs
- `mergePickerResults(library, market)` dans `src/lib/pickerResults.ts` (Perso, puis Market, puis catalogue), testé d'abord.
- `MarketplacePick.tsx` : `useMarketplaceSearch`, `MarketBadge`, `MarketplacePickRow` (variantes phone / panel / pick) ; remplace la section séparée.

### Task 17: Tag « Market » sur les exercices ajoutés depuis le marketplace
- `originSelect` / `originOf` dans `src/lib/exerciseOrigin.ts` (test « exercise origin » dans `marketplace.test.ts`) ; `ExerciseSummary.fromMarket`, `LibraryItem.fromMarket`.
- `CustomBadge({ market })` : « Market » (contour) ou « Perso » (plein), utilisé partout.

### Task 18: Fiche « i » des exercices Market dans les sélecteurs
- `GET /api/marketplace/[id]` (`getMarketplaceExercise`, déjà testé pour les droits) ; `MarketplaceSheet` accepte une `action` ; `MarketplacePickSheet` (écran mobile / dialogue desktop).

### Task 19: « Public » à la création d'un exercice
- `requestPublish` (`publishClient.ts`) partagé par `PublishToggle` et `CustomExerciseForm` ; `/exercises/new` passe `displayName`.
- `DisplayNameField` n'est plus un `<form>` (il s'imbrique dans le formulaire de création).

### Task 20: Menu ⋯ sur son exercice, Publier en bas
- `CustomExerciseActions` devient un menu ⋯ (Modifier, Supprimer) ; `PublishToggle` remplacé par `usePublish` + `PublishButton` (bas de page) + `PublicationLine` (sous le titre).
