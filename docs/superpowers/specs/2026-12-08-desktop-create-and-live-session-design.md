# Vue PC : création de séance et séance en direct

Date : 2026-12-08 · Complète `2026-12-03-desktop-layout-design.md`, qui
laissait ces deux pages au format téléphone (non-objectif levé).

Maquettes : `.superpowers/brainstorm/32250-1796686816/content/creation-et-seance-v2.html`
(variantes **Création A** et **Séance A** retenues).

## Pourquoi

La vue PC est faite pour occuper l'écran. Les deux pages restées au format
téléphone sont la création d'une séance et la séance en direct. L'utilisateur
les veut au même niveau que le reste : sur PC, une vraie mise en page en
colonnes.

## Objectifs

- `/workouts/new` sur PC (`lg`, 1024 px et plus) : une page en 2 colonnes, la
  variante « Création A ».
- `/workouts/[id]/active` sur PC : un poste de saisie en 3 colonnes, la
  variante « Séance A ».

## Non-objectifs

- Le mobile reste identique, au pixel près (captures 390 px comparées avec
  `cmp`, compte rempli et compte vide).
- `/workouts/[id]/suggest` reste en place pour le mobile. Sur PC, on n'y passe
  plus depuis la création.
- Pas de nouvelle route, pas de changement d'API sauf mention.

## Anti-objectifs

- Dupliquer la logique de saisie : hors-ligne, synchro, dégressives,
  unilatéral, remplacement d'exercice.
- Des colonnes étroites où le texte passe sur deux lignes, ou des trous entre
  les cartes (voir les préférences UI).

## Approches considérées

1. **Même logique, mise en page PC à part (retenue).** `ActiveSession` garde
   tout son état et rend une mise en page PC quand `useIsDesktop()` est vrai.
   `SetLogger` reçoit une variante `desk`. Une seule logique à maintenir.
2. Composants PC séparés (copies de `ActiveSession` et `SetLogger`), écartée :
   la logique hors-ligne et dégressive serait en double.

La création n'avait qu'une approche raisonnable : une vue PC à côté du
formulaire mobile.

## Création `/workouts/new` (variante A)

- La page devient un composant serveur. Il charge les séances types de
  l'utilisateur (nom, nombre d'exercices) et la liste des `bodyPart`, puis
  rend deux arbres : le formulaire mobile actuel, inchangé, en `lg:hidden`, et
  `NewWorkoutDesk` en `hidden lg:block`. Avec les deux arbres dans la page, le
  formulaire mobile ne s'affiche pas sur PC avant l'hydratation.
- Barre du haut : le titre « Nouvelle séance » et un bouton Annuler (retour à
  `/workouts`).
- **Colonne de gauche** (environ 400 px), une carte :
  - le nom (champ autofocus) ;
  - le type, en contrôle segmenté Séance type / Séance datée ; la date
    apparaît quand c'est une séance datée ;
  - « Composer », 3 cartes radio : Par muscles, Par exercices, Depuis une
    séance type ;
  - en bas, le bouton principal, dont le libellé dépend du choix : « Créer
    avec N exercices », « Créer et ajouter des exercices », « Créer depuis
    Push ».
- **Colonne de droite** (`1fr`), une carte qui suit le choix :
  - *Par muscles* : les puces de muscles, puis les exercices proposés, cochés
    par défaut, à décocher (même source que `MuscleSuggestForm` :
    `/api/exercises?bodyPart=…`), avec une recherche.
  - *Par exercices* : une carte courte qui dit que l'éditeur s'ouvre avec le
    catalogue. Pas de paragraphe d'aide.
  - *Depuis une séance type* : la liste des séances types, à choix unique.
- **Créer** :
  - Par muscles : `POST /api/workouts`, puis
    `POST /api/workouts/{id}/suggest-exercises` avec les exercices cochés,
    puis l'éditeur.
  - Par exercices : `POST /api/workouts`, puis l'éditeur.
  - Depuis une séance type : `POST /api/workouts/{templateId}/duplicate` avec
    `{ name, asTemplate, date }`, puis l'éditeur de la copie.
- Sous 1280 px, les 2 colonnes tiennent (400 px + reste). À vérifier à
  1024 px.

## Séance en direct `/workouts/[id]/active` (variante A)

La page est déjà derrière un écran de chargement (« Chargement de la
séance… » jusqu'au `seed` hors-ligne), donc `useIsDesktop()` choisit la
mise en page sans flash.

- **Barre du haut** : le nom de la séance, une sous-ligne « En cours · durée ·
  N séries », les boutons Quitter et « Terminer la séance » (même
  `endSession`). Le bandeau hors-ligne ou synchro en attente reste sous la
  barre.
- **Gauche** (environ 250 px) : la liste des exercices, avec une pastille
  d'état (fait ✓, en cours, à faire), le nom sur une ligne et le compte
  `fait/prévu`. Un clic choisit l'exercice. Elle remplace les perles et les
  liens précédent/suivant.
- **Centre** : `SetLogger` avec `variant="desk"`.
  - En-tête : le nom en grand, puis la ligne PR · 1RM · Moy (le menu ⋯ reste).
  - Les séries faites et à venir, comme aujourd'hui.
  - La saisie n'est plus fixée en bas de l'écran : elle est en bas de la
    carte, dans le flux, avec des steppers poids et reps plus grands, les
    puces Dégressive, Unilatérale et Note, et Valider. Entrée valide la série.
    Le bouton contextuel (Suivant, Revenir à l'exo n, Terminer) reste à côté
    de Valider.
- **Droite** (environ 280 px) :
  - Carte Repos : un grand anneau et le temps restant, lus dans le store
    `restTimer`, avec −15 s, +15 s et Passer. Sans repos en cours, l'anneau
    est vide avec la durée réglée.
  - Carte « La dernière fois » : `lastTime` de l'exercice choisi.
  - Carte Progression : des barres de 1RM sur les dernières séances
    (`liftHistory`).
- **L'île dynamique sur PC** : sur cette page, ni perles ni repos dans l'île,
  puisque la page les montre déjà. Sur les autres pages, l'île affiche le repos
  comme avant.
- `SessionComplete` reste tel quel.

## Choix laissés au constructeur (mes décisions, à corriger si besoin)

- Lignes d'exercices proposés : muscle · équipement, plus « PR x kg » quand
  l'utilisateur a déjà pratiqué l'exercice, si c'est faisable avec une requête
  légère côté serveur. Sinon, sans le PR.
- La durée « En cours · 32 min » part du premier `createdAt` des séries
  locales. Avant la première série, on n'affiche pas de durée.
- Entrée valide seulement quand le focus n'est pas dans le champ Note.

## Révision du 2026-12-08 : création en une seule page

Après essai, l'utilisateur veut une création PC aussi simple que sur
téléphone, sans être envoyé de page en page (« différentes pages à différents
endroits, c'est trop complexe »). `/workouts/new` sur PC :

- À gauche, les champs du téléphone : nom, « Template réutilisable », date,
  et les choix « Par muscles » / « Par exercices ». Pas de « Depuis une
  séance type ». En dessous, la sélection (puces retirables), puis Créer.
- À droite, le panneau où l'on coche : les muscles puis leurs exercices, ou
  le catalogue avec une recherche. La sélection est gardée d'un mode à
  l'autre, dans l'ordre des clics.
- Créer crée la séance, ajoute la sélection (50 au plus), puis ouvre
  l'éditeur. Sans sélection, la séance est créée vide.
