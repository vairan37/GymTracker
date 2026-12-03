# Vue desktop — étape 1 : cadre commun — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Poser le cadre desktop validé (fond de page, barre latérale en panneau avec Profil/Réglages en bas, briques barre du haut / carte / chiffre clé / badge de tendance) sans changer le mobile.

**Architecture:** On part de la branche `feat/desktop-layout` (SideNav, MainShell, `nav.ts`, `useIsDesktop` déjà là). On ajoute deux teintes de thème (`page`, `panel`), on sépare la nav desktop de la nav mobile, on restyle la SideNav en panneau flottant, et on crée des composants `src/components/desktop/*` que les étapes 2 à 7 utiliseront. Aucune page n'est encore refaite.

**Tech Stack:** Next.js 16.3 (App Router), React 19, Tailwind 4, next-auth v5 (`useSession`), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-03-desktop-layout-design.md` (section « Cadre commun ») · maquette `docs/superpowers/specs/2026-12-03-desktop-mockups/cadre-commun.html`

## Global Constraints

- Breakpoint unique `lg` (1024 px) ; sous `lg`, rendu identique au pixel près (aucune classe non préfixée `lg:` modifiée sur le rendu mobile).
- Fond de page clair `#f1ebe9` / sombre `#0c090a` ; panneaux clair `#fdfaf9` / sombre `#1a1517` ; rayon panneaux/cartes 18 px ; espacements 16 px.
- Barre latérale `w-56` ; entrées hautes Accueil, Séances, Exercices, Stats ; entrées basses Profil, Réglages. Actif : fond `surface`, texte accent.
- La BottomNav mobile garde ses 5 entrées actuelles (Accueil, Séances, Exercices, Stats, Profil), inchangée.
- Routes sans barre latérale : `/login`, `/signup`, `/privacy`. `/settings` a la barre latérale sur desktop, reste sans nav sur mobile.
- Badge de tendance : `↗ +12 %` (vert), `↘ −3 %` (rose, signe moins U+2212), `→ 0 %` ; absent si pas de période précédente.
- UI en français ; commits conventionnels en anglais sur `feat/desktop-layout` ; merge `--no-ff` dans `dev`, jamais de push.
- Lire `node_modules/next/dist/docs/` avant toute API Next touchée (AGENTS.md).

## Review Focus

1. Mobile 390 px inchangé sur toutes les pages (comparaison `cmp` avant/après) — Task 5.
2. Thème forcé « sombre » dans les réglages alors que l'OS est clair (et inversement) : fond de page et panneaux suivent le réglage, pas l'OS — test `buildThemeCss` Task 1.
3. `/settings` à 1440 px : barre latérale visible, contenu décalé ; à 390 px : toujours sans BottomNav — test `isSideNavHidden` / `isNavHidden` Task 2 + capture Task 5.
4. Tendance quand la période précédente vaut 0 (nouveau compte) : pas de « +∞ % » ni « NaN » — test `trendPercent` Task 4.
5. Avatar sans session chargée (premier rendu, hors ligne) : pas de plantage, rien ou un rond vide — Task 4.

---

### Task 1: Teintes `page` et `panel` dans le thème

**Files:**
- Modify: `src/lib/theme.ts` (`LIGHT_NEUTRALS`, `DARK_NEUTRALS`, `buildThemeCss`), `src/app/globals.css` (`:root`, bloc `prefers-color-scheme: dark`, `@theme inline`)
- Test: `src/lib/theme.test.ts`

**Interfaces:**
- Produces: variables CSS `--page`, `--panel` ; utilitaires Tailwind `bg-page`, `bg-panel` ; champs `LIGHT_NEUTRALS.page = "#f1ebe9"`, `LIGHT_NEUTRALS.panel = "#fdfaf9"`, `DARK_NEUTRALS.page = "#0c090a"`, `DARK_NEUTRALS.panel = "#1a1517"`.

- [ ] **Step 1: Write the failing test** in `src/lib/theme.test.ts`
  ```ts
  describe("page and panel tones", () => {
    it("are set for a forced dark theme", () => {
      const css = buildThemeCss("amber", "dark");
      expect(css).toContain("--page:#0c090a");
      expect(css).toContain("--panel:#1a1517");
    });
    it("are set for a forced light theme", () => {
      const css = buildThemeCss("amber", "light");
      expect(css).toContain("--page:#f1ebe9");
      expect(css).toContain("--panel:#fdfaf9");
    });
  });
  ```
- [ ] **Step 2:** `npx vitest run src/lib/theme.test.ts` → FAIL (`--page` absent).
- [ ] **Step 3:** Ajouter `page`/`panel` aux deux objets de neutres et `--page:…;--panel:…;` dans `lightVars` et `darkVars`. Dans `globals.css` : `--page`/`--panel` dans `:root` et dans le bloc sombre, `--color-page: var(--page); --color-panel: var(--panel);` dans `@theme inline`.
- [ ] **Step 4:** `npx vitest run src/lib/theme.test.ts` → PASS.
- [ ] **Step 5: Commit** `feat: add page and panel theme tones`

