# Vue desktop — étape 2 : accueil — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remplacer l'accueil desktop provisoire par le tableau de bord validé (barre du haut, 4 chiffres clés, heatmap muscles × 8 semaines, courbe du volume vs période d'avant, tuiles de séances types, tableau des dernières séances), sans changer le mobile.

**Architecture:** La page serveur `src/app/page.tsx` rend deux blocs : le mobile actuel (enveloppé dans `lg:hidden`, avec Aperçu et Dernier record remis) et un bloc `hidden lg:flex` pour le desktop. Le bloc desktop rend côté serveur la barre du haut et les tuiles de séances types. Il passe les tuiles à un composant client `HomeDashboard`, qui ne se monte que sur desktop (`useIsDesktop`) et calcule le reste depuis le snapshot stats (`StatsDataProvider`). Les calculs sont des fonctions pures testées dans `src/lib/stats/home.ts` et `src/lib/templates.ts`.

**Tech Stack:** Next.js 16.3 (App Router), React 19, Tailwind 4, Prisma, Recharts (via `StatsLineChart`), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-03-desktop-layout-design.md` (sections « Accueil » et « Données nouvelles ») · maquette `docs/superpowers/specs/2026-12-03-desktop-mockups/accueil.html`

## Global Constraints

- Sous `lg` (1024 px) : rendu identique au pixel près à `dev` (comparaison `cmp` des captures 390 px).
- Briques de l'étape 1 à réutiliser : `DesktopTopBar`, `DeskCard`, `KpiCard`, `trendPercent` (`src/components/desktop/*`, `src/lib/trend.ts`) ; fond `bg-panel` pour les cartes, rayon 18 px, espacement 16 px (`gap-4`).
- Heatmap : lignes = zones Pecs, Dos, Épaules, Bras, Abdos, Jambes (`RADAR_ZONES`, sans Cardio) ; 8 semaines (lundi→dimanche, heure de Paris), la plus récente à droite ; niveaux 0 / < 10 / 10–20 / > 20 = `volumeStatus` (`WEEKLY_SETS_MIN/MAX`) ; muscles secondaires non comptés (comme `setsByZone`).
- Chiffres clés : Séances (période, tendance), Volume (période, tendance), Série (`computeStreakWeeks`, sans tendance), Dernier PR tous temps (`latestPrInRange` sur `periodRange("tout")`, sans tendance). Pas de badge pour « Tout ».
- Prochaine séance = premier template dans l'ordre de la page Séances (`sortOrder`, puis `createdAt`), comme aujourd'hui.
- « Dernière fois faite » d'un template = date (`date ?? createdAt`) de la séance la plus récente dont `sourceId` = l'id du template.
- Textes : « Salut, {nom} », « {x} / {objectif} cette semaine », « + Nouvelle séance », « Séances types », « Gérer → », « Démarrer », « Modifier », « Dernières séances », « Voir tout → », « Séries par muscle », « 8 dernières semaines », « Volume par semaine », « période d'avant », « jamais », « aujourd'hui », « hier », « il y a {n} j ».
- Commits conventionnels en anglais sur `feat/desktop-home` ; merge `--no-ff` dans `dev`, jamais de push.

## Review Focus

1. Compte neuf (aucune séance, aucun template) sur desktop : ni plantage ni graphiques vides cassés ; les chiffres affichent 0 ou « — », les tuiles proposent d'en créer une. Tests `periodTotals` vide et `weeklySetsByZone` vide (Task 1) ; capture `vide@local.dev` (Task 5).
2. Période « Tout » : pas de badge de tendance, pas de courbe « période d'avant ». Tests `periodTotals` et `volumeVsPrevious` avec `previous = null` (Task 1).
3. Séance faite tard le dimanche soir à Paris (UTC lundi) : elle compte dans la bonne semaine de la heatmap. Test de bord de semaine (Task 1).
4. Template jamais lancé, ou lancé via une séance supprimée : « jamais », pas d'erreur. Test `lastDoneByTemplate` (Task 2).
5. Téléphone : la page ne charge pas le snapshot stats et n'affiche pas le bloc desktop. `HomeDashboard` retourne `null` sans `useIsDesktop` ; comparaison mobile (Task 5).

---

### Task 1: Calculs de l'accueil (fonctions pures)

**Files:**
- Create: `src/lib/stats/home.ts`, `src/lib/stats/home.test.ts`
- Modify: `src/lib/stats/index.ts` (`export * from "./home";`)

**Interfaces:**
- Consumes: `StatRow`, `DateRange`, `Bucket`, `BucketUnit`, `filterRows`, `totalVolume`, `setsByZone`, `RADAR_ZONES`, `volumeByBucket`, `timeBuckets`, `inRange`, `volumeStatus`, `civilDate`, `startOfWeekCivil`, `addDays`, `startOfDayInstant`, `civilKey` (existants).
- Produces:
  - `type HeatLevel = "none" | "low" | "ok" | "high"` ; `heatLevel(sets: number): HeatLevel` — `0 → "none"`, sinon `volumeStatus(sets)`.
  - `type ZoneWeeks = { weeks: { key: string; start: Date }[]; zones: { key: MuscleZone; label: string; sets: number[] }[] }` ; `weeklySetsByZone(allRows: readonly StatRow[], today: Date, weeks = 8): ZoneWeeks` — semaines civiles de Paris, la plus ancienne en premier, la semaine de `today` en dernier ; `key` = `civilKey` du lundi ; une ligne par `RADAR_ZONES`.
  - `type VolumePoint = { key: string; label: string; current: number; previous: number | null }` ; `volumeVsPrevious(allRows: readonly StatRow[], buckets: readonly Bucket[], unit: BucketUnit, previous: DateRange | null, firstDay: Date | null, bodyWeightKg: number | null): VolumePoint[]` — `current` = `volumeByBucket` des lignes de la période ; seaux de la période d'avant = `timeBuckets(previous, unit, firstDay)` alignés **par la fin** (le dernier sur le dernier) ; `previous` = `null` pour tous les points si `previous` est `null`, ou pour un point sans seau correspondant.
  - `type PeriodTotals = { sessions: number; prevSessions: number | null; volume: number; prevVolume: number | null }` ; `periodTotals(allRows: readonly StatRow[], sessionDays: readonly Date[], range: DateRange, previous: DateRange | null, bodyWeightKg: number | null): PeriodTotals` — séances comptées sur `sessionDays` (toutes les séances du snapshot, même sans série), volume sur les lignes.

- [ ] **Step 1: Write the failing tests** in `src/lib/stats/home.test.ts`, en réutilisant la fixture de `aggregate.test.ts` (copier `day`, `today`, `ds`, `rows`, `bw` ; même jeu : w1 lun. 5 oct., w2 mer. 7 oct., w3 lun. 12 oct., w4 lun. 19 oct.)
  ```ts
  describe("heatLevel", () => {
    it("maps the simulation thresholds", () => {
      expect([0, 1, 9, 10, 20, 21].map(heatLevel)).toEqual(["none", "low", "low", "ok", "ok", "high"]);
    });
  });

  describe("weeklySetsByZone", () => {
    it("counts main-muscle sets per Paris week, oldest first", () => {
      const { weeks, zones } = weeklySetsByZone(rows, today, 3);
      expect(weeks.map((w) => w.key)).toEqual(["2026-10-05", "2026-10-12", "2026-10-19"]);
      expect(zones.map((z) => z.label)).toEqual(["Pecs", "Dos", "Épaules", "Bras", "Abdos", "Jambes"]);
      const of = (k: string) => zones.find((z) => z.key === k)!.sets;
      expect(of("pecs")).toEqual([4, 1, 0]); // w1 2 + w2 2 (drop set counted once) ; w3 1
      expect(of("dos")).toEqual([1, 0, 0]);
      expect(of("bras")).toEqual([1, 1, 1]);
    });
    it("puts a late Sunday session (Paris) in its own week", () => {
      const sunday = dataset(
        { s: { day: "2026-10-18T23:30:00+02:00", exercises: ["bench"] } },
        [set({ we: "s:bench", n: 1, w: 60, r: 8 })]
      );
      const { zones } = weeklySetsByZone(toStatRows(sunday), today, 2);
      expect(zones.find((z) => z.key === "pecs")!.sets).toEqual([1, 0]);
    });
    it("is all zeros without sessions", () => {
      const { weeks, zones } = weeklySetsByZone([], today);
      expect(weeks).toHaveLength(8);
      expect(zones.every((z) => z.sets.every((n) => n === 0))).toBe(true);
    });
  });

  describe("periodTotals", () => {
    const sessionDays = Object.values(ds.sessions).map((s) => new Date(s.day));
    it("compares the period with the one before", () => {
      expect(periodTotals(rows, sessionDays, periodRange("7j", today), previousRange("7j", today), bw)).toEqual({
        sessions: 1, prevSessions: 2, volume: 240, prevVolume: 2415.5,
      });
    });
    it("has no previous figures for « tout »", () => {
      const t = periodTotals(rows, sessionDays, periodRange("tout", today), null, bw);
      expect(t.sessions).toBe(4);
      expect(t.prevSessions).toBeNull();
      expect(t.prevVolume).toBeNull();
    });
    it("is zero for a new account", () => {
      expect(periodTotals([], [], periodRange("30j", today), previousRange("30j", today), bw)).toEqual({
        sessions: 0, prevSessions: 0, volume: 0, prevVolume: 0,
      });
    });
  });

  describe("volumeVsPrevious", () => {
    const range = periodRange("7j", today);
    const unit = bucketUnitFor(range, firstDayOf(rows));
    const buckets = timeBuckets(range, unit, firstDayOf(rows));
    it("aligns the previous period on the current one, from the end", () => {
      const points = volumeVsPrevious(rows, buckets, unit, previousRange("7j", today), firstDayOf(rows), bw);
      expect(points).toHaveLength(buckets.length);
      expect(points.at(-1)).toMatchObject({ current: 240, previous: 628 }); // 19 oct. vs 12 oct.
      expect(points.reduce((s, p) => s + (p.previous ?? 0), 0)).toBe(2415.5);
    });
    it("has no previous line for « tout »", () => {
      const points = volumeVsPrevious(rows, buckets, unit, null, firstDayOf(rows), bw);
      expect(points.every((p) => p.previous === null)).toBe(true);
    });
  });
  ```
  (Valeurs : w4 curl 30×8 = 240 ; w2 = 72,5×3 + 60×8 + 45×10 + traction 80×8 = 1 787,5 ; w3 = 70×6 + curl G14×8 + D12×8 = 628 ; total d'avant 2 415,5. Si `sets`/`volume` de la fixture diffèrent, c'est `aggregate.test.ts` qui fait foi : aligner l'attendu sur ses propres assertions, pas sur l'implémentation.)
- [ ] **Step 2:** `npx vitest run src/lib/stats/home.test.ts` → FAIL (module introuvable).
- [ ] **Step 3:** Implémenter `home.ts` ; `weeklySetsByZone` filtre les lignes de chaque semaine par `[startOfDayInstant(lundi), startOfDayInstant(lundi+7) - 1 ms]` et réutilise `setsByZone`.
- [ ] **Step 4:** `npx vitest run src/lib/stats/home.test.ts` → PASS.
- [ ] **Step 5: Commit** `feat: home dashboard figures (zone heatmap, volume vs previous, period totals)`

### Task 2: Séances types — muscles, dernière fois faite, « il y a n j »

**Files:**
- Create: `src/lib/templates.ts`, `src/lib/templates.test.ts`
- Modify: `src/lib/dates.ts`, `src/lib/dates.test.ts`

**Interfaces:**
- Consumes: `muscleGroupOf`, `muscleLabel` (`src/lib/stats`), `civilDate`, `civilKey` (`src/lib/dates`).
- Produces:
  - `lastDoneByTemplate(sessions: readonly { sourceId: string | null; date: Date | null; createdAt: Date }[]): Map<string, Date>` — par `sourceId`, la plus récente `date ?? createdAt` ; séances sans `sourceId` ignorées.
  - `templateMuscles(exercises: readonly { target: string; bodyPart: string }[], max = 3): string[]` — libellés de groupes (`muscleLabel(muscleGroupOf(e))`), distincts, du plus fréquent au moins fréquent (égalité : ordre d'apparition), `max` premiers.
  - `formatDaysAgo(day: Date | undefined, now: Date): string` — en jours civils de Paris : `undefined → "jamais"`, 0 → `"aujourd'hui"`, 1 → `"hier"`, n → `"il y a n j"`.

- [ ] **Step 1: Write the failing tests**
  ```ts
  // src/lib/templates.test.ts
  it("keeps the latest session per template and ignores the rest", () => {
    const m = lastDoneByTemplate([
      { sourceId: "a", date: new Date("2026-11-20T18:00:00Z"), createdAt: new Date("2026-11-20T18:00:00Z") },
      { sourceId: "a", date: null, createdAt: new Date("2026-11-27T18:00:00Z") },
      { sourceId: null, date: new Date("2026-12-01T18:00:00Z"), createdAt: new Date("2026-12-01T18:00:00Z") },
    ]);
    expect(m.get("a")).toEqual(new Date("2026-11-27T18:00:00Z"));
    expect(m.has("b")).toBe(false);
    expect(m.size).toBe(1);
  });
  it("lists a template's muscles, most exercises first", () => {
    expect(templateMuscles([
      { target: "triceps", bodyPart: "upper arms" },
      { target: "pectorals", bodyPart: "chest" },
      { target: "pectorals", bodyPart: "chest" },
      { target: "delts", bodyPart: "shoulders" },
      { target: "abs", bodyPart: "waist" },
    ])).toEqual(["Pectoraux", "Triceps", "Épaules"]);
    expect(templateMuscles([])).toEqual([]);
  });

  // src/lib/dates.test.ts
  describe("formatDaysAgo", () => {
    const now = new Date("2026-12-03T10:00:00+01:00");
    it("counts Paris calendar days", () => {
      expect(formatDaysAgo(undefined, now)).toBe("jamais");
      expect(formatDaysAgo(new Date("2026-12-03T07:00:00+01:00"), now)).toBe("aujourd'hui");
      expect(formatDaysAgo(new Date("2026-12-02T23:30:00+01:00"), now)).toBe("hier");
      expect(formatDaysAgo(new Date("2026-11-30T18:00:00+01:00"), now)).toBe("il y a 3 j");
    });
  });
  ```
- [ ] **Step 2:** `npx vitest run src/lib/templates.test.ts src/lib/dates.test.ts` → FAIL.
- [ ] **Step 3:** Implémenter. `formatDaysAgo` : différence des `civilDate` convertis en jours (`Date.UTC(y, m-1, d)` / 86 400 000).
- [ ] **Step 4:** `npx vitest run src/lib/templates.test.ts src/lib/dates.test.ts` → PASS.
- [ ] **Step 5: Commit** `feat: template muscles, last done date and days-ago label`

### Task 3: Composants de l'accueil desktop

**Files:**
- Create (dans `src/components/home/desktop/`) : `WeekDots.tsx`, `TemplateTiles.tsx`, `HomeKpis.tsx`, `MuscleHeatmap.tsx`, `VolumeChart.tsx`, `RecentSessions.tsx`, `HomeDashboard.tsx`
- Modify: `src/components/stats/charts/series.tsx` (`Series.dashed?: boolean`), `src/components/stats/charts/StatsLineChart.tsx` (`strokeDasharray="5 4"` sur une série `dashed`)

**Interfaces:**
- Consumes: Task 1 (`weeklySetsByZone`, `heatLevel`, `volumeVsPrevious`, `periodTotals`), Task 2 (`templateMuscles` côté page, `formatDaysAgo`), étape 1 (`DeskCard`, `KpiCard`, `trendPercent`), `useStatsData`, `useStatsView`, `StatsDataProvider`, `StatsGate`, `StatsSkeleton`, `useIsDesktop`, `sessionSummaries`, `latestPrInRange`, `computeStreakWeeks`, `muscleLabel`, `formatVolume`, `formatDayDate`, `formatShortDate`, `SIDE_LABELS`, `StartWorkoutButton`, `NEUTRAL_SERIES_COLOR`.
- Produces:
  - `<WeekDots days={WeekStripDay[]} done={number} goal={number} />` (serveur) — 7 ronds `h-[22px] w-[22px]` avec l'initiale du jour ; jour avec séance : bordure accent ; aujourd'hui : plein accent ; puis « {done} / {goal} cette semaine ».
  - `type TemplateTile = { id: string; name: string; muscles: string[]; exercises: number; lastDone: string }` ; `<TemplateTiles tiles={TemplateTile[]} />` (serveur) — `DeskCard` titre « Séances types », `aside` = lien « Gérer → » `/workouts` ; grille `grid-cols-2 gap-3` ; tuile = nom, `muscles.join(" · ")` (ou « — »), « {n} exos · {lastDone} » ; la première entourée (`ring-2 ring-accent`) avec `StartWorkoutButton` « Démarrer », les autres un lien « Modifier » vers `/workouts/{id}` ; sans template : « Aucune séance type » + lien « Créer une séance » `/workouts/new`.
  - `<HomeKpis />` — grille `grid-cols-4 gap-4` de 4 `KpiCard` : Séances (`String(sessions)`, détail « sur {période} · {prev} la période d'avant » ou « au total » pour Tout, tendance `trendPercent(sessions, prevSessions)`), Volume (`formatVolume(volume, units)`, tendance), Série (`computeStreakWeeks(sessionDays, weeklyGoal, today)` semaines, détail « objectif atteint {n} semaines d'affilée »), Dernier PR tous temps (`{weight} {units}` précédé du côté si unilatéral, détail « {nom} · {formatShortDate(day)} », `—` s'il n'y en a pas). Libellé de période : « 7 jours », « 30 jours », « 3 mois ».
  - `<MuscleHeatmap />` — `DeskCard` titre « Séries par muscle », `aside` « 8 dernières semaines » ; grille `64px repeat(8, 1fr)`, en-tête des semaines `d/m` du lundi ; cellule `h-6 rounded-md` : `none` → `bg-surface`, `low` → `bg-accent/35`, `ok` → `bg-accent/70`, `high` → `bg-accent` ; `title` « {zone} · sem. du {d/m} : {n} séries » ; légende 0 / < 10 / 10–20 / > 20.
  - `<VolumeChart />` — `DeskCard` titre « Volume par semaine » (ou « par jour » / « par mois » selon `bucketUnit`, via `BUCKET_UNIT_LABELS`), `aside` = libellé de période ; `StatsLineChart` séries `current` (accent) et `previous` (« période d'avant », `NEUTRAL_SERIES_COLOR`, `dashed`) — `previous` omise si tous ses points sont `null` ; infobulle : libellé du seau, volume, `formatTrend(trendPercent(current, previous))` si non nul ; hauteur 220.
  - `<RecentSessions />` — `DeskCard` titre « Dernières séances », `aside` lien « Voir tout → » `/stats/seances` ; `<table>` colonnes Date (`formatDayDate`), Séance, Muscles (2 premiers en pastilles `rounded-pill bg-surface px-2 text-[11px]`), Séries, Volume (`formatVolume`) ; 5 lignes de `sessionSummaries(allRows, bw)` ; aucune séance : « Pas encore de séance ».
  - `<HomeDashboard userId={string} templates={React.ReactNode} />` (client) — `null` si `!useIsDesktop()` ; sinon `Suspense(fallback StatsSkeleton) > StatsDataProvider > div.flex.flex-col.gap-4` : `StatsGate > HomeKpis` ; ligne `grid grid-cols-12 gap-4` [`StatsGate > MuscleHeatmap` `col-span-5`, `StatsGate > VolumeChart` `col-span-7`] ; ligne `grid grid-cols-12 gap-4` [`templates` `col-span-5` (toujours rendu, hors gate), `StatsGate > RecentSessions` `col-span-7`].

- [ ] **Step 1:** `Series.dashed` + `strokeDasharray` dans `StatsLineChart` ; `npm test` → PASS (aucun test de graphique ne change).
- [ ] **Step 2:** Écrire les composants ci-dessus.
- [ ] **Step 3:** `npx tsc --noEmit -p . && npm run lint` → 0 erreur.
- [ ] **Step 4: Commit** `feat: desktop home dashboard components`

### Task 4: Brancher la page d'accueil

**Files:**
- Modify: `src/app/page.tsx`
- Delete: `src/components/home/DesktopStats.tsx`

**Interfaces:**
- Consumes: Task 2 (`lastDoneByTemplate`, `templateMuscles`, `formatDaysAgo`), Task 3 (`WeekDots`, `TemplateTiles`, `HomeDashboard`), étape 1 (`DesktopTopBar`), `PeriodSelector`, `currentWeekProgress`.

- [ ] **Step 1:** Requêtes : templates avec `exercises: { select: { exercise: { select: { target: true, bodyPart: true } } } }` (en plus du `_count`) ; séances avec `sourceId` en plus des champs actuels.
- [ ] **Step 2:** Rendu : racine sans classes `lg:` ; premier enfant = tout le contenu mobile actuel dans `<div className="lg:hidden">`, en retirant le `lg:hidden` interne d'Aperçu/Dernier record (le DOM mobile redevient celui de `dev`) ; second enfant `<div className="hidden flex-col gap-4 lg:flex">` : `DesktopTopBar` (titre « Salut, {name} », `subtitle` = `WeekDots` avec `currentWeekProgress(sessionDays mappés en { day }, weeklyGoal, today).sessions`, `actions` = `<Suspense><PeriodSelector /></Suspense>` + lien « + Nouvelle séance » `/workouts/new` en `rounded-pill bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground`) puis `HomeDashboard` avec `templates={<TemplateTiles tiles={…} />}` (tuiles : `templateMuscles`, `_count.exercises`, `formatDaysAgo(lastDone.get(id), today)`).
- [ ] **Step 3:** Supprimer `DesktopStats.tsx` et son import ; `npx tsc --noEmit -p . && npm run lint && npm test` → PASS.
- [ ] **Step 4: Commit** `feat: desktop home dashboard`

### Task 5: Vérification et merge

- [ ] **Step 1:** Captures 390 px de `/` (comptes `test@local.dev` et `vide@local.dev`) sur `dev` puis sur la branche : `cmp` identiques.
- [ ] **Step 2:** Captures 1440 et 1024 px, clair et sombre, des deux comptes, en 30j et en Tout ; comparer à `accueil.html` : 4 chiffres sur une ligne, heatmap 5/12 à gauche de la courbe 7/12, tuiles à gauche du tableau, rien qui déborde à 1024 px ; compte vide propre ; pas de badge ni de pointillés en Tout. Changer de période dans la barre met à jour chiffres et courbe sans rechargement.
- [ ] **Step 3:** `npm test && npm run lint && npm run build` → PASS (les 2 avertissements Turbopack préexistent).
- [ ] **Step 4:** Agent `next16-checker` sur `git diff dev..HEAD` ; corriger ce qu'il remonte.
- [ ] **Step 5:** `git switch dev && git merge --no-ff feat/desktop-home` (sans push).
