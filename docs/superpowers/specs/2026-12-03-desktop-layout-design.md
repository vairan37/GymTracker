# Vue desktop (responsive) — design

Date : 2026-12-03 · Statut : validé

## Intention

GymTracker est une PWA pensée pour le téléphone. Elle doit rester **visitable
proprement sur PC**, sans que ce soit l'usage principal. Aujourd'hui, toutes
les pages sont une colonne `max-w-lg` centrée avec une `BottomNav` fixe : sur
un grand écran, c'est une bande de téléphone au milieu du vide.

Sur PC, l'utilisateur veut surtout **lire ses stats** et **créer / modifier
ses séances** (templates). Remplir une séance en direct n'a pas de sens sur PC.

## Objectifs

- À partir du breakpoint `lg` (1024 px), une mise en page qui exploite la
  largeur : navigation latérale, accueil et stats en grille.
- En dessous de `lg`, **aucun changement visuel** (mobile identique au pixel près).
- Une seule base de code : mêmes routes, mêmes composants, classes `lg:`.

## Non-objectifs

- Optimiser la séance en direct (`/workouts/[id]/active`) pour le PC : elle
  reste accessible, en colonne étroite, sans blocage.
- Saisie a posteriori d'une séance passée (tableau exercices × séries au
  clavier) : fonction distincte, plus tard.
- Graphiques « complets » sur le dashboard desktop (axes, tooltips) : on garde
  les versions `mini` actuelles, simplement plus grandes / mieux réparties.

## Anti-objectifs

- Une route `/desktop` ou une détection d'appareil (user-agent) : double
  maintenance, casse au redimensionnement de fenêtre et sur tablette.
- Toute régression sur mobile.

## Approches considérées

1. **Responsive sur les pages existantes (retenue)** : breakpoints Tailwind,
   sidebar à `lg`, grilles. Convention standard des apps mobile-first.
2. **Page `/desktop` dédiée** : écartée, chaque fonction serait à faire deux fois.
3. **Redirection selon l'appareil** : écartée, fragile (fenêtre redimensionnée,
   tablettes, PWA installée sur desktop).

## Design

### Navigation
- `BottomNav` : `lg:hidden`.
- Nouveau `SideNav` (client, mêmes 5 entrées, même logique d'état actif —
  extraire la liste `items` et `hiddenOn` dans un module partagé) :
  `hidden lg:flex`, fixe à gauche, largeur ~14rem (`w-56`), logo/nom en haut,
  libellés à côté des icônes. Masqué sur les mêmes routes que la `BottomNav`.
- `<main>` dans `src/app/layout.tsx` : `lg:pl-56` et `lg:pb-8` (au lieu de
  l'espace réservé à la nav du bas).

### Largeurs de contenu
- **Accueil (`/`) et Stats (`/stats/*`)** : `lg:max-w-6xl`.
- **Formulaires et listes** (Séances, édition/création de séance, Exercices,
  Profil, Réglages, Simulation, suggestion) : `lg:max-w-2xl`.
- Login / signup / privacy / offline / changelog : inchangés (colonne étroite).
- Séance active : inchangée (`max-w-lg`).

### Accueil (`/`)
À `lg`, grille 3 colonnes : colonne 1 = salutation + série + « Cette semaine »
+ « Prochaine séance » ; colonnes 2–3 = « Aperçu » et « Dernier record », plus
le contenu de `StatsDashboard` (KPIs, objectif de la semaine, muscles, volume,
dernier exo) pour que l'accueil desktop soit la page unique de lecture. Le
dashboard stats dépend de `StatsDataProvider` (données IndexedDB côté client) :
il faudra l'envelopper sur l'accueil uniquement à `lg` ou l'y monter
systématiquement — choix laissé au plan, sans impact sur le mobile visible
(le bloc est `hidden lg:block`).

### Stats
- `StatsDashboard` à `lg` : KPIs sur une ligne, puis grille 3 colonnes
  (objectif, muscles, volume), dernier exo en pleine largeur ; hauteur des mini
  graphiques augmentée à `lg`.
- Sous-pages (séances, exercices, muscles) : listes/graphiques en 2 colonnes
  quand c'est naturel ; sinon simple élargissement.

### Barres fixes en bas d'écran (piège)
`SetLogger`, `WorkoutEditor`, `MuscleSuggestForm` ont des barres
`fixed bottom-[calc(5rem+…)] left-0 right-0 max-w-lg`. À `lg` : `lg:bottom-4`,
décalées de la sidebar (`lg:left-56`) et alignées sur la largeur de leur page
(`lg:max-w-2xl` pour l'éditeur et la suggestion). `RestIsland` est centré en
haut : vérifier qu'il reste centré sur la zone de contenu.

### Dialogues
`PrivacyDialog`, `WhatsNewDialog` : déjà `max-w-lg` centrés, inchangés.

## Vérification
- Captures Playwright à 390 px (mobile, doit être identique à avant) et
  1440 px (desktop) sur : accueil, stats (4 onglets), séances, éditeur de
  séance, exercices, profil, séance active.
- `npm run lint`, `npm test`, `npm run build`.

## Laissé au builder
- Contenu exact du haut de la `SideNav` (logo ou texte « GymTracker »).
- Répartition fine des cartes dans les sous-pages stats.
- Comment monter `StatsDataProvider` sur l'accueil (voir plus haut).