### Task 2: Nav desktop distincte (Profil et Réglages en bas, `/settings` avec barre)

**Files:**
- Modify: `src/lib/nav.ts`, `src/lib/nav.test.ts`, `src/components/ui/navIcons.tsx` (icône `settings` = lucide `Settings`), `src/components/ui/MainShell.tsx`

**Interfaces:**
- Consumes: `NavItem`, `NAV_ITEMS`, `isNavActive`, `isNavHidden` (existants).
- Produces:
  - `NavItem["icon"]` gagne `"settings"`.
  - `SIDE_NAV: { main: NavItem[]; bottom: NavItem[] }` — main = Accueil `/` (exact), Séances, Exercices, Stats ; bottom = Profil `/account`, Réglages `/settings`.
  - `isSideNavHidden(pathname: string): boolean` — vrai pour `/login`, `/signup`, `/privacy` uniquement.
  - `isNavHidden` inchangé (mobile).

- [ ] **Step 1: Write the failing tests** in `src/lib/nav.test.ts`
  ```ts
  describe("SIDE_NAV", () => {
    it("puts Profil and Réglages at the bottom", () => {
      expect(SIDE_NAV.main.map((i) => i.label)).toEqual(["Accueil", "Séances", "Exercices", "Stats"]);
      expect(SIDE_NAV.bottom.map((i) => i.label)).toEqual(["Profil", "Réglages"]);
    });
  });
  describe("isSideNavHidden", () => {
    it("shows the side nav on settings, unlike the mobile nav", () => {
      expect(isSideNavHidden("/settings")).toBe(false);
      expect(isNavHidden("/settings")).toBe(true);
    });
    it("hides it on auth and privacy pages", () => {
      for (const p of ["/login", "/signup", "/privacy"]) expect(isSideNavHidden(p)).toBe(true);
    });
  });
  ```
  Compléter aussi le test mobile existant : `isNavHidden("/signup")` et `isNavHidden("/privacy")` → `true`.
- [ ] **Step 2:** `npx vitest run src/lib/nav.test.ts` → FAIL (`SIDE_NAV` non exporté).
- [ ] **Step 3:** Implémenter dans `nav.ts` ; `MainShell` passe de `isNavHidden` à `isSideNavHidden` pour ses classes `lg:` uniquement (le `pb` mobile ne change pas).
- [ ] **Step 4:** `npx vitest run src/lib/nav.test.ts` → PASS.
- [ ] **Step 5: Commit** `feat: split desktop side nav from mobile nav`

### Task 3: Barre latérale en panneau et fond de page

**Files:**
- Modify: `src/components/ui/SideNav.tsx`, `src/components/ui/MainShell.tsx`

**Interfaces:**
- Consumes: `SIDE_NAV`, `isSideNavHidden` (Task 2), `bg-page`, `bg-panel` (Task 1), `NAV_ICONS`.

