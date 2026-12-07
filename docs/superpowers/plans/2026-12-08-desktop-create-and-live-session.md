# Vue PC : création de séance et séance en direct, plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objectif :** donner à `/workouts/new` et à `/workouts/[id]/active` une vraie mise en page PC (variantes A des maquettes), sans toucher au rendu mobile.

**Architecture :**
- La séance en direct garde toute sa logique dans `ActiveSession` et `SetLogger`. Sur PC (`useIsDesktop()`), `ActiveSession` rend 3 colonnes, et `SetLogger` reçoit `variant="desk"`, qui place la saisie dans la carte au lieu de la fixer en bas.
- La création devient une page serveur qui rend le formulaire mobile actuel (`lg:hidden`) et une nouvelle vue `NewWorkoutDesk` (`hidden lg:block`).

**Stack technique :** Next 16.3 (App Router ; lire `node_modules/next/dist/docs` avant d'écrire), React 19, Tailwind (jetons du thème : `bg-panel`, `bg-surface`, `text-muted`, `accent`…), Dexie (hors-ligne), Vitest.

**Spec :** `docs/superpowers/specs/2026-12-08-desktop-create-and-live-session-design.md`
**Maquette :** `.superpowers/brainstorm/32250-1796686816/content/creation-et-seance-v2.html` (vues « Création A » et « Séance A »).

## Contraintes globales

- PC = `lg` = 1024 px (`useIsDesktop`). Sous `lg`, **rendu identique au pixel près** à `dev`.
- Composants PC sous `src/components/**/desktop/`, cartes `DeskCard` / `DesktopTopBar` réutilisés (`src/components/desktop/`).
- Icônes lucide, jamais de « → » tapé. Pas de texte d'aide du genre « clique… ». Pas de paragraphe explicatif.
- Aucun texte ne passe sur deux lignes faute de place (`truncate` / `whitespace-nowrap`). Les cartes d'une même rangée s'étirent à la même hauteur (pas d'`items-start`).
- Tout texte visible est en français. Noms d'exercices tels qu'en base (anglais).
- Git : branche `feat/desktop-create-live` (déjà créée, spec commitée), merge `--no-ff` dans `dev` à la fin, **pas de push**.

## Points d'attention en revue

1. **Séance sans exercice** sur PC : la colonne de gauche est vide, et le centre affiche « Aucun exercice dans cette séance. ». Rien ne plante sur `current` undefined.
2. **Repos désactivé** (`userRestSeconds = 0`) : la carte Repos affiche l'anneau vide et « Désactivé », sans boutons. → test de `restCardState` (tâche 1).
3. **Repos lancé depuis une autre séance** (le `href` du minuteur diffère de la page) : l'île reste visible sur PC, avec le lien de retour. → test de `hideIslandOnDesk` (tâche 1).
4. **Entrée tapée dans la note ou dans un champ texte** du menu ⋯ : ne valide pas la série. → la garde est dans le gestionnaire de la tâche 3.
5. **Création « Par muscles » sans exercice coché**, ou « Depuis une séance type » sans séance type choisie, ou sans aucune séance type existante : le bouton Créer est désactivé, et la liste vide affiche « Aucune séance type. ». → test de `createCta` (tâche 1).

---

### Tâche 1 : fonctions pures pour les deux pages

**Fichiers :**
- Créer : `src/lib/deskSession.ts`
- Test : `src/lib/deskSession.test.ts`

**Interfaces :**
- Produit (utilisé par les tâches 2 à 5) :
  - `elapsedMinutes(createdAts: readonly string[], now: number): number | null` : minutes entières écoulées depuis le plus ancien `createdAt`, `null` si la liste est vide.
  - `progressionBars(history: readonly LiftPoint[], n = 8): number[]` : les `n` dernières valeurs `oneRepMax` non nulles, ramenées entre 0 et 1 (max = 1). `[]` si aucune.
  - `hideIslandOnDesk(opts: { isDesktop: boolean; pathname: string; timerHref?: string; sessionHref?: string }): boolean` : vrai seulement sur PC, et seulement quand `pathname` est la page de la séance qui a lancé le minuteur (`timerHref === pathname`) ou celle qui publie les perles (`sessionHref === pathname`).
  - `restCardState(timer: RestTimer | null, restSeconds: number, now: number): { kind: "off" } | { kind: "idle"; label: string } | { kind: "running"; label: string; progress: number }`. Le label vient de `formatRest`. « idle » donne la durée réglée.
  - `type CreateMode = "muscles" | "exercises" | "template"`
  - `createCta(mode: CreateMode, opts: { checkedCount: number; templateName: string | null; name: string }): { label: string; disabled: boolean }`

- [ ] **Étape 1 : écrire les tests en échec** (style de `sessionProgress.test.ts`, `describe` en français)

```ts
expect(elapsedMinutes([], 0)).toBeNull();
expect(elapsedMinutes(["2026-12-08T10:00:00Z","2026-12-08T10:05:00Z"], Date.parse("2026-12-08T10:32:30Z"))).toBe(32);
expect(progressionBars([{load:50,oneRepMax:null},{load:50,oneRepMax:60},{load:55,oneRepMax:30}])).toEqual([1, 0.5]);
expect(progressionBars(Array.from({length:10},(_,i)=>({load:i,oneRepMax:i+1})), 8)).toHaveLength(8);
expect(hideIslandOnDesk({isDesktop:false,pathname:"/workouts/a/active",timerHref:"/workouts/a/active"})).toBe(false);
expect(hideIslandOnDesk({isDesktop:true,pathname:"/workouts/a/active",timerHref:"/workouts/a/active"})).toBe(true);
expect(hideIslandOnDesk({isDesktop:true,pathname:"/workouts/a/active",timerHref:"/workouts/b/active"})).toBe(false);
expect(hideIslandOnDesk({isDesktop:true,pathname:"/stats",timerHref:"/workouts/a/active"})).toBe(false);
expect(restCardState(null, 0, 0)).toEqual({kind:"off"});
expect(restCardState(null, 90, 0)).toEqual({kind:"idle",label:"1:30"});
expect(restCardState({endAt:56_000,duration:90_000}, 90, 0)).toMatchObject({kind:"running",label:"0:56"});
expect(createCta("muscles",{checkedCount:6,templateName:null,name:"Push B"})).toEqual({label:"Créer avec 6 exercices",disabled:false});
expect(createCta("muscles",{checkedCount:1,templateName:null,name:"x"}).label).toBe("Créer avec 1 exercice");
expect(createCta("muscles",{checkedCount:0,templateName:null,name:"x"}).disabled).toBe(true);
expect(createCta("exercises",{checkedCount:0,templateName:null,name:"x"})).toEqual({label:"Créer et ajouter des exercices",disabled:false});
expect(createCta("template",{checkedCount:0,templateName:"Push",name:"x"}).label).toBe("Créer depuis Push");
expect(createCta("template",{checkedCount:0,templateName:null,name:"x"}).disabled).toBe(true);
expect(createCta("exercises",{checkedCount:0,templateName:null,name:"  "}).disabled).toBe(true);
```

- [ ] **Étape 2 :** `npx vitest run src/lib/deskSession.test.ts`. Attendu : échec, module introuvable.
- [ ] **Étape 3 :** implémenter `src/lib/deskSession.ts`. Importer `LiftPoint` depuis `@/lib/stats`, et `RestTimer`, `remainingMs`, `progress`, `formatRest` depuis `@/lib/restTimer`. Le fichier restTimer est `"use client"` : si l'import pose problème dans les tests, n'importer que les types et les fonctions pures.
- [ ] **Étape 4 :** relancer. Attendu : tous les tests passent. Puis `npm test`, tout au vert.
- [ ] **Étape 5 :** `git commit -m "feat: pure helpers for desktop create and live session"`

### Tâche 2 : carte Repos PC et île masquée sur la page de séance

**Fichiers :**
- Créer : `src/components/session/desktop/RestCard.tsx`
- Modifier : `src/components/session/RestIsland.tsx` (après le calcul de `beads`, avant `if (!timer && !beads) return null`)

**Interfaces :**
- Consomme : `restCardState`, `hideIslandOnDesk` (tâche 1), `useRestTimer`, `adjustRest`, `stopRest`, `REST_ADJUST_MS` (`@/lib/restTimer`), `useIsDesktop`.
- Produit : `RestCard({ restSeconds }: { restSeconds: number })`.

- [ ] **Étape 1 :** `RestCard`. Une `DeskCard` avec le titre « Repos » et, à droite, la durée réglée en `text-muted`.
  - Anneau `conic-gradient` de 170 px, accent sur `progress`, et au centre le label en `font-mono` 34 px avec « restant » dessous.
  - 3 boutons « −15 s », « +15 s », « Passer » (`adjustRest(∓REST_ADJUST_MS)`, `stopRest()`), seulement en `running`.
  - En `off`, le centre affiche « Désactivé ».
  - Tic de 250 ms avec `setInterval` seulement si un minuteur existe, comme `RestIsland`.
  - La fin du repos (vibration, effacement) reste gérée par `RestIsland`, toujours monté.
- [ ] **Étape 2 :** dans `RestIsland`, `const hidden = hideIslandOnDesk({ isDesktop: useIsDesktop(), pathname, timerHref: timer?.href, sessionHref: session?.href })`. Appeler le hook en haut du composant. Si `hidden`, rendre `null` **après** les effets : les effets de fin de repos doivent continuer à tourner.
- [ ] **Étape 3 :** `npx tsc --noEmit && npm run lint`. Attendu : aucune erreur.
- [ ] **Étape 4 :** `git commit -m "feat: desktop rest card; island hidden on its own session page on desktop"`

### Tâche 3 : variante `desk` de `SetLogger`

**Fichiers :**
- Modifier : `src/components/session/SetLogger.tsx`

**Interfaces :**
- Produit : une nouvelle prop `variant?: "phone" | "desk"` (défaut `"phone"`, rendu mobile inchangé).

- [ ] **Étape 1 :** en-tête en `desk`.
  - Pas d'image.
  - Le nom en `font-heading` 24 px, sur une ligne (`truncate`).
  - Dessous, la ligne `PR x kg · 1RM y kg · Moy z kg`, avec les valeurs en `font-mono` gras. Même calcul que `ExerciseMenu` : `quickStats([...item.liftHistory, ...today])`. Extraire ce calcul dans une petite fonction locale partagée plutôt que le dupliquer.
  - Le menu ⋯ reste à droite.
- [ ] **Étape 2 :** saisie en `desk`.
  - Le wrapper `composerRef` n'est plus `fixed`. Il devient un bloc dans le flux, en bas de la carte (`mt-auto`), avec `rounded-2xl bg-surface p-4` et sans ombre.
  - `onComposerResize` n'est pas appelé.
  - Les boutons Valider et `footerSecondary` gardent leur logique.
  - Le libellé « Valider la série n » est suivi d'une icône lucide `CornerDownLeft`.
- [ ] **Étape 3 :** touche Entrée en `desk`. Un `useEffect` sur `keydown` de `window` appelle `handleLogSet()` quand `e.key === "Enter"` et qu'aucun modificateur n'est enfoncé. Il ne fait rien si `e.target` est un `textarea`, un `input[type=text]` ou un élément `contenteditable`, ni si une feuille (info, remplacement) est ouverte (`infoOpen || replaceOpen`).
- [ ] **Étape 4 :** `npx tsc --noEmit && npm run lint`. Attendu : aucune erreur.
- [ ] **Étape 5 :** `git commit -m "feat: SetLogger desk variant with in-card composer and Enter to log"`

### Tâche 4 : mise en page PC de la séance en direct

**Fichiers :**
- Créer : `src/components/session/desktop/ActiveSessionDesk.tsx`, `src/components/session/desktop/SessionExerciseList.tsx`, `src/components/session/desktop/LastTimeCard.tsx`, `src/components/session/desktop/ProgressionCard.tsx`
- Modifier : `src/components/session/ActiveSession.tsx`

**Interfaces :**
- Consomme : `RestCard` (tâche 2), `SetLogger variant="desk"` (tâche 3), `elapsedMinutes`, `progressionBars` (tâche 1), `useIsDesktop`.
- Produit :
  - `SessionExerciseList({ items, doneByExercise, selected, onSelect })`, avec `items: SessionExerciseItem[]` et `doneByExercise: Record<string, number>`.
  - `LastTimeCard({ history }: { history: HistorySet[] })`.
  - `ProgressionCard({ history }: { history: LiftPoint[] })`.
  - `ActiveSessionDesk(props)` : une présentation pure, qui reçoit de `ActiveSession` tout ce dont elle a besoin (workout, `selected`/`setSelected`, `doneByExercise`, `footerSecondary`, `endSession`, `leaveSession` pour Quitter, le bandeau hors-ligne en `ReactNode`, `startedAt` en minutes, les réglages utilisateur, `showAfterRefresh`).

- [ ] **Étape 1 :** dans `ActiveSession`, `const isDesktop = useIsDesktop()`.
  - L'effet `publishSessionProgress` publie `null` quand `isDesktop`, et ajoute `isDesktop` à ses dépendances.
  - Après le calcul de `footerSecondary`, `if (isDesktop) return <ActiveSessionDesk … />`, avec `SessionComplete` rendu de la même façon.
  - Le bandeau hors-ligne est extrait dans une variable JSX partagée par les deux rendus, pour que son markup mobile ne change pas.
  - La durée : une `useLiveQuery` des `createdAt` non supprimés de la séance, passée à `elapsedMinutes(…, Date.now())`, rafraîchie chaque minute.
- [ ] **Étape 2 :** `ActiveSessionDesk`.
  - `DesktopTopBar` avec le nom et la sous-ligne `En cours · {n} min · {totalSets} séries`. La partie « {n} min » est omise quand c'est `null`.
  - Boutons Quitter (`btn` secondaire → `leaveSession`) et « Terminer la séance » (accent → `endSession`).
  - Dessous, la grille `grid-cols-[250px_minmax(0,1fr)_280px] gap-4 flex-1`. Sous `xl` (< 1280 px), la colonne de droite passe sous le centre : `lg:grid-cols-[230px_minmax(0,1fr)] xl:grid-cols-[250px_minmax(0,1fr)_280px]`, et la droite en rangée de 3 cartes.
- [ ] **Étape 3 :** `SessionExerciseList`.
  - Titre « Exercices » et `{finis} / {total}`.
  - Les lignes sont des boutons : pastille (✓ sur `bg-good` si fini, numéro sur fond accent si sélectionné, numéro cerclé sinon), nom `truncate`, compte `fait/prévu` en `font-mono`.
  - L'état vient de `beadState`.
- [ ] **Étape 4 :** `LastTimeCard`. Titre « La dernière fois ». Une ligne par série, `{poids} kg × {reps}` pour l'étape principale. Pour une dégressive, les paliers suivent : « 50 → 40 kg × 8 », avec l'icône `ArrowRight` entre les poids. En unilatéral, ajouter le côté droit après « / ». Sans historique : « Jamais fait ».
- [ ] **Étape 5 :** `ProgressionCard`. Titre « Progression » et « 1RM, {n} séances ». Barres en flex d'une hauteur de 60 px ; la dernière en accent, les autres en `bg-accent-100`. Sans données, la carte n'est pas rendue.
- [ ] **Étape 6 :** `npx tsc --noEmit && npm run lint && npm test`. Attendu : aucune erreur.
- [ ] **Étape 7 :** `git commit -m "feat: desktop live session as a three-column logging station"`

### Tâche 5 : création PC

**Fichiers :**
- Créer : `src/components/workouts/NewWorkoutForm.tsx` (le contenu actuel de `src/app/workouts/new/page.tsx`, déplacé **tel quel** sous `export function NewWorkoutForm()`), `src/components/workouts/desktop/NewWorkoutDesk.tsx`
- Modifier : `src/app/workouts/new/page.tsx`, qui devient un composant serveur.

**Interfaces :**
- Consomme : `createCta`, `CreateMode` (tâche 1), `POST /api/workouts` (`{ name, isTemplate, date }` → `{ workout: { id } }`), `POST /api/workouts/{id}/suggest-exercises` (`{ exerciseIds }`), `POST /api/workouts/{templateId}/duplicate` (`{ name, asTemplate, date }`, réponse à vérifier dans la route), `GET /api/exercises?bodyPart=a,b&limit=500` (même usage que `MuscleSuggestForm`), `bodyPartLabel`, `parisTodayIso`.
- Produit : `NewWorkoutDesk({ templates, bodyParts }: { templates: { id: string; name: string; exerciseCount: number }[]; bodyParts: string[] })`.

- [ ] **Étape 1 :** la page.
  - `requireUserId()`, avec `redirect("/login")` si absent.
  - Séances types : `findMany({ where: { userId, isTemplate: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }], select: { id, name, _count: { select: { exercises: true } } } })`.
  - `bodyParts` : même requête `distinct` que la page `suggest`.
  - Le formulaire mobile est rendu dans `<div className="lg:hidden"><NewWorkoutForm /></div>`, et `NewWorkoutDesk` dans `<div className="hidden lg:block">`.
  - Vérifier dans la doc Next 16 (`node_modules/next/dist/docs`) le typage `PageProps` d'une page sans paramètres.
- [ ] **Étape 2 :** `NewWorkoutDesk`.
  - Barre du haut « Nouvelle séance » et Annuler (lien vers `/workouts`).
  - Grille `grid-cols-[400px_minmax(0,1fr)] gap-4 flex-1`.
  - **Gauche** :
    - Nom (autofocus).
    - Contrôle segmenté « Séance type » / « Séance datée ». En datée, un champ date initialisé à `parisTodayIso()`.
    - « Composer » avec 3 cartes radio : icônes lucide `Dumbbell` (Par muscles), `BookOpen` (Par exercices), `Copy` (Depuis une séance type), avec les sous-titres de la maquette.
    - En bas, le bouton accent `createCta(...)`, avec l'icône `ArrowRight`.
  - **Droite**, selon le mode :
    - *muscles* : les puces `bodyPartLabel(b)`. À chaque changement de sélection, fetch des exercices, tous cochés par défaut, triés comme dans `MuscleSuggestForm`. Un champ de recherche, puis la liste : vignette `ExerciseImage`, nom, « muscle · équipement », coche ou +. Sans muscle choisi, la liste est vide et rien n'est affiché sous les puces.
    - *exercises* : une carte courte « Le catalogue s'ouvre dans l'éditeur. », sans autre texte.
    - *template* : la liste des séances types (nom, « n exercices »), à choix unique. Vide : « Aucune séance type. ».
  - **Créer** (sur `submitting`, bouton désactivé et libellé « Création... ») :
    - muscles → `POST /api/workouts`, puis `suggest-exercises` avec les ids cochés dans l'ordre affiché, puis `router.push(/workouts/{id})`.
    - exercises → `POST /api/workouts`, puis `push`.
    - template → `duplicate` avec `{ name: name.trim(), asTemplate: type === "template", date: type === "dated" ? new Date(date).toISOString() : null }`, puis `push` vers l'id renvoyé.
    - En cas d'erreur : « Impossible de créer la séance. Réessaie. » en `role="alert"`.
- [ ] **Étape 3 :** `npx tsc --noEmit && npm run lint && npm test`. Attendu : aucune erreur.
- [ ] **Étape 4 :** `git commit -m "feat: desktop new-workout page with muscle suggestions and template copy"`

### Tâche 6 : vérification visuelle, revue et merge

- [ ] **Étape 1 : mobile inchangé.**
  - Avec la base locale (`npm run db:dev`, voir la note de mémoire `gymtracker-dev-db`), faire des captures Playwright à 390 px de `/workouts/new` et de `/workouts/{id}/active`, sur `dev` puis sur la branche, avec le compte rempli et le compte vide.
  - `cmp` sur chaque paire. Attendu : aucune différence. Côté séance active, fixer le minuteur par `localStorage gymtracker:restTimer` et attendre 800 ms (animation de l'île).
- [ ] **Étape 2 : PC.**
  - Captures à 1024 et à 1440 px des deux pages : création dans les 3 modes, séance avec repos en cours, sans repos, et sans exercice.
  - Contrôles : aucun débordement, aucun texte sur deux lignes, cartes à la même hauteur, île absente sur la page de séance et présente sur `/stats` avec un repos en cours.
  - Tester Entrée qui valide une série, et Entrée dans la note qui ne valide pas.
- [ ] **Étape 3 :** agent `next16-checker` sur le diff de la branche. Corriger ses retours.
- [ ] **Étape 4 :** `git switch dev && git merge --no-ff feat/desktop-create-live`. Pas de push.
- [ ] **Étape 5 :** cocher la mise à jour mémoire (`GymTracker/gymtracker-desktop-view.md` : pages faites).
