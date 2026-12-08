# Vue desktop, étape 7 : Connexion — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Donner à `/login` et `/signup` un écran partagé sur PC (maquette `connexion.html`), sans changer un pixel sur téléphone.

**Architecture:** Les deux pages sont des composants client avec un formulaire. On ne double pas les formulaires (ids `email` / `password` en double, deux états) : chaque page garde un seul formulaire et l'enveloppe dans un `AuthLayout` qui, à partir de `lg`, devient une grille deux colonnes. À gauche un panneau accent décoratif (`hidden lg:flex`), à droite le formulaire avec les onglets Connexion | Inscription (`hidden lg:flex`). Sous `lg`, les enveloppes n'ont que des classes `lg:` : le rendu reste celui d'aujourd'hui. La sidebar est déjà masquée sur ces routes (`SIDE_HIDDEN_ON`).

**Tech Stack:** Next.js 16.3 App Router, React 19, Tailwind 4, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-03-desktop-layout-design.md` (section « Connexion `/login`, `/signup` »), maquette `docs/superpowers/specs/2026-12-03-desktop-mockups/connexion.html`.

## Global Constraints

- Point de rupture `lg` = 1024 px ; sous `lg`, rendu identique au pixel à `dev` (captures 390 px, `cmp`).
- Écran partagé sans barre latérale. Panneau gauche : logo, « Suis tes séances, vois tes progrès. », « Prépare tes séances sur PC, remplis-les sur ton téléphone, même hors ligne. », aperçu décoratif (Séances 12, Volume 84 t, Record +5 kg, heatmap) : **pas de données réelles**, et marqué `aria-hidden`.
- Les deux URLs restent ; l'onglet navigue de l'une à l'autre (`Link`).
- Champs et validations inchangés (8 caractères, acceptation de la politique), `callbackUrl` inchangé.
- Textes en français. Branche `feat/desktop-login`, merge `--no-ff` dans `dev`, pas de push.

## Review Focus

1. Connexion avec un mauvais mot de passe sur PC : message « Email ou mot de passe incorrect. » visible à droite, le panneau gauche ne bouge pas.
2. `/login?callbackUrl=/stats` sur PC : après connexion, on arrive sur `/stats`.
3. Inscription sur PC : bouton désactivé tant que 8 caractères et la case ne sont pas remplis ; la politique s'ouvre dans sa boîte de dialogue sans cocher la case.
4. Hauteur d'écran faible (1024 × 640) : le formulaire reste atteignable (défilement), rien n'est coupé.
5. Lecteur d'écran / clavier : l'aperçu décoratif n'est pas lu (aria-hidden), l'onglet actif a `aria-current="page"`, l'ordre de tabulation va du premier onglet au bouton d'envoi.

---

### Task 1: Écran partagé

**Files:**
- Create: `src/components/auth/AuthLayout.tsx`
- Modify: `src/app/login/page.tsx`, `src/app/signup/page.tsx`

**Interfaces:**
- Produces: `AuthLayout({ mode, children }: { mode: "login" | "signup"; children: React.ReactNode })` :
  - racine `lg:grid lg:min-h-[calc(100dvh-2rem)] lg:grid-cols-2 lg:gap-4 lg:p-4` (aucune classe sans `lg:`) ;
  - `AuthHero` (dans le même fichier) `hidden lg:flex flex-col justify-between rounded-[24px] bg-accent p-10 text-accent-foreground` : logo « G GymTracker » en haut ; au milieu le titre (`font-heading` 36 px) et la phrase ; en bas l'aperçu `aria-hidden` : 3 tuiles translucides (`bg-white/15`) Séances 12 / Volume 84 t / Record +5 kg et une heatmap décorative de 7 × 20 cases dont l'intensité vient d'une formule fixe (`(i * 37) % 11` → 4 niveaux d'opacité), rendue au serveur sans hasard (pas d'écart d'hydratation) ;
  - colonne droite `lg:flex lg:items-center lg:justify-center` contenant `<div className="lg:w-full lg:max-w-sm">` puis `AuthTabs` (`hidden lg:flex`, deux `Link` « Connexion » → `/login`, « Inscription » → `/signup`, pilule active `bg-accent text-accent-foreground`, `aria-current="page"`) puis `children`.
- [ ] **Step 1:** `AuthLayout` comme ci-dessus.
- [ ] **Step 2:** Pages : envelopper le contenu actuel dans `<AuthLayout mode=…>` sans toucher à son markup, sauf le titre : `<h1>` garde ses classes et contient `<span className="lg:hidden">Connexion</span><span className="hidden lg:inline">Content de te revoir</span>` (inscription : « Créer un compte » / « Crée ton compte ») ; le `<div className="mx-auto max-w-lg px-4 pb-8">` reçoit `lg:max-w-none lg:px-0`.
- [ ] **Step 3:** Captures 390 de `/login` et `/signup` (clair et sombre) identiques à `dev`.
- [ ] **Step 4:** Captures 1440 / 1024 / 1024 × 640, clair et sombre, relues contre la maquette.
- [ ] **Step 5:** Playwright 1440 :
  - onglet Inscription → URL `/signup`, onglet Connexion → `/login` ;
  - mauvais mot de passe → message d'erreur ;
  - `/login?callbackUrl=/stats` avec `test@local.dev` → URL finale `/stats` ;
  - `/signup` : bouton désactivé avec 7 caractères, activé avec 8 + case ; clic sur « politique de confidentialité » → dialogue ouvert, case toujours décochée (sans créer de compte).
- [ ] **Step 6:** lint/tsc ; commit `feat: desktop split login and signup`.

### Task 2: Vérification et merge

- [ ] **Step 1:** `npm test`, `npm run lint`, `npm run build` ; agent `next16-checker`.
- [ ] **Step 2:** Revue finale (opus) avec la Review Focus ; une passe de corrections ; merge `--no-ff` dans `dev` ; mémoire (vue desktop terminée).