- [ ] **Step 1:** `SideNav` : retourne `null` si `isSideNavHidden(pathname)` ; `<nav>` `hidden lg:flex fixed top-4 bottom-4 left-4 z-40 w-56 flex-col rounded-[18px] bg-panel px-3.5 py-5` (plus de bordure) ; en-tête logo = carré `h-[30px] w-[30px] rounded-[9px] bg-accent` avec « G » blanc + « GymTracker » `font-heading font-extrabold` ; liste `SIDE_NAV.main` en haut (`mt-7`), `SIDE_NAV.bottom` poussée en bas (`mt-auto`) ; lien `rounded-xl px-3 py-2.5 text-sm font-medium`, actif `bg-surface text-accent`, sinon `text-muted hover:text-foreground` ; `aria-current="page"` sur l'actif.
- [ ] **Step 2:** `MainShell` : quand la barre est visible, `lg:min-h-dvh lg:bg-page lg:pl-[calc(14rem+2rem)] lg:pr-4 lg:pt-4 lg:pb-4` (remplace `lg:pl-56 lg:pb-8`) ; quand elle est cachée, aucune classe `lg:` de fond (les pages auth ont leur propre écran à l'étape 7).
- [ ] **Step 3:** Les barres fixes déjà décalées (`lg:left-56` dans `WorkoutEditor`, `MuscleSuggestForm`, `SetLogger`, `RestIsland`) passent à `lg:left-[calc(14rem+2rem)]` pour rester alignées sur la zone de contenu.
- [ ] **Step 4:** `npm run lint` → 0 erreur ; `npm test` → tout PASS.
- [ ] **Step 5: Commit** `feat: floating side panel and page background on desktop`

### Task 4: Briques desktop (barre du haut, carte, chiffre clé, tendance)

**Files:**
- Create: `src/lib/trend.ts`, `src/lib/trend.test.ts`, `src/components/desktop/DesktopTopBar.tsx`, `src/components/desktop/DeskCard.tsx`, `src/components/desktop/KpiCard.tsx`, `src/components/desktop/TrendBadge.tsx`, `src/components/desktop/UserAvatar.tsx`

**Interfaces:**
- Produces:
  - `trendPercent(current: number, previous: number | null): number | null` — `null` si `previous` est `null` ou `0` ; sinon `Math.round((current - previous) / previous * 100)`.
  - `formatTrend(pct: number): { text: string; direction: "up" | "down" | "flat" }` — `12 → "↗ +12 %"`, `-3 → "↘ −3 %"` (U+2212), `0 → "→ 0 %"` ; espace insécable fine U+202F avant `%`, comme `formatPercent` (Intl fr-FR).
  - `<TrendBadge pct={number | null} />` — rien si `null` ; pastille `rounded-lg bg-surface px-2 py-0.5 text-[11px] font-semibold`, vert (`text-emerald-600 dark:text-emerald-400`) / rose (`text-pink-600`) / `text-muted`.
  - `<DeskCard title?: string; aside?: React.ReactNode; className?: string; children>` — `rounded-[18px] bg-panel p-[18px]`, titre `text-sm font-semibold`, `aside` à droite en `text-xs text-muted`.
  - `<KpiCard label: string; value: string; detail?: string; trend?: number | null; href?: string>` — DeskCard ; libellé `text-[13px] text-muted` + TrendBadge à droite ; valeur `font-heading text-[28px] font-extrabold` ; détail `text-[11px] text-muted`. Lien si `href`.
  - `<DesktopTopBar title: string; subtitle?: React.ReactNode; actions?: React.ReactNode>` — `flex items-center gap-3` ; titre `font-heading text-[22px] font-bold` ; `actions` puis `<UserAvatar />` à droite.
  - `<UserAvatar />` — client ; `useSession()` ; initiales via `nameFromEmail(email).initials` ; lien `/account`, rond `h-[38px] w-[38px] bg-panel` ; sans session : rond vide, pas d'erreur.

- [ ] **Step 1: Write the failing tests** in `src/lib/trend.test.ts`
  ```ts
  it("is null without a previous period or from zero", () => {
    expect(trendPercent(5, null)).toBeNull();
    expect(trendPercent(5, 0)).toBeNull();
  });
  it("rounds the change", () => {
    expect(trendPercent(10, 8)).toBe(25);
    expect(trendPercent(70.5, 63)).toBe(12);
  });
  it("formats up, down and flat", () => {
    expect(formatTrend(12)).toEqual({ text: "↗ +12\u202f%", direction: "up" });
    expect(formatTrend(-3)).toEqual({ text: "↘ −3\u202f%", direction: "down" });
    expect(formatTrend(0)).toEqual({ text: "→ 0\u202f%", direction: "flat" });
  });
  ```
- [ ] **Step 2:** `npx vitest run src/lib/trend.test.ts` → FAIL (module introuvable).
- [ ] **Step 3:** Implémenter `trend.ts`, puis les composants (classes et props ci-dessus, aucun usage dans les pages à cette étape).
- [ ] **Step 4:** `npm test && npm run lint` → PASS.
- [ ] **Step 5: Commit** `feat: desktop building blocks (top bar, cards, trend)`

### Task 5: Vérification et merge

- [ ] **Step 1:** Captures 390 px (iPhone 13) **avant** (sur `dev`) et **après** de `/`, `/workouts`, `/workouts/<template>`, `/exercises`, `/account`, `/settings`, `/stats` (4 onglets), `/login` ; `cmp` octet par octet → identiques (seule exception tolérée : la bulle de dev Next, à vérifier visuellement).
- [ ] **Step 2:** Captures 1024 et 1440 px, thème clair puis sombre (réglage Apparence), de `/` et `/settings` ; comparer à `cadre-commun.html` : panneau latéral arrondi décollé des bords, Profil/Réglages en bas, fond de page plus sombre que les panneaux, `/settings` avec la barre et entrée Réglages active.
- [ ] **Step 3:** `npm test && npm run lint && npm run build` → tout PASS (les 2 avertissements Turbopack « Dynamic filesystem access » préexistent).
- [ ] **Step 4:** Agent `next16-checker` sur la branche ; corriger ce qu'il remonte.
- [ ] **Step 5:** `git switch dev && git merge --no-ff feat/desktop-layout` (sans push). La branche embarque aussi les largeurs `lg:` provisoires et la grille provisoire accueil/stats des commits précédents : acceptable, elles seront remplacées aux étapes 2 et 3.
