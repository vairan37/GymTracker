# Vue desktop (responsive) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rendre GymTracker confortable sur PC (≥ 1024 px) : sidebar, accueil et stats en grille, formulaires élargis, sans changer le mobile.

**Architecture:** Uniquement des classes Tailwind `lg:` sur les pages existantes + un `SideNav` qui partage son modèle avec `BottomNav`. Sur l'accueil desktop, le `StatsDashboard` existant est monté dans un wrapper client qui ne rend ses enfants qu'à ≥ 1024 px (pas de chargement des stats sur mobile).

**Tech Stack:** Next.js 16.3 App Router, React 19, Tailwind 4, Vitest, lucide-react.

**Spec:** `docs/superpowers/specs/2026-12-03-desktop-layout-design.md`

## Global Constraints

- Breakpoint unique : `lg` (1024 px). Sous `lg`, rendu mobile identique à avant (aucune classe sans préfixe `lg:` ne change).
- Sidebar : `w-56` (14rem), fixe à gauche ; `<main>` reçoit `lg:pl-56`.
- Largeurs : accueil et `/stats/*` → `lg:max-w-6xl` ; Séances, éditeur/création, Exercices (+ fiche, création), Profil, Réglages (`SettingsForm`), Simulation, Suggestion → `lg:max-w-2xl` ; login, signup, privacy, offline, changelog, séance active → inchangés.
- Barres fixes du bas : `lg:bottom-4 lg:left-56`, largeur alignée sur leur page.
- Pas de route `/desktop`, pas de détection user-agent.
- UI en français ; commits conventionnels en anglais, sur `feat/desktop-layout`, jamais de push.
- Lire `node_modules/next/dist/docs/` avant toute API Next touchée (AGENTS.md).

## Review Focus

1. Mobile (390 px) strictement inchangé sur chaque page touchée — vérifié par captures avant/après (Task 5).
2. Fenêtre redimensionnée autour de 1024 px : sidebar ↔ bottom nav basculent sans contenu masqué sous une barre fixe (Task 5, captures à 1023 et 1024 px).
3. Routes où la nav est cachée (`/login`, `/signup`, `/settings`, `/privacy`) : ni sidebar ni `lg:pl-56` décalant le contenu (test `isNavHidden` Task 1 + capture Task 5).
4. Accueil desktop sans aucune donnée (nouveau compte) : le dashboard affiche son `EmptyState`, pas une grille vide (Task 4, capture compte vide).
5. Accueil desktop hors ligne sans snapshot : `StatsGate` affiche son état « Connecte-toi une fois… » au lieu de planter (Task 4, `StatsGate` réutilisé).

---

### Task 1: Modèle de nav partagé + SideNav

**Files:**
- Create: `src/lib/nav.ts`, `src/lib/nav.test.ts`, `src/lib/useIsDesktop.ts`, `src/components/ui/SideNav.tsx`, `src/components/ui/navIcons.tsx`, `src/components/ui/MainShell.tsx`
- Modify: `src/components/ui/BottomNav.tsx`, `src/app/layout.tsx` (`<main>` + montage `SideNav`)

