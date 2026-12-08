# Vue desktop, étape 5 : Exercices — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Donner à la bibliothèque `/exercises`, à la fiche `/exercises/[id]` et au formulaire `/exercises/new` (et édition) leur mise en page PC (variante B de la maquette), sans changer un pixel sur téléphone.

**Architecture:** Comme pour les séances (étape 4), chaque page serveur rend la vue mobile actuelle dans `<div className="lg:hidden">` et la vue PC dans `<div className="hidden lg:block">`. La bibliothèque PC est un composant serveur alimenté par un chargeur `loadExerciseLibrary` (Prisma + séries de l'utilisateur), avec quelques îlots client (recherche, filtres, menu « Ajouter à une séance »). Les filtres vivent dans l'URL ; la sélection est `/exercises/[id]` avec les mêmes paramètres. Le formulaire garde un seul état : la mise en page PC (aperçu, boutons dans la barre du haut) est ajoutée dans le même composant avec des éléments `hidden lg:*`.

**Tech Stack:** Next.js 16.3 App Router (composants serveur), React 19, Tailwind 4, Prisma, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-03-desktop-layout-design.md` (section « Exercices `/exercises` »), maquette `docs/superpowers/specs/2026-12-03-desktop-mockups/exercices.html`, **variante B** (liste compacte). La grille de cartes avec images a été refusée.

## Global Constraints

- Point de rupture `lg` = 1024 px ; sous `lg`, rendu identique au pixel à `dev` (captures 390 px, `cmp`).
- 3 colonnes `190px / reste / 300px` ; cartes `DeskCard` ; barre du haut `DesktopTopBar` ; tokens du thème (clair et sombre).
- Ligne sélectionnée en `bg-accent-100`.
- Pas d'élément qui duplique une navigation visible (pas de « ← Retour » sur PC).
- Textes en français. Branche `feat/desktop-exercises`, merge `--no-ff` dans `dev`, pas de push.

## Review Focus

1. Filtres sans résultat (ex. zone Cardio + équipement barre) : liste « Aucun exercice ne correspond. », fiche vide « Choisis un exercice », aucun crash.
2. `/exercises/<id>?zone=dos` où l'exercice n'est pas dans la liste filtrée : la fiche montre quand même l'exercice, aucune ligne surlignée.
3. Compte sans séance type : le menu « Ajouter à une séance » montre « Aucune séance type » et un lien « Créer une séance ».
4. Exercice perso de l'utilisateur : badge, actions Modifier/Supprimer dans la fiche ; « Mes exercices » compte et filtre ; un autre compte ne le voit pas.
5. Téléphone : `/exercises` (avec et sans filtres) et `/exercises/<id>` identiques à `dev` ; les nouveaux paramètres `zone` / `source` n'y changent rien.

---

### Task 1: Calculs de la bibliothèque (purs, testés)

**Files:**
- Create: `src/lib/exerciseLibrary.ts`, `src/lib/exerciseLibrary.test.ts`

**Interfaces:**
- Produces:
  - `type Practice = { record: number | null; sessions: number; lastDay: Date }`
  - `practiceByExercise(rows: readonly UserSetLogRow[], bodyWeightKg: number | null): Map<string, Practice>` : via `exerciseSessions` par exercice ; `record` = plus grande `load` des séances (null si aucune), `sessions` = nombre de séances, `lastDay` = jour de la dernière.
  - `zoneOfExercise(e: { target: string; bodyPart: string }): MuscleZone` = zone du groupe `muscleGroupOf(e)`.
  - `zoneCounts(list: readonly { target: string; bodyPart: string }[]): { key: MuscleZone; label: string; count: number }[]` : les 7 `MUSCLE_ZONES` dans leur ordre, zéros compris.
  - `splitPractised<T extends { id: string }>(list: readonly T[], practice: ReadonlyMap<string, Practice>): { practised: T[]; others: T[] }` : pratiqués triés par `lastDay` décroissant, autres dans l'ordre reçu.
  - `LIBRARY_PARAMS = ["q", "zone", "equipment", "source", "category", "target"] as const` ; `libraryHref(id: string | null, params: Record<string, string | string[] | undefined>): string` : `/exercises` ou `/exercises/<id>`, avec seulement les `LIBRARY_PARAMS` non vides, dans cet ordre.

- [ ] **Step 1: Tests qui échouent**

```ts
it("practiceByExercise: best load, session count, last day", () => {
  // 2 séances de « bench » (60 kg puis 70 kg), 1 séance de « dip » au poids du corps (load null)
  expect(m.get("bench")).toEqual({ record: 70, sessions: 2, lastDay: day2 });
  expect(m.get("dip")).toMatchObject({ record: null, sessions: 1 });
});
it("zoneOfExercise uses the target, then the body part", () => {
  expect(zoneOfExercise({ target: "pectorals", bodyPart: "chest" })).toBe("pecs");
  expect(zoneOfExercise({ target: "unknown", bodyPart: "upper legs" })).toBe("jambes");
});
it("zoneCounts keeps the 7 zones in order, zeros included", () => {
  const c = zoneCounts([{ target: "lats", bodyPart: "back" }, { target: "lats", bodyPart: "back" }]);
  expect(c.map((z) => z.key)).toEqual(["pecs", "dos", "epaules", "bras", "abdos", "jambes", "cardio"]);
  expect(c.find((z) => z.key === "dos")?.count).toBe(2);
  expect(c.find((z) => z.key === "pecs")?.count).toBe(0);
});
it("splitPractised puts practised first, most recent first", () => {
  const practice = new Map([
    ["b", { record: 50, sessions: 1, lastDay: new Date("2026-12-01T12:00:00Z") }],
    ["c", { record: null, sessions: 2, lastDay: new Date("2026-12-03T12:00:00Z") }],
  ]);
  const { practised, others } = splitPractised([{ id: "a" }, { id: "b" }, { id: "c" }], practice);
  expect(practised.map((e) => e.id)).toEqual(["c", "b"]);
  expect(others.map((e) => e.id)).toEqual(["a"]);
});
it("libraryHref keeps the library filters only", () => {
  expect(libraryHref("42", { zone: "dos", periode: "7j", q: "", equipment: "barbell" })).toBe("/exercises/42?zone=dos&equipment=barbell");
  expect(libraryHref(null, {})).toBe("/exercises");
});
```

Les fixtures `UserSetLogRow` reprennent le helper de lignes de `src/lib/stats/aggregate.test.ts` s'il est exporté, sinon un petit `row()` local.

- [ ] **Step 2:** `npx vitest run src/lib/exerciseLibrary.test.ts` → FAIL (module absent).
- [ ] **Step 3:** Implémenter.
- [ ] **Step 4:** → PASS ; `npm test` vert.
- [ ] **Step 5:** Commit `feat: exercise library data (practice, zones, filters href)`.

### Task 2: Bibliothèque PC — chargeur, filtres, recherche, liste

**Files:**
- Create: `src/lib/server/exerciseLibrary.ts`, `src/components/exercises/desktop/LibraryDesk.tsx` (serveur), `LibraryFilters.tsx`, `LibrarySearch.tsx` (client), `src/components/exercises/useUrlParams.ts`
- Modify: `src/components/exercises/FilterBar.tsx` (utilise `useUrlParams`, rendu inchangé), `src/app/exercises/page.tsx`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `useUrlParams()` → `{ get(key: string): string; set(key: string, value: string): void }` : la logique `updateParam` actuelle de `FilterBar` (garde le `pathname`, `router.push` dans une transition).
  - `loadExerciseLibrary(userId: string | null, sp: Record<string, string | string[] | undefined>, selectedId?: string)` → `{ total: number; zones: ReturnType<typeof zoneCounts>; zone: MuscleZone | null; equipments: string[]; mineCount: number; practised: LibraryItem[]; others: LibraryItem[]; othersTotal: number; selected: LibraryDetail | null; templates: { id: string; name: string }[]; unit: string; params: Record<string, string> }`.
    - `LibraryItem = { id; name; target; equipment; image; isCustom: boolean; practice: Practice | null }`.
    - Requête : exercices visibles filtrés en base par `q`, `equipment`, `category`, `target`, `source=mine` (`ownerId: userId`) ; la zone est filtrée en JS (`zoneOfExercise`) ; `zones` est compté avant le filtre de zone (facettes). `others` limité aux 100 premiers (`othersTotal` = total).
    - `selected` = `selectedId` s'il est fourni, sinon le premier de `practised`, sinon le premier de `others`, sinon null ; `LibraryDetail` = l'exercice complet (`gifUrl`, `secondaryMuscles`, `instructionStepsFr`, `attribution`, `ownerId`, `bodyPart`) + `practice` + `explicit: boolean` (vrai si choisi par l'URL).
    - `templates` : séances types de l'utilisateur dans l'ordre de la page Séances.
- [ ] **Step 1:** `useUrlParams` extrait ; `FilterBar` l'utilise. Captures 390 de `/exercises` et `/exercises?equipment=barbell` identiques à `dev`.
- [ ] **Step 2:** `LibraryDesk({ data })` :
  - `DesktopTopBar` titre « Exercices », actions : `LibrarySearch` (placeholder `Rechercher parmi {total formaté fr-FR} exercices…`, debounce 300 ms sur `q`, largeur `w-[320px]`) et lien accent « + Créer » (`/exercises/new`).
  - Grille `grid-cols-[190px_minmax(0,1fr)_300px] items-start gap-4`.
  - `LibraryFilters` (DeskCard, `sticky top-4`) : « Zone » (Toutes + 7 zones avec compte, bouton actif `bg-accent-100 text-accent-700`, `set("zone", …)`), « Équipement » (pastilles wrap, capitalisées, re-cliquer retire), « Source » (Tous / Mes exercices {mineCount}, `set("source", "mine" | "")`), « Réinitialiser » si un filtre est actif.
  - Liste (DeskCard) : titre = résumé des filtres (« Pectoraux · barbell » ou « Tous les exercices »), aside « {n} exercices ». Section « Déjà pratiqués · n » (si n > 0) : image 36, nom (+ `CustomBadge`), « target · equipment », à droite record (`formatLoad(record, unit)`, ou « — ») et `formatDaysAgo(lastDay)` en petit, puis le bouton + (Task 3, emplacement vide ici). Section « Autres · n » : même ligne sans chiffres. Au-delà de 100 : « + {othersTotal − 100} autres, affine la recherche ». Ligne = lien `libraryHref(id, params)` avec `scroll={false}` ; ligne sélectionnée (`selected.explicit && selected.id === id`) en `bg-accent-100`. Vide : « Aucun exercice ne correspond. ».
  - Colonne droite : emplacement de la fiche (Task 3).
- [ ] **Step 3:** `/exercises` : `<div className="lg:hidden">` (contenu actuel inchangé) + `<div className="hidden lg:block"><LibraryDesk data={await loadExerciseLibrary(userId, sp)} /></div>`.
- [ ] **Step 4:** Captures 1440/1024 ; lint/tsc ; commit `feat: desktop exercise library (filters, search, compact list)`.

### Task 3: Fiche et « Ajouter à une séance »

**Files:**
- Create: `src/components/exercises/desktop/ExerciseSheet.tsx` (serveur), `src/components/exercises/desktop/AddToTemplateMenu.tsx` (client)
- Modify: `LibraryDesk.tsx`, `src/app/exercises/[id]/page.tsx`

**Interfaces:**
- Produces: `AddToTemplateMenu({ exerciseId: string; exerciseName: string; templates: { id: string; name: string }[]; variant: "icon" | "button" })` : `DropdownMenu` ; un item par séance type → `POST /api/workout-exercises { workoutId, exerciseId, plannedSets: 3 }` puis toast « Ajouté à {séance} » (échec : « Impossible d'ajouter l'exercice ») ; sans séance type : item désactivé « Aucune séance type » + lien « Créer une séance » (`/workouts/new`). `icon` = bouton + 26 px accent (`aria-label="Ajouter {nom} à une séance"`), `button` = « + Ajouter à une séance ▾ » pleine largeur.
- [ ] **Step 1:** `ExerciseSheet({ detail, templates, unit, closeHref, userId })` (DeskCard `sticky top-4 max-h-[calc(100dvh-2rem)] overflow-y-auto`) : en-tête « Fiche » + ✕ (lien `closeHref`, seulement si `detail.explicit`) ; image animée `gifUrl` carrée pleine largeur ; nom + `CustomBadge` ; pastilles cible / équipement / zone ; « Secondaires : … » ; 3 chiffres Record / Séances / Dernière (`formatLoad`, nombre, `formatDaysAgoShort`, « — » si jamais pratiqué) ; instructions numérotées (même style que la fiche mobile) ; `CustomExerciseActions` si `ownerId === userId` ; `AddToTemplateMenu variant="button"` ; lien « Voir mes stats → » vers `/stats/exercices/{id}` seulement si pratiqué. Sans exercice : « Choisis un exercice ».
- [ ] **Step 2:** Bouton + des lignes = `AddToTemplateMenu variant="icon"` placé au-dessus du lien de la ligne (`relative z-10`).
- [ ] **Step 3:** `/exercises/[id]` : vue mobile inchangée dans `lg:hidden` ; PC = `LibraryDesk` avec `loadExerciseLibrary(userId, sp, id)` (la page lit aussi `searchParams`) ; `closeHref = libraryHref(null, params)`.
- [ ] **Step 4:** Playwright 1440 : filtre zone + équipement → URL et liste ; clic sur une ligne → URL `/exercises/<id>?…` avec les filtres, ligne surlignée, `scrollY` inchangé ; ✕ revient à la liste filtrée ; + d'une ligne → menu → ajout dans une séance type temporaire (créée puis supprimée par le script), toast. Captures 1440/1024 clair/sombre, compte vide.
- [ ] **Step 5:** lint/tsc ; commit `feat: desktop exercise sheet and add to a workout`.

### Task 4: Créer / modifier sur PC

**Files:**
- Modify: `src/components/exercises/CustomExerciseForm.tsx`

- [ ] **Step 1:** Dans le même composant (un seul état), ajouter seulement des éléments invisibles sous `lg` :
  - barre du haut PC `hidden lg:flex` (`DesktopTopBar`-like : titre « Créer un exercice » / « Modifier l'exercice », sous-titre « Il n'apparaîtra que pour toi », actions « Annuler » (lien vers la fiche ou `/exercises`) et « Enregistrer » (`type="submit" form="custom-exercise-form"`)) ; l'en-tête mobile et le bouton d'envoi mobile reçoivent `lg:hidden` ;
  - le `<form>` reçoit `id="custom-exercise-form"` et `lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-4 lg:space-y-0`, les champs dans une `DeskCard`-like `lg:rounded-[18px] lg:bg-panel lg:p-[18px]` ;
  - colonne droite `hidden lg:block` « Aperçu » : la ligne de bibliothèque (image ou placeholder, nom ou « Nom de l'exercice », « muscle · équipement ») mise à jour en direct, + la phrase « C'est ainsi qu'il apparaîtra dans la bibliothèque et dans le catalogue de l'éditeur de séance. » ;
  - la zone « Fichier » accepte aussi un dépôt (`onDragOver`/`onDrop` → même traitement que l'input), libellé « Glisse une image ici ou clique pour choisir un fichier » visible seulement `lg`.
  - Racine : `lg:max-w-none` à la place de `lg:max-w-2xl`.
- [ ] **Step 2:** Captures 390 de `/exercises/new` et d'une édition identiques à `dev` ; 1440/1024 relues ; Playwright : taper un nom met à jour l'aperçu ; Enregistrer de la barre du haut crée l'exercice (supprimé ensuite).
- [ ] **Step 3:** lint/tsc ; commit `feat: desktop custom exercise form with live preview`.

### Task 5: Vérification et merge

- [ ] **Step 1:** Captures 390 `dev` vs branche, comptes test et vide : `/exercises`, `/exercises?equipment=barbell&zone=dos&source=mine`, `/exercises/<id catalogue>`, `/exercises/new` → `SAME`.
- [ ] **Step 2:** Captures 1440/1024 clair/sombre relues contre `exercices.html` (variante B).
- [ ] **Step 3:** `npm test`, `npm run lint`, `npm run build` ; agent `next16-checker`.
- [ ] **Step 4:** Revue finale (opus) avec la Review Focus ; une passe de corrections ; merge `--no-ff` dans `dev` ; mémoire.
