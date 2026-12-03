# Vue desktop, étape 4 : Séances — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Donner aux pages `/workouts` (liste, éditeur, simulation, nouvelle séance, suggestion) leur mise en page PC décrite dans la spec, sans changer un pixel sur téléphone.

**Architecture:** Chaque page serveur rend la vue mobile actuelle dans `<div className="lg:hidden">` et une vue `desktop/*` dans `<div className="hidden lg:block">`, comme l'accueil. Pas de `DesktopSwitch` ici : ces pages sont rendues côté serveur sans écran de chargement, donc un switch JS ferait apparaître la mise en page mobile sur PC avant l'hydratation. Ce qui ne doit tourner que sur PC (le fetch du catalogue) est conditionné par `useIsDesktop()`. La logique partagée (actions sur une séance, état de l'éditeur, contrôles des séries) est extraite des composants mobiles sans changer leur rendu.

**Tech Stack:** Next.js 16.3 App Router, React 19, Tailwind 4, dnd-kit (`@dnd-kit/core`, `@dnd-kit/sortable`), Vitest, Playwright (captures).

**Spec:** `docs/superpowers/specs/2026-12-03-desktop-layout-design.md` (section « Séances `/workouts` »), maquette `docs/superpowers/specs/2026-12-03-desktop-mockups/seances.html`.

## Global Constraints

- Point de rupture `lg` = 1024 px ; sous `lg`, rendu identique au pixel à `dev` (captures 390 px comparées avec `cmp`).
- La séance en direct `/workouts/[id]/active` n'est pas touchée.
- Cartes : `DeskCard` (`rounded-[18px] bg-panel p-[18px]`) ; barre du haut : `DesktopTopBar` ; couleurs par tokens du thème (clair et sombre).
- Pas d'élément qui duplique une navigation déjà visible (pas de bouton retour « ← Séances » sur PC : la sidebar le fait).
- Textes en français. Commits sur `feat/desktop-workouts`, `--no-ff` dans `dev`, pas de push.

## Review Focus

1. Compte sans séance type : la liste montre la carte « + Nouvelle séance » seule et un état vide pour les séances passées ; la simulation affiche son message « Crée d'abord un template… » ; aucun crash.
2. Glisser un exercice du catalogue sur une carte existante (pas seulement sur la zone de dépôt) l'ajoute en fin de liste ; glisser un exercice déjà présent ne fait rien (grisé, non déplaçable).
3. Redimensionner au-dessus/au-dessous de 1024 px sur l'éditeur : les deux vues sont montées, une modification faite sur PC est enregistrée côté serveur ; la vue mobile reprend l'état serveur au prochain chargement (pas de perte côté serveur).
4. Séance passée (non template) ouverte dans l'éditeur : résumé avec « Démarrer la séance » (lien vers `/active`), Dupliquer, Supprimer ; sous-titre = date, pas « Séance type ».
5. Téléphone : aucune requête `/api/exercises` au chargement de l'éditeur (le catalogue PC ne fetch que si `useIsDesktop()`).

---

### Task 1: Données et actions partagées

**Files:**
- Modify: `src/lib/dates.ts`, `src/lib/templates.ts`, `src/lib/stats/simulation.ts`, `src/lib/types.ts`, `src/app/api/exercises/route.ts`
- Create: `src/lib/workoutActions.ts`
- Test: `src/lib/dates.test.ts`, `src/lib/templates.test.ts`, `src/lib/stats/simulation.test.ts` (ajouts)

**Interfaces:**
- Produces:
  - `formatDaysAgoShort(day: Date | undefined, now: Date): string` → `"jamais"`, `"auj."`, `"hier"`, `"3 j"` (jours civils Paris, comme `formatDaysAgo`).
  - `toSimTemplate(w: { id: string; name: string; exercises: { plannedSets: number; plannedSetType: string; dropSteps: number; dropScope: string; exercise: { target: string; bodyPart: string; secondaryMuscles: unknown } }[] }): SimTemplate` dans `templates.ts` ; `secondaryMuscles` non tableau → `[]`, éléments non string ignorés. Remplace le mapping inline de `src/app/workouts/simulation/page.tsx`.
  - `templateSummary(t: SimTemplate, restSeconds: number): { minutes: number; sets: number; exercises: number; muscles: { slug: MuscleSlug; label: string; sets: number }[] }` dans `simulation.ts` : `minutes` = `sessionMinutes`, `sets` = somme des `plannedSets`, `muscles` = `weeklyMuscleSets([t], { [t.id]: 1 })` sans les zéros, tri décroissant.
  - `weeklyMinutes(templates: readonly SimTemplate[], plan: WeekPlan, restSeconds: number): number` = Σ `sessionMinutes(t) × plan[t.id]`.
  - `ExerciseSummary.secondaryMuscles?: string[]` ; `GET /api/exercises` renvoie `secondaryMuscles` (tableau de strings, normalisé comme `toSimTemplate`).
  - `workoutActions.ts` (client, sans React) : `confirmAndDeleteWorkout(w: { id: string; name: string; isTemplate: boolean }): Promise<boolean>` (le `window.confirm` et le texte actuels de `DeleteWorkoutButton`), `duplicateAsTemplate(id: string): Promise<string | null>` (id de la copie), `saveTemplateOrder(ids: string[]): Promise<boolean>`.

- [ ] **Step 1: Tests qui échouent**

```ts
// dates.test.ts
it("formatDaysAgoShort", () => {
  const now = new Date("2026-12-03T10:00:00Z");
  expect(formatDaysAgoShort(undefined, now)).toBe("jamais");
  expect(formatDaysAgoShort(new Date("2026-12-03T06:00:00Z"), now)).toBe("auj.");
  expect(formatDaysAgoShort(new Date("2026-12-02T20:00:00Z"), now)).toBe("hier");
  expect(formatDaysAgoShort(new Date("2026-11-30T12:00:00Z"), now)).toBe("3 j");
});
// templates.test.ts
it("toSimTemplate keeps string secondary muscles only", () => {
  const t = toSimTemplate({ id: "t", name: "Push", exercises: [{ plannedSets: 3, plannedSetType: "normal", dropSteps: 2, dropScope: "last",
    exercise: { target: "pectorals", bodyPart: "chest", secondaryMuscles: ["triceps", 4, null] } }] });
  expect(t.exercises[0].secondaryMuscles).toEqual(["triceps"]);
  expect(toSimTemplate({ ...t, exercises: [{ ...t.exercises[0], exercise: { target: "pectorals", bodyPart: "chest", secondaryMuscles: null } }] } as never).exercises[0].secondaryMuscles).toEqual([]);
});
// simulation.test.ts — réutiliser les fixtures du fichier
it("templateSummary: sets, exercises, muscles sorted without zeros", () => {
  const t = { id: "t", name: "Push", exercises: [
    { target: "pectorals", bodyPart: "chest", secondaryMuscles: ["triceps"], plannedSets: 4, plannedSetType: "normal", dropSteps: 2, dropScope: "last" },
    { target: "triceps", bodyPart: "upper arms", secondaryMuscles: [], plannedSets: 3, plannedSetType: "normal", dropSteps: 2, dropScope: "last" },
  ] };
  const s = templateSummary(t, 90);
  expect(s).toMatchObject({ sets: 7, exercises: 2, minutes: sessionMinutes(t, 90) });
  expect(s.muscles.map((m) => [m.slug, m.sets])).toEqual([["triceps", 5], ["pectoraux", 4]]);
});
it("weeklyMinutes sums sessionMinutes × times, 0 for unplanned", () => {
  expect(weeklyMinutes([a, b], { [a.id]: 2, [b.id]: 0 }, 90)).toBe(2 * sessionMinutes(a, 90));
});
```

- [ ] **Step 2:** `npx vitest run src/lib` → FAIL (fonctions absentes).
- [ ] **Step 3:** Implémenter les quatre fonctions, le champ `secondaryMuscles` (type + `select` + normalisation dans la route), `workoutActions.ts`. `DeleteWorkoutButton`, `WorkoutEditor.deleteWorkout/duplicateAsTemplate` et `WorkoutsView.handleDragEnd` appellent les nouvelles actions (même texte, même comportement). La page simulation utilise `toSimTemplate`.
- [ ] **Step 4:** `npm test` → PASS ; `curl -s 'localhost:3000/api/exercises?limit=1'` (session de test) contient `secondaryMuscles`.
- [ ] **Step 5:** Commit `feat: shared workout data and actions for the desktop views`.

### Task 2: Liste `/workouts` sur PC

**Files:**
- Create: `src/components/workouts/desktop/WorkoutsDesk.tsx`, `src/components/workouts/desktop/TemplateCard.tsx`
- Modify: `src/app/workouts/page.tsx`, `src/components/workouts/WorkoutsView.tsx` (retirer `lg:max-w-2xl`, mort après ce changement)

**Interfaces:**
- Consumes: Task 1 (`formatDaysAgoShort`, `toSimTemplate`, `sessionMinutes`, `templateMuscles`, `lastDoneByTemplate`, `workoutActions`).
- Produces: `WorkoutsDesk({ templates: DeskTemplate[]; sessions: DeskSession[] })` ; `DeskTemplate = { id; name; muscles: string[]; exercises: number; minutes: number; lastDone: string }` ; `DeskSession = { id; name; day: string /* « Jeu. 3 déc. », formatDayDate */; exercises: number }`.

- [ ] **Step 1:** La page charge en plus `user.restSeconds`, les exercices des templates (plan + `target/bodyPart/secondaryMuscles`) et `sourceId/date/createdAt` des séances ; construit `DeskTemplate`/`DeskSession` (durée `sessionMinutes(toSimTemplate(t), restSeconds)`, `lastDone` via `formatDaysAgoShort`). Rendu : `<><div className="lg:hidden"><WorkoutsView …/></div><div className="hidden lg:block"><WorkoutsDesk …/></div></>`.
- [ ] **Step 2:** `WorkoutsDesk` :
  - `DesktopTopBar` titre « Séances », sous-titre « {n} séances types · glisse ⠿ pour réordonner » (sans la 2e partie si n < 2), actions : lien « Simuler ma semaine » (style `btn2`, icône `ChartNoAxesColumn`) et lien accent « + Nouvelle séance » (`/workouts/new`), `whitespace-nowrap`.
  - Grille `grid-cols-3 gap-4` de `TemplateCard` triables (dnd-kit, `rectSortingStrategy`, sauvegarde via `saveTemplateOrder` puis `router.refresh()`, retour à l'ordre précédent + toast « L'ordre n'a pas pu être enregistré » en cas d'échec). Dernière case : lien en pointillés « + Nouvelle séance », `min-h-[200px]`.
  - `TemplateCard` (DeskCard, `ring-2 ring-accent` pour la première) : nom en `font-heading` + poignée `GripVertical` (seule zone de drag, `aria-label="Déplacer {nom}"`) ; pastilles muscles (`templateMuscles`, « — » si vide) ; 3 mini-chiffres Exos / Durée (`~{min} min`, « — » si 0) / Dernière ; actions : `StartWorkoutButton` « Démarrer » (`bg-accent! text-accent-foreground!`), lien « Modifier », bouton « Dupliquer » (`duplicateAsTemplate` → `router.push` vers la copie), menu `⋯` avec « Supprimer » (`confirmAndDeleteWorkout` → `router.refresh()`).
  - DeskCard « Séances passées », aside « clique une ligne pour l'ouvrir » : tableau Date / Séance / Exercices / action ; ligne cliquable (lien étiré `after:absolute after:inset-0` sur le nom, comme le tableau des stats) ; cellule action au-dessus du lien (`relative z-10`) : `StartWorkoutButton` « Reprendre » + menu `⋯` « Supprimer ». Vide : « Aucune séance pour l'instant. »
- [ ] **Step 3:** Captures 1440 et 1024, clair ; compte vide. Les 3 colonnes tiennent à 1024 (sinon : `xl:grid-cols-3 grid-cols-2`, ruling).
- [ ] **Step 4:** `npm run lint`, `npx tsc --noEmit` propres ; commit `feat: desktop workouts list (template cards, past sessions table)`.

### Task 3: Éditeur sur PC — colonnes centre et résumé

**Files:**
- Create: `src/components/workouts/useWorkoutEditor.ts`, `src/components/workouts/SetPlanControls.tsx`, `src/components/workouts/desktop/WorkoutEditorDesk.tsx`, `src/components/workouts/desktop/DeskExerciseCard.tsx`, `src/components/workouts/desktop/EditorSummary.tsx`
- Modify: `src/components/workouts/WorkoutEditor.tsx`, `src/components/workouts/SortableExerciseItem.tsx`, `src/app/workouts/[id]/page.tsx`

**Interfaces:**
- Produces:
  - `useWorkoutEditor(workout: WorkoutEditorData)` → `{ items, name, busy, deleting, rename(name: string): Promise<void>, addExercise(e: ExerciseSummary): Promise<void>, removeExercise(id), updatePlan(id, patch), reorder(activeId: string, overId: string): Promise<void>, deleteWorkout(), duplicate(), startFromTemplate() }` — le corps actuel de `WorkoutEditor` déplacé tel quel ; l'état du champ de titre reste dans chaque vue.
  - `SetPlanControls({ item, onPlanChange })` : le bloc séries / type / paliers actuel de `SortableExerciseItem` (avec `Chip`), même balisage.
  - `WorkoutEditorData` gagne `restSeconds: number` ; `ExerciseSummary.secondaryMuscles` rempli par la page.
  - `WorkoutEditorDesk({ workout })` : grille `grid-cols-[260px_minmax(0,1fr)_240px] items-start gap-4` ; la colonne gauche est un emplacement rempli à la Task 4 (`<CatalogPanel …/>`).

- [ ] **Step 1:** Extraire `useWorkoutEditor` et `SetPlanControls` ; `WorkoutEditor` et `SortableExerciseItem` les utilisent. Retirer les `lg:` morts de `WorkoutEditor`. Vérifier : `npm test`, et captures mobiles de `/workouts/<template>` et `/workouts/<séance>` identiques à `dev` (`cmp`).
- [ ] **Step 2:** `WorkoutEditorDesk` :
  - `DesktopTopBar` : titre éditable (clic → input, Entrée/blur enregistre via `rename`, Échap annule, comme le mobile), sous-titre « Séance type · enregistrée automatiquement » ou la date longue (séance passée).
  - Centre, DeskCard « Exercices », aside « {n} · glisse pour réordonner » : `DeskExerciseCard` triables (grille `16px 44px 1fr 24px` : poignée, image 44, nom + « muscle · équipement », ✕ rouge ; 2e ligne en colonnes 3–4 : `SetPlanControls`). Zone de dépôt en bas : bordure pointillée, « Glisse un exercice du catalogue ici » (id droppable `"editor-drop"`). Liste vide : la zone seule.
  - Droite, `EditorSummary` : DeskCard « Résumé » : Durée estimée `~{minutes} min`, Séries, Exercices (lignes `kv`) ; barres séries par muscle (`templateSummary(toSimTemplate-like de items, restSeconds)`, largeur relative au max, `formatSets` à 1 décimale) ; actions empilées : template → « Démarrer une séance » (`startFromTemplate`, désactivé si vide), séance → lien « Démarrer la séance » ; « Dupliquer » ; « Supprimer » (rouge).
- [ ] **Step 3:** La page passe `restSeconds` (user) et `secondaryMuscles` ; rend les deux vues (`lg:hidden` / `hidden lg:block`).
- [ ] **Step 4:** Captures 1440/1024 d'un template et d'une séance passée ; lint/tsc ; commit `feat: desktop workout editor (exercise cards and summary)`.

### Task 4: Catalogue de l'éditeur et glisser-déposer

**Files:**
- Create: `src/components/workouts/desktop/CatalogPanel.tsx`
- Modify: `src/components/workouts/desktop/WorkoutEditorDesk.tsx`

**Interfaces:**
- Consumes: `useWorkoutEditor.addExercise`, `useIsDesktop`.
- Produces: `CatalogPanel({ presentIds: ReadonlySet<string>; bodyParts: string[]; onAdd(e: ExerciseSummary): void })` ; draggables d'id `catalog:<exerciseId>` avec `data: { exercise }`.

- [ ] **Step 1:** `CatalogPanel` (DeskCard « Ajouter », `sticky top-4 max-h-[calc(100dvh-2rem)] overflow-y-auto`) : onglets segmentés **Catalogue | Suggérer par muscles**.
  - Catalogue : recherche (debounce 250 ms) + select muscle (`/api/exercises/targets`, « Tous les muscles ») → `/api/exercises?q=&target=&limit=30`, comme `ExercisePicker`.
  - Suggérer : pastilles des body parts (`bodyPartLabel`, multi-sélection ; la liste vient de la page, même requête `distinct bodyPart` que `/suggest`, prop `bodyParts: string[]`) → `/api/exercises?bodyPart=a,b&limit=500`. Aucune pastille choisie : « Choisis un ou plusieurs muscles ».
  - Même ligne pour les deux : image 36, nom, « target · equipment », bouton `+` accent (`aria-label="Ajouter {nom}"`). Exercice déjà présent : `opacity-45`, « déjà dans la séance » à la place du +, non déplaçable.
  - Aucun fetch tant que `useIsDesktop()` est faux.
- [ ] **Step 2:** Un seul `DndContext` dans `WorkoutEditorDesk` : `onDragEnd` — id `catalog:*` déposé sur `"editor-drop"` ou sur une carte → `addExercise(data.exercise)` (ajout en fin) ; sinon réordonnancement via `reorder`. `DragOverlay` montre la ligne du catalogue pendant le glisser. La page passe `bodyParts` (même requête que `/suggest`).
- [ ] **Step 3:** Playwright 1440 : ajout par +, glisser sur la zone et sur une carte, réordonner, l'exercice ajouté apparaît grisé dans le catalogue ; à 390 px, aucune requête `/api/exercises` au chargement de l'éditeur.
- [ ] **Step 4:** lint/tsc ; commit `feat: desktop editor catalogue with drag and drop`.

### Task 5: Simulation sur PC

**Files:**
- Create: `src/components/workouts/desktop/SimulationDesk.tsx`
- Modify: `src/components/workouts/WeekSimulation.tsx` (exporter `GoalMeter`, `SimulationHelp`, `formatMinutes`, `STATUS`, et extraire `MuscleBars({ shown, scale })` sans changer le balisage ; retirer les `lg:` morts), `src/app/workouts/simulation/page.tsx`

**Interfaces:**
- Consumes: `weeklyMinutes` (Task 1), `useWeekPlan` ci-dessous.
- Produces: `useWeekPlan(templates)` → `{ plan, setTimes, toggle }` extrait de `WeekSimulation` (même logique `lastTimes`).

- [ ] **Step 1:** Extractions ; captures mobiles `/workouts/simulation` identiques à `dev`.
- [ ] **Step 2:** `SimulationDesk` : `DesktopTopBar` « Simuler ma semaine », sous-titre « Choisis tes séances et leur fréquence », actions = `SimulationHelp`. Grille `grid-cols-[280px_minmax(0,1fr)_260px] items-start gap-4` :
  - gauche DeskCard « Ma semaine type » : case, nom, `~{min} min` (muted), stepper − ×n + ;
  - centre DeskCard « Séries par muscle / semaine », aside « zone idéale 10–20 » : `MuscleBars` ;
  - droite : DeskCard « Objectif » (`{sessions} / {goal}` en grand + « séances par semaine » + `GoalMeter`), DeskCard « Équilibre » (lignes de `muscleBalance`, OK / « + {muscle} »), DeskCard « Temps » (`formatMinutes(weeklyMinutes(...))` + « par semaine »).
  - Sans template : DeskCard unique avec le message mobile.
- [ ] **Step 3:** Captures 1440/1024 clair/sombre ; lint/tsc ; commit `feat: desktop week simulation`.

### Task 6: Nouvelle séance et suggestion

**Files:**
- Modify: `src/app/workouts/new/page.tsx`, `src/components/workouts/MuscleSuggestForm.tsx`

- [ ] **Step 1:** Classes `lg:` seulement : racine `lg:mt-4 lg:rounded-[18px] lg:bg-panel lg:p-[18px]` (garde `mx-auto lg:max-w-2xl`). Barre fixe de la suggestion : alignée sur la carte (inchangée si déjà correcte à la capture).
- [ ] **Step 2:** Captures 390 identiques à `dev` ; 1440/1024 relues ; commit `feat: desktop new workout and suggestion as centred cards`.

### Task 7: Vérification et merge

- [ ] **Step 1:** Captures 390 `dev` vs branche, comptes test et vide : `/workouts`, `/workouts/<template>`, `/workouts/<séance>`, `/workouts/simulation`, `/workouts/new`, `/workouts/<template>/suggest` → toutes `SAME`.
- [ ] **Step 2:** Captures 1440 et 1024, clair et sombre, les 5 pages ; relues contre `seances.html`.
- [ ] **Step 3:** `npm test`, `npm run lint`, `npm run build` (seuls les 2 avertissements Turbopack connus) ; agent `next16-checker`.
- [ ] **Step 4:** Revue finale (opus) avec la Review Focus ; une passe de corrections ; merge `--no-ff` dans `dev` ; mémoire à jour.
