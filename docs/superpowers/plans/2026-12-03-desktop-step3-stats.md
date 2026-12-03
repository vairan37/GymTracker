# Vue desktop — étape 3 : stats — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Donner aux stats leur mise en page PC validée : onglets dans la barre du haut, sans « Aperçu » ; Exercices en tableau triable + fiche ; Muscles en heatmap 12 semaines + radar/classement ou fiche ; Séances en chiffres clés + objectif/équipement + historique avec PR battus. Le mobile reste identique.

**Architecture:** Chaque page `/stats/*` choisit sa vue avec un petit composant client `DesktopSwitch` (`useIsDesktop`) : la vue mobile actuelle en dessous de `lg`, une vue `src/components/stats/desktop/*` au-dessus. Les vues desktop réutilisent les fiches existantes (`ExerciseDetail`, `MuscleDetail`, avec un mode `embedded` sans bouton retour) et les graphiques existants. Les retouches provisoires de la v1 dans les composants stats sont annulées (retour au code de `344953c`, sauf les ajouts de l'étape 2 dans `charts/`). Les nouveaux calculs sont des fonctions pures testées.

**Tech Stack:** Next.js 16.3 (App Router), React 19, Tailwind 4, Recharts, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-03-desktop-layout-design.md` (sections « Stats » et « Données nouvelles ») · maquette `docs/superpowers/specs/2026-12-03-desktop-mockups/stats.html`

## Global Constraints

- Sous `lg` : rendu identique au pixel près à `dev` sur `/stats`, `/stats/exercices`, `/stats/exercices/[id]`, `/stats/muscles`, `/stats/muscles/[muscle]`, `/stats/seances`.
- Pas de redirection : `/stats` garde son URL et affiche la vue Exercices sur PC (Aperçu mobile intact).
- Onglets desktop : Exercices | Muscles | Séances ; Exercices actif sur `/stats` et `/stats/exercices*`.
- Sélection = navigation (`StatsLink`, qui garde `?periode=`), sans remonter en haut de page (`scroll={false}`) ; le retour arrière revient à la sélection d'avant ; tri et filtres du tableau survivent à la navigation.
- Heatmap muscles : 12 semaines de Paris, groupes de `MUSCLE_GROUPS` sans Cardio, Avant-bras seulement s'il a au moins une série sur les 12 semaines ; mêmes teintes que l'accueil (`heatLevel`).
- PR battus d'une séance : nombre d'exercices dont la séance est un PR au sens de `exerciseSessions(...).isPr` (la première séance d'un exercice n'est pas un PR) — même définition que `latestPrInRange`.
- Briques : `DesktopTopBar`, `DeskCard`, `KpiCard`, `trendPercent`, `formatTrend` ; cartes `bg-panel`, `gap-4`.
- Commits conventionnels en anglais sur `feat/desktop-stats` ; merge `--no-ff` dans `dev`, jamais de push.

## Review Focus

1. Mobile identique sur les 6 routes stats (dont une fiche exercice et une fiche muscle) — Task 6.
2. `/stats/exercices/<id>` d'un exercice pas pratiqué sur la période, ou inconnu : la fiche montre son état vide, aucune ligne surlignée, pas d'erreur — capture Task 6.
3. Clic sur une ligne : la période, le tri et les filtres restent ; la page ne remonte pas ; Retour revient à l'exercice d'avant — vérif Playwright Task 6.
4. Compte vide, et période sans données : chaque vue desktop montre un état vide, pas de graphique cassé — capture `vide@local.dev` Task 6.
5. PR battus : la première séance d'un exercice ne compte pas ; deux exercices en PR dans la même séance comptent 2 — test `prsBySession` Task 1.

---

### Task 1: Calculs (heatmap par muscle, PR par séance, exercices par séance, tri du tableau)

**Files:**
- Create: `src/lib/stats/desktop.ts`, `src/lib/stats/desktop.test.ts`
- Modify: `src/lib/stats/home.ts` (la boucle de semaines de `weeklySetsByZone` devient un helper partagé `lastWeeks(today, weeks)` exporté), `src/lib/stats/index.ts`

**Interfaces:**
- Consumes: `weeklySetsByZone` et sa fixture de test (`home.test.ts`), `setsByMuscle`, `filterRows`, `exerciseSessions`, `groupBy`-équivalent local, `ExerciseSummary`.
- Produces:
  - `lastWeeks(today: Date, weeks: number): { key: string; start: Date; range: DateRange }[]` (dans `home.ts`, réutilisé par `weeklySetsByZone`).
  - `type MuscleWeeks = { weeks: { key: string; start: Date }[]; muscles: { slug: MuscleSlug; label: string; sets: number[] }[] }` ; `weeklySetsByMuscle(allRows: readonly StatRow[], today: Date, weeks = 12): MuscleWeeks` — ordre `MUSCLE_GROUPS`, sans `cardio`, sans `avant-bras` si toutes ses semaines valent 0.
  - `prsBySession(allRows: readonly StatRow[], bodyWeightKg: number | null): Map<string, number>` — clé `workoutId`, valeur > 0 seulement.
  - `exercisesBySession(rows: readonly StatRow[]): Map<string, number>` — exercices distincts par `workoutId`.
  - `type ExerciseTableSort = { key: "name" | "muscle" | "sessions" | "load" | "progression"; desc: boolean }` ; `DEFAULT_EXERCISE_TABLE_SORT = { key: "load", desc: true }` ; `sortExerciseTable(list: readonly ExerciseSummary[], sort: ExerciseTableSort): ExerciseSummary[]` — texte comparé avec `localeCompare("fr")` sur `name` / `muscleLabel(muscle)` ; les `null` (`lastLoad`, `progression`) toujours en dernier quel que soit le sens ; égalité → plus récent d'abord (`lastDay`).

- [ ] **Step 1: Write the failing tests** in `src/lib/stats/desktop.test.ts` (même fixture que `home.test.ts` : copier `day`, `today`, `ds`, `rows`, `bw`)
  ```ts
  it("lists muscles per week, cardio out, forearms only when worked", () => {
    const { weeks, muscles } = weeklySetsByMuscle(rows, today, 3);
    expect(weeks.map((w) => w.key)).toEqual(["2026-10-05", "2026-10-12", "2026-10-19"]);
    expect(muscles.map((m) => m.slug)).not.toContain("cardio");
    expect(muscles.map((m) => m.slug)).not.toContain("avant-bras");
    expect(muscles).toHaveLength(10);
    expect(muscles.find((m) => m.slug === "pectoraux")!.sets).toEqual([4, 1, 0]);
    expect(muscles.find((m) => m.slug === "biceps")!.sets).toEqual([1, 1, 1]);
  });
  it("counts PRs per session, the first session of an exercise being a baseline", () => {
    // bench: w1 70 (baseline), w2 72.5 (PR), w3 70 ; curl: w1 G12 (baseline), w3 G14 (PR), w4 bilateral 30 (baseline of its mode)
    expect(Object.fromEntries(prsBySession(rows, bw))).toEqual({ w2: 1, w3: 1 });
  });
  it("counts distinct exercises per session", () => {
    expect(Object.fromEntries(exercisesBySession(rows))).toEqual({ w1: 2, w2: 2, w3: 2, w4: 1 });
  });
  it("sorts the table, missing values last both ways", () => {
    const list = exerciseSummaries(rows, bw); // bench 70, curl 30, pullup 80 (bw) …
    const names = (s: ExerciseTableSort) => sortExerciseTable(list, s).map((e) => e.exerciseId);
    expect(names({ key: "load", desc: true })).toEqual(["pullup", "bench", "curl"]);
    expect(names({ key: "load", desc: false })).toEqual(["curl", "bench", "pullup"]);
    expect(names({ key: "progression", desc: true }).at(-1)).toBe("pullup"); // one session: no progression
    expect(names({ key: "progression", desc: false }).at(-1)).toBe("pullup");
  });
  ```
  (Si une charge de la fixture diffère de ce commentaire, `aggregate.test.ts` fait foi : aligner l'attendu sur `exerciseSummaries` réel, pas sur l'implémentation du tri.)
- [ ] **Step 2:** `npx vitest run src/lib/stats/desktop.test.ts` → FAIL (module introuvable).
- [ ] **Step 3:** Implémenter ; extraire `lastWeeks` de `weeklySetsByZone` (ses tests restent verts).
- [ ] **Step 4:** `npx vitest run src/lib/stats` → PASS.
- [ ] **Step 5: Commit** `feat: stats desktop figures (muscle heatmap, PRs and exercises per session, table sort)`

### Task 2: Annuler les retouches provisoires v1 des stats, bascule mobile/desktop, en-tête desktop

**Files:**
- Restore from `344953c`: `src/components/stats/dashboard/StatsDashboard.tsx`, `exercises/ExerciseDetail.tsx`, `muscles/MuscleDetail.tsx`, `muscles/MusclesOverview.tsx`, `sessions/SessionsOverview.tsx`, `StatsTabs.tsx`, `PeriodSelector.tsx` ; Delete: `src/components/stats/grid.ts`
- Create: `src/components/desktop/DesktopSwitch.tsx`
- Modify: `src/app/stats/layout.tsx`, `src/components/stats/StatsTabs.tsx`, `src/components/stats/StatsLink.tsx` (si `scroll` n'est pas déjà transmis)

**Interfaces:**
- Produces:
  - `<DesktopSwitch mobile={ReactNode} desktop={ReactNode} />` (client) — `useIsDesktop() ? desktop : mobile`.
  - `<StatsTabs variant?: "mobile" | "desktop" />` — `mobile` (défaut) = rendu actuel inchangé ; `desktop` = Exercices, Muscles, Séances en pilules (`rounded-pill px-3.5 py-1.5 text-sm font-semibold`, actif `bg-accent text-accent-foreground`, sinon `bg-panel text-muted`), Exercices actif aussi sur `/stats` exact.
  - `ExerciseDetail` et `MuscleDetail` gagnent `embedded?: boolean` : sans le lien retour, rien d'autre ne change.
  - `MusclesOverview` et `SessionsOverview` exportent ce que les vues desktop réutilisent : `ZonesRadar` / `MuscleRanking` (cartes Répartition et Classement extraites telles quelles en composants sans `StatCard`), `GOAL_COLORS`, `EQUIPMENT_COLORS`, `Legend`, `GoalWeeksChart`, `EquipmentDonut` (extraits tels quels). Le rendu mobile doit rester le même DOM.

- [ ] **Step 1:** Restaurer les fichiers listés (`git checkout 344953c -- <fichiers>`), supprimer `grid.ts` ; `npx tsc --noEmit -p .` → 0 erreur.
- [ ] **Step 2:** Layout : racine `mx-auto max-w-lg px-4 pb-8 lg:max-w-none lg:px-0 lg:pb-0` ; le `h1` et le bloc onglets/période mobiles (classes de `344953c`) reçoivent `lg:hidden` ; ajouter avant eux `<div className="hidden lg:block"><DesktopTopBar title="Stats" actions={<Suspense fallback={null}><StatsTabs variant="desktop" /><PeriodSelector /></Suspense>} /></div>` ; le conteneur des enfants `mt-4`.
- [ ] **Step 3:** `DesktopSwitch`, variante desktop de `StatsTabs`, `embedded`, extractions ; `scroll={false}` passable à `StatsLink`.
- [ ] **Step 4:** `npx tsc --noEmit -p . && npm run lint && npm test` → PASS.
- [ ] **Step 5: Commit** `refactor: restore mobile stats components and add desktop stats header`

### Task 3: Vue Exercices desktop

**Files:**
- Create: `src/components/stats/desktop/ExercisesDesk.tsx`, `src/components/stats/desktop/ExerciseTableState.tsx`
- Modify: `src/app/stats/layout.tsx` (monte `ExerciseTableStateProvider` autour des enfants), `src/app/stats/page.tsx`, `src/app/stats/exercices/page.tsx`, `src/app/stats/exercices/[id]/page.tsx`

**Interfaces:**
- Consumes: Task 1 (`sortExerciseTable`, `DEFAULT_EXERCISE_TABLE_SORT`, `ExerciseTableSort`), Task 2 (`DesktopSwitch`, `ExerciseDetail embedded`), `exerciseSummaries`, `MUSCLE_GROUPS`, `formatLoad`, `formatPercent`, `StatsLink`, `EmptyState`.
- Produces:
  - `ExerciseTableStateProvider` / `useExerciseTableState(): { query; setQuery; muscle; setMuscle; equipment; setEquipment; sort; setSort }` — état gardé au niveau du layout, donc conservé quand on change d'exercice.
  - `<ExercisesDesk selectedId?: string />` — `grid grid-cols-12 gap-4 items-start` : `DeskCard` `col-span-7` titre « Exercices », `aside` « {n} pratiqués » ; recherche (même normalisation sans accents que `ExercisesList`) + selects Muscle / Équipement (options présentes sur la période) ; `<table>` colonnes Exercice, Muscle, Séances, Charge (`formatLoad`, « PDC » si `equipment === "body weight"` et `lastLoad` nul), Progr. (`formatPercent`, « – » si nulle) ; en-têtes = boutons de tri (`aria-sort`), re-clic inverse le sens ; ligne = `StatsLink` `scroll={false}` vers `/stats/exercices/{id}`, ligne sélectionnée `bg-surface` + `aria-current="true"`. `DeskCard` `col-span-5` `sticky top-4` : `ExerciseDetail embedded` de `selectedId ?? premier visible` ; aucun exercice : `EmptyState` (mêmes messages que `ExercisesList`).
  - Pages : `DesktopSwitch mobile={<StatsDashboard />|<ExercisesList />|<ExerciseDetail exerciseId={id} />} desktop={<ExercisesDesk … />}`.

- [ ] **Step 1:** Écrire `ExerciseTableState` et `ExercisesDesk` ; brancher les 3 pages.
- [ ] **Step 2:** `npx tsc --noEmit -p . && npm run lint && npm test` → PASS.
- [ ] **Step 3: Commit** `feat: desktop stats exercises (sortable table and sheet)`

### Task 4: Vue Muscles desktop

**Files:**
- Create: `src/components/desktop/SetsHeatmap.tsx`, `src/components/stats/desktop/MusclesDesk.tsx`
- Modify: `src/components/home/desktop/MuscleHeatmap.tsx` (devient un appel à `SetsHeatmap`), `src/app/stats/muscles/page.tsx`, `src/app/stats/muscles/[muscle]/page.tsx`

**Interfaces:**
- Consumes: Task 1 (`weeklySetsByMuscle`), Task 2 (`ZonesRadar`, `MuscleRanking`, `MuscleDetail embedded`, `DesktopSwitch`), `heatLevel`.
- Produces:
  - `<SetsHeatmap weeks={{ key: string; start: Date }[]} rows={{ key: string; label: string; sets: number[]; href?: string }[]} selectedKey?: string labelWidth?: number />` — le rendu actuel de `MuscleHeatmap` (teintes, légende, dates une semaine sur deux sous `xl`, `title` par case), généralisé : une ligne avec `href` est un `StatsLink` `scroll={false}` sur son libellé ; ligne sélectionnée : libellé en `text-accent font-semibold`.
  - `<MusclesDesk selected?: MuscleSlug />` — `DeskCard` pleine largeur titre « Séries par muscle et par semaine », `aside` « clique un muscle pour sa fiche » : `SetsHeatmap` de `weeklySetsByMuscle(allRows, today, 12)` (12 semaines, indépendant de la période), `href` `/stats/muscles/{slug}`, `labelWidth` 96. Dessous : sans `selected`, `grid grid-cols-2 gap-4` [`DeskCard` « Répartition par zone » → `ZonesRadar`, `DeskCard` « Classement » → `MuscleRanking`] ; avec `selected`, `DeskCard` → `MuscleDetail muscle={selected} embedded`. `dataset.sets` vide : `EmptyState`.

- [ ] **Step 1:** `SetsHeatmap` ; `MuscleHeatmap` de l'accueil passe dessus sans changer son rendu (8 semaines, zones, pas de lien).
- [ ] **Step 2:** `MusclesDesk` ; brancher les 2 pages.
- [ ] **Step 3:** `npx tsc --noEmit -p . && npm run lint && npm test` → PASS.
- [ ] **Step 4: Commit** `feat: desktop stats muscles (12-week heatmap, radar, ranking, sheet)`

### Task 5: Vue Séances desktop

**Files:**
- Create: `src/components/stats/desktop/SessionsDesk.tsx`
- Modify: `src/app/stats/seances/page.tsx`

**Interfaces:**
- Consumes: Task 1 (`prsBySession`, `exercisesBySession`), Task 2 (`GoalWeeksChart`, `EquipmentDonut`, `DesktopSwitch`), étape 2 (`periodTotals`), `countSets`, `weeklyGoalHistory`, `timeBuckets`, `sessionSummaries`, `KpiCard`, `trendPercent`.
- Produces: `<SessionsDesk />` —
  - ligne `grid-cols-4` : **Séances** (`periodTotals`, tendance, détail « sur {période} » / « au total ») ; **Objectif atteint** (« {atteintes} / {terminées} », détail « semaines terminées », sans tendance) ; **Volume moyen** (`volume / sessions` en `formatVolume`, détail « par séance », tendance vs `prevVolume / prevSessions` — `null` si l'un des deux comptes vaut 0) ; **Séries** (`countSets` de la période vs période d'avant, tendance) ;
  - ligne `grid-cols-12` : `DeskCard` `col-span-7` « Séances par semaine » `aside` « objectif {goal} » → `GoalWeeksChart` ; `DeskCard` `col-span-5` « Équipement » → `EquipmentDonut` ;
  - `DeskCard` « Historique » `aside` « {n} séances » : `<table>` Date (`formatDayDate`), Séance, Muscles (3 pastilles max), Exercices, Séries, Volume, PR (`prsBySession` sur `allRows`, « – » si 0) ; toutes les séances de la période.
  - Pas de séance : KPIs à 0 et `EmptyState` à la place des graphiques et du tableau (mêmes messages que `SessionsOverview`).

- [ ] **Step 1:** Écrire `SessionsDesk` ; brancher la page.
- [ ] **Step 2:** `npx tsc --noEmit -p . && npm run lint && npm test` → PASS.
- [ ] **Step 3: Commit** `feat: desktop stats sessions (key figures, goal weeks, equipment, history with PRs)`

### Task 6: Vérification et merge

- [ ] **Step 1:** Captures 390 px des 6 routes stats (dont `/stats/exercices/<un id pratiqué>` et `/stats/muscles/pectoraux`) et de `/`, sur `dev` puis sur la branche, comptes `test` et `vide` : `cmp` identiques.
- [ ] **Step 2:** Captures 1440 et 1024 px, clair et sombre, des 6 routes (compte `test`), plus `vide` à 1440 ; comparer à `stats.html` ; rien ne déborde à 1024 ; `/stats/exercices/<id inconnu>` propre.
- [ ] **Step 3:** Playwright à 1440 : sur Exercices, trier par Séances, filtrer un muscle, choisir 7j, cliquer une 2e ligne → URL `/stats/exercices/<id>?periode=7j`, tri/filtre/période conservés, `scrollY` inchangé ; Retour → exercice d'avant.
- [ ] **Step 4:** `npm test && npm run lint && npm run build` → PASS (2 avertissements Turbopack préexistants).
- [ ] **Step 5:** Agent `next16-checker` sur `git diff dev..HEAD` ; corriger ce qu'il remonte.
- [ ] **Step 6:** `git switch dev && git merge --no-ff feat/desktop-stats` (sans push).