**Interfaces:**
- Produces:
  - `type NavItem = { href: string; label: string; icon: "home" | "workouts" | "exercises" | "stats" | "account"; exact?: boolean }`
  - `NAV_ITEMS: NavItem[]` (mêmes 5 entrées et libellés que `BottomNav` aujourd'hui)
  - `isNavActive(item: NavItem, pathname: string): boolean`
  - `isNavHidden(pathname: string): boolean` (liste actuelle `hiddenOn`)
  - `NAV_ICONS` : map `NavItem["icon"]` → composant lucide, dans `src/components/ui/navIcons.tsx` (partagé par les deux navs)
  - `SideNav()` composant client
  - `useIsDesktop(): boolean` — `useSyncExternalStore` sur `matchMedia("(min-width: 1024px)")`, `false` côté serveur (consommé par Tasks 3 et 4)

- [ ] **Step 1: Write the failing tests** in `src/lib/nav.test.ts`
  - `isNavActive({href:"/",exact:true,…}, "/workouts")` → `false` ; `"/"` → `true`
  - `isNavActive(stats, "/stats/exercices/abc")` → `true`
  - `isNavHidden("/login")`, `"/settings"` → `true` ; `"/settings/changelog"`, `"/"` → `false`
  - `NAV_ITEMS.map(i => i.label)` → `["Accueil","Séances","Exercices","Stats","Profil"]`
- [ ] **Step 2:** `npx vitest run src/lib/nav.test.ts` → FAIL (module introuvable)
- [ ] **Step 3:** Implémenter `src/lib/nav.ts` (pas de JSX, pas de `"use client"`), `navIcons.tsx`, refactorer `BottomNav` dessus et lui ajouter `lg:hidden` sur le `<nav>`.
- [ ] **Step 4:** `SideNav` : `<nav aria-label="Navigation principale" className="fixed inset-y-0 left-0 z-40 hidden w-56 flex-col border-r border-border bg-background px-3 py-6 lg:flex">`, titre « GymTracker » en `font-heading font-bold` en haut, liens verticaux icône + libellé (`text-accent` si actif, sinon `text-muted`), retourne `null` si `isNavHidden`.
- [ ] **Step 5:** `layout.tsx` : monter `<SideNav />` à côté de `<BottomNav />`. `<main>` : ajouter `lg:pb-8`. Le `lg:pl-56` dépend de la route (cachée sur login, etc.) : le mettre dans un petit composant client `MainShell` (`src/components/ui/MainShell.tsx`) qui rend le `<main>` avec `clsx(..., !isNavHidden(pathname) && "lg:pl-56")`.
- [ ] **Step 6:** `npm test && npm run lint` → PASS
- [ ] **Step 7: Commit** `feat: add desktop side navigation`

### Task 2: Largeurs des formulaires/listes + barres fixes

**Files:**
- Modify: `src/components/workouts/WorkoutsView.tsx:114`, `src/app/workouts/new/page.tsx:49`, `src/components/workouts/WorkoutEditor.tsx:178,265`, `src/components/workouts/MuscleSuggestForm.tsx:97,146,222`, `src/components/workouts/WeekSimulation.tsx:186`, `src/app/exercises/page.tsx:66`, `src/app/exercises/[id]/page.tsx:26`, `src/components/exercises/CustomExerciseForm.tsx:169`, `src/app/account/page.tsx:104`, `src/components/account/SettingsForm.tsx:43`, `src/components/session/SetLogger.tsx:265`, `src/components/session/RestIsland.tsx:172-177`

- [ ] **Step 1:** Ajouter `lg:max-w-2xl` aux conteneurs `mx-auto max-w-lg` listés (pas à `SetLogger`/`ActiveSession`, qui restent `max-w-lg`).
- [ ] **Step 2:** Barres fixes (`WorkoutEditor:265`, `MuscleSuggestForm:222`) : `lg:bottom-4 lg:left-56 lg:max-w-2xl`. `SetLogger:265` : `lg:bottom-4 lg:left-56` (garde `max-w-lg`).
- [ ] **Step 3:** `RestIsland` : le conteneur centré `inset-x-0` reçoit `lg:left-56` pour rester centré sur la zone de contenu.
- [ ] **Step 4:** `npm run lint` → PASS ; contrôle rapide à 1440 px de l'éditeur de séance (barre « Enregistrer » alignée sous la colonne, pas sous la sidebar).
- [ ] **Step 5: Commit** `feat: widen forms and fixed bars on desktop`

### Task 3: Stats en grille

**Files:**
- Modify: `src/app/stats/layout.tsx:18`, `src/components/stats/dashboard/StatsDashboard.tsx`, sous-pages sous `src/components/stats/{sessions,exercises,muscles}/` au besoin

**Interfaces:**
- Produces: `StatsDashboard` inchangé en signature, réutilisé tel quel par Task 4.

- [ ] **Step 1:** `stats/layout.tsx` : `lg:max-w-6xl`. Tabs + période : `lg:flex lg:items-center lg:justify-between lg:space-y-0`.
- [ ] **Step 2:** `StatsDashboard` à `lg` : KPIs restent `grid-cols-3` ; regrouper Objectif / Muscles / Volume dans un conteneur `lg:grid lg:grid-cols-3 lg:gap-3` (sur mobile : Objectif pleine largeur puis la grille 2 colonnes actuelle — ordre et rendu mobiles identiques) ; hauteur des mini graphiques `112` mobile → `160` à `lg` (`height={isDesktop ? 160 : 112}` avec `useIsDesktop()` de Task 1).
- [ ] **Step 3:** Sous-pages : passer en `lg:grid lg:grid-cols-2 lg:gap-3` les listes de cartes quand elles sont une suite de `StatCard` ; laisser les graphiques pleine largeur.
- [ ] **Step 4:** `npm run lint` → PASS ; captures 390/1440 des 4 onglets.
- [ ] **Step 5: Commit** `feat: lay out stats as a grid on desktop`

### Task 4: Accueil desktop = page de lecture

**Files:**
- Create: `src/components/home/DesktopStats.tsx`
- Modify: `src/app/page.tsx`

**Interfaces:**
- Produces: `DesktopStats({ userId }: { userId: string })` — client ; retourne `null` si `!useIsDesktop()`, sinon `<Suspense><StatsDataProvider userId={userId}><StatsGate><StatsDashboard/></StatsGate></StatsDataProvider></Suspense>` (Suspense requis : `usePeriod` lit `useSearchParams`).
- Consumes: `useIsDesktop` (Task 1), `StatsDataProvider`, `StatsGate`, `StatsDashboard` (existants).

- [ ] **Step 1:** Conteneur : `max-w-lg lg:max-w-6xl lg:grid lg:grid-cols-3 lg:gap-6`. Colonne 1 (`lg:col-span-1`) : salutation, badge série, « Cette semaine », « Prochaine séance ». Colonnes 2–3 (`lg:col-span-2 lg:pt-4`) : `<DesktopStats userId={userId} />`.
- [ ] **Step 2:** « Aperçu » et « Dernier record » de l'accueil : `lg:hidden` (doublons des KPIs du dashboard).
- [ ] **Step 3:** `npm run lint && npm run build` → PASS (pas d'erreur de prerender sur `useSearchParams`).
- [ ] **Step 4:** Captures : compte démo à 1440 px (grille remplie), compte sans séance à 1440 px (EmptyState du dashboard), 390 px (identique à avant, pas de requête stats dans l'onglet réseau).
- [ ] **Step 5: Commit** `feat: show stats dashboard on desktop home`

### Task 5: Vérification globale

- [ ] **Step 1:** Base locale (`.env.development.local`, `npm run db:dev`, recette Playwright de la note mémoire *gymtracker-dev-db*) ; captures **avant** (sur `dev`) et **après** à 390 px de : `/`, `/workouts`, `/workouts/new`, éditeur, `/exercises`, `/account`, `/stats` (4 onglets), séance active. Diff visuel : aucune différence attendue.
- [ ] **Step 2:** Captures à 1023, 1024 et 1440 px des mêmes pages + `/login` et `/settings` (pas de sidebar ni de décalage).
- [ ] **Step 3:** `npm test && npm run lint && npm run build` → tout PASS.
- [ ] **Step 4:** Agent `next16-checker` sur la branche avant merge.
- [ ] **Step 5:** `git switch dev && git merge --no-ff feat/desktop-layout` (sans push).
