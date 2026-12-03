# Vue desktop, étape 6 : Profil, Réglages, Changelog — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Donner à `/account`, `/settings` et `/settings/changelog` leur mise en page PC (maquette `profil.html`), sans changer un pixel sur téléphone.

**Architecture:** Même méthode qu'aux étapes 2, 4 et 5 : chaque page rend la vue mobile actuelle dans `<div className="lg:hidden">` et une vue PC dans `<div className="hidden lg:block">`. Le profil calcule deux chiffres nouveaux (meilleure série, semaines actives) dans des fonctions pures testées et réutilise ses données actuelles (grille d'activité, habitudes). Les réglages découpent `SettingsForm` en sections réutilisées par les deux arbres, avec un seul état. Le changelog PC choisit la version dans un état client.

**Tech Stack:** Next.js 16.3 App Router, React 19, Tailwind 4, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-03-desktop-layout-design.md` (section « Profil, Réglages, Changelog » et « Données nouvelles »), maquette `docs/superpowers/specs/2026-12-03-desktop-mockups/profil.html`.

## Global Constraints

- Point de rupture `lg` = 1024 px ; sous `lg`, rendu identique au pixel à `dev` (captures 390 px, `cmp`).
- Cartes `DeskCard` / `KpiCard`, barre du haut `DesktopTopBar`, tokens du thème (clair et sombre).
- Pas d'élément qui duplique une navigation visible : pas de bouton Réglages sur le profil, pas de sommaire dans les réglages, pas de « ← Réglages » sur le changelog (la sidebar y mène déjà ; la maquette en montrait un, retiré par cette règle).
- Mêmes réglages qu'aujourd'hui, contenu du changelog inchangé (`changelog.ts`).
- Textes en français. Branche `feat/desktop-profile`, merge `--no-ff` dans `dev`, pas de push.

## Review Focus

1. Compte vide (aucune séance) : profil PC avec « 0 », meilleure série 0, semaines actives `0 / n`, habitudes « — », grille toute grise ; aucun crash.
2. Compte créé cette semaine : semaines actives sur 1 semaine (pas 0, pas de division par zéro).
3. Temps de repos à 0 : la carte Notifications ne montre pas le bouton de notification mais une phrase qui explique pourquoi.
4. Changer un réglage sur PC (unité, thème, objectif) l'enregistre comme sur téléphone, et la valeur reste après rechargement.
5. Grille d'activité à 1024 px : 52 semaines visibles sans défilement horizontal, cellules carrées.

---

### Task 1: Meilleure série et semaines actives (purs, testés)

**Files:**
- Modify: `src/lib/stats/core.ts`, `src/lib/stats/core.test.ts` (ou le fichier de test qui couvre `computeStreakWeeks`)

**Interfaces:**
- Produces:
  - `bestStreakWeeks(sessionDays: Date[], weeklyGoal: number, today: Date): number` : plus longue suite de semaines (lundi–dimanche, Paris, `weekKeyOf`) consécutives à l'objectif, semaine en cours comprise si atteinte.
  - `activeWeeks(sessionDays: Date[], since: Date, today: Date): { active: number; total: number }` : `total` = semaines de la semaine de `since` à celle de `today` incluses (≥ 1) ; `active` = celles avec ≥ 1 séance.
- [ ] **Step 1: Tests qui échouent**

```ts
// lundis Paris : 2026-11-02, 11-09, 11-16, 11-23, 11-30 ; today = 2026-12-03
const d = (s: string) => new Date(`${s}T10:00:00Z`);
const today = d("2026-12-03");
const days = ["2026-11-03", "2026-11-05", "2026-11-10", "2026-11-12", "2026-11-17", "2026-11-19", "2026-11-30", "2026-12-02"].map(d);
it("bestStreakWeeks keeps the longest run, not the current one", () => {
  // objectif 2 : semaines du 2/11 (2), 9/11 (2), 16/11 (2), 23/11 (0), 30/11 (2)
  expect(bestStreakWeeks(days, 2, today)).toBe(3);
  expect(computeStreakWeeks(days, 2, today)).toBe(1); // rappel : la série actuelle reste 1
});
it("bestStreakWeeks is 0 with no session", () => expect(bestStreakWeeks([], 3, today)).toBe(0));
it("activeWeeks counts weeks with a session since sign-up", () => {
  expect(activeWeeks(days, new Date("2026-11-04T10:00:00Z"), today)).toEqual({ active: 4, total: 5 });
});
it("activeWeeks counts the sign-up week even with no session", () => {
  expect(activeWeeks([], new Date("2026-12-02T10:00:00Z"), today)).toEqual({ active: 0, total: 1 });
});
```

- [ ] **Step 2:** `npx vitest run src/lib/stats` → FAIL (fonctions absentes).
- [ ] **Step 3:** Implémenter dans `core.ts` (à côté de `computeStreakWeeks`, mêmes semaines Paris) ; exporter via `@/lib/stats`.
- [ ] **Step 4:** → PASS ; `npm test` vert.
- [ ] **Step 5:** Commit `feat: best week streak and active weeks`.

### Task 2: Profil PC

**Files:**
- Create: `src/components/account/desktop/ProfileDesk.tsx` (serveur)
- Modify: `src/app/account/page.tsx`, `src/components/account/ActivityGrid.tsx`

**Interfaces:**
- Consumes: Task 1.
- Produces: `ActivityGrid` gagne `fill?: boolean` : en mode `fill`, grille `grid-template-columns: repeat(<semaines>, minmax(0,1fr))`, `grid-auto-flow: column`, 7 lignes, cellules `aspect-square w-full` (au lieu de `h-4 w-4`), même clic / toast. Sans `fill`, rendu inchangé.
- [ ] **Step 1:** La page calcule déjà `contribDays`, `weekLabels`, `contribCount`, les habitudes : les extraire en objets passés aux deux vues sans changer le calcul. Ajouter `best = bestStreakWeeks(sessionDays, weeklyGoal, today)`, `current = computeStreakWeeks(...)`, `weeks = activeWeeks(sessionDays, user.createdAt, today)` ; `sessionDays` vient de la requête des séances (ajouter `date`, `createdAt` au `select`, jour = `date ?? createdAt`).
- [ ] **Step 2:** `ProfileDesk` :
  - En-tête : initiales 48 px accent + nom (`font-heading` 22 px) + « Membre depuis {mois année} », à droite `UserAvatar`. Pas de bouton Réglages.
  - 4 `KpiCard` : Séances `{n}` / « depuis le début » ; Objectif `{g} / sem` / « modifiable dans Réglages » ; Meilleure série `{best} sem` / « série actuelle : {current} » ; Semaines actives `{active} / {total}` / « depuis ton inscription ».
  - `DeskCard` « Activité », aside « {contribCount} séances sur 12 mois » : libellés des mois au-dessus (même `weekLabels`, en grille de même nombre de colonnes), `ActivityGrid fill`, légende Moins → Plus à droite.
  - 3 habitudes en ligne (`grid-cols-3`), même `HabitCard` ; libellé « Muscle favori » sur PC.
- [ ] **Step 3:** Page : mobile actuel dans `lg:hidden`, `ProfileDesk` dans `hidden lg:block`.
- [ ] **Step 4:** Captures 390 (comptes test et vide) identiques à `dev` ; 1440 et 1024 clair/sombre relues contre la maquette (grille sans défilement à 1024) ; lint/tsc ; commit `feat: desktop profile`.

### Task 3: Réglages PC

**Files:**
- Create: `src/components/account/settings/sections.tsx` (client)
- Modify: `src/components/account/SettingsForm.tsx`

**Interfaces:**
- Produces: dans `sections.tsx`, une fonction par contenu de section, chacune `({ prefs, patch }: { prefs: Prefs; patch: (data: Partial<Prefs>) => void })` : `UnitsControl`, `SessionControls` (écart + temps de repos), `AppearanceControls`, `GoalControl`, `BodyControl`, `AccountLinks` (sans props). `Prefs` est exporté de `SettingsForm.tsx`. Leur markup est exactement le markup actuel (copié, pas réécrit).
- [ ] **Step 1:** Extraire les sections : le rendu mobile de `SettingsForm` devient titres + séparateurs actuels autour de ces composants. Captures 390 de `/settings` (compte test, clair et sombre, temps de repos > 0 et = 0) identiques à `dev`.
- [ ] **Step 2:** Vue PC dans le même composant (un seul état `prefs`, un seul `patch`) : `hidden lg:flex flex-col gap-4` ; `DesktopTopBar` « Réglages », sous-titre « Enregistrés automatiquement » ; puis cartes `DeskCard` pleine largeur dans cet ordre :
  - rangée `grid-cols-2` : « Unités » (`UnitsControl` + phrase actuelle) | « Notifications » (`RestPushToggle` si `restSeconds > 0`, sinon « Choisis un temps de repos pour être prévenu à la fin. ») ;
  - « Séance » (`SessionControls` sans le `RestPushToggle`) ;
  - « Apparence » ;
  - rangée `grid-cols-2` : « Objectif et corps » (`GoalControl` + `BodyControl`) | « Compte » (`AccountLinks` + `LogoutButton`).
  - La vue mobile est enveloppée dans `lg:hidden` ; son « ← Retour » reste mobile uniquement.
- [ ] **Step 3:** Playwright 1440 : changer l'unité (kg → lb), recharger, la valeur reste ; remettre kg. Thème Sombre → la page passe en sombre ; remettre. Captures 1440/1024 clair/sombre.
- [ ] **Step 4:** lint/tsc ; commit `feat: desktop settings as full-width cards`.

### Task 4: Changelog PC

**Files:**
- Create: `src/components/changelog/ChangelogDesk.tsx` (client)
- Modify: `src/app/settings/changelog/page.tsx`

- [ ] **Step 1:** `ChangelogDesk({ entries }: { entries: ChangelogEntry[] })` : `DesktopTopBar` « Notes de mise à jour », sous-titre « Ce qui a changé dans GymTracker » ; grille `grid-cols-[220px_minmax(0,1fr)] gap-4 items-start` ; à gauche une `DeskCard` liste de boutons « v{version} » + date courte (« 3 déc. »), sélection en `bg-accent-100 text-accent-700`, `aria-pressed` ; à droite une `DeskCard` : date longue (« 3 décembre 2026 »), « Version {version} », puis les notes en liste. État initial : la première entrée (la plus récente). Le formatage de date reprend celui de `ChangelogList` (fuseau Paris, midi UTC) : l'exporter de `ChangelogList.tsx` au lieu de le dupliquer.
- [ ] **Step 2:** Page : mobile actuel dans `lg:hidden`, `ChangelogDesk` dans `hidden lg:block` ; la page reste statique.
- [ ] **Step 3:** Captures 390 identiques à `dev` ; Playwright 1440 : clic sur une ancienne version → ses notes à droite ; captures 1440/1024 ; lint/tsc ; commit `feat: desktop changelog with version list`.

### Task 5: Vérification et merge

- [ ] **Step 1:** Captures 390 `dev` vs branche, comptes test et vide, clair et sombre : `/account`, `/settings`, `/settings/changelog` → `SAME`.
- [ ] **Step 2:** Captures 1440/1024 clair/sombre relues contre `profil.html`.
- [ ] **Step 3:** `npm test`, `npm run lint`, `npm run build` ; agent `next16-checker`.
- [ ] **Step 4:** Revue finale (opus) avec la Review Focus ; une passe de corrections ; merge `--no-ff` dans `dev` ; mémoire.
