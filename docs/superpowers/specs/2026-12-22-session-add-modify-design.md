# Ajouter / Modifier un exercice en séance (hors ligne d'abord)

Date : 2026-12-22. Statut : conception, en attente de validation.

## Intention

En séance, le menu ⋯ d'un exercice n'offre qu'une action, « Remplacer l'exercice ».
Quand des séries sont déjà faites, une boîte de dialogue demande « Garder les séries
faites » ou « Écraser ». Avec « Garder », l'ancien exercice s'arrête à ses séries faites et
le nouveau est inséré après lui : c'est un « ajouter + modifier » déguisé, ce qui est
déroutant. L'utilisateur veut **une action par bouton** :

- **Ajouter un exercice** : insère un nouvel exercice, ne touche à rien d'autre.
- **Modifier l'exercice** : change l'exercice sur place.

Les deux doivent **marcher sans connexion** (en salle) et se synchroniser ensuite.

## Objectifs

- Deux entrées séparées dans le menu ⋯ : « Ajouter un exercice » et « Modifier l'exercice ».
- La boîte « Garder / Écraser » disparaît.
- Modifier, quand des séries sont faites : confirmation « Les N séries faites sur X seront
  effacées. Continuer ? », avec Oui / Non. Sans série, aucune question.
- Les deux actions marchent hors ligne : écriture locale (Dexie), puis synchro.
- Le sélecteur d'exercices trouve tout le catalogue et les exercices perso, même hors ligne.

## Non-objectifs

- **« Revenir à la séance type »** : reporté. La question de ce qu'on garde (exercices avec
  séries ou retour exact) reste ouverte.
- Le marketplace et la création rapide d'un exercice perso dans le sélecteur restent
  en ligne seulement.
- Pas de GIF hors ligne pour un exercice jamais ouvert : une vignette par défaut le remplace.
- Les templates ne bougent pas.

## Anti-objectifs

- Perdre une série saisie sans que l'utilisateur ait dit « Oui » à l'écrasement.
- Toucher au template d'origine.
- Réintroduire un choix « garder l'ancien exercice » dans Modifier.

## Approches envisagées

**Où s'écrivent Ajouter et Modifier**
1. Par le serveur (routes API), comme le remplacement actuel : rapide, mais exige le réseau.
2. **En local d'abord (choisi)**, comme `startSessionFrom` : Dexie et la file de synchro.
   Le serveur sait déjà appliquer `workoutExercise.put` (création ou changement d'exercice)
   et `setLog.delete`. L'utilisateur l'a demandé explicitement : « que ça fonctionne bien sans
   connexion, quitte à ce que ce soit synchronisé après ».

**Comment le sélecteur trouve les exercices hors ligne**
1. **Un catalogue allégé sur l'appareil (choisi)** : nom, zone, équipement, muscle et image
   de chaque exercice, recherche locale hors ligne.
2. Hors ligne, seulement les exercices déjà sur l'appareil (ceux des séances et les perso) :
   plus simple, mais impossible d'ajouter un exercice jamais fait. Écarté par l'utilisateur.

## Conception

### Menu ⋯ (SetLogger, téléphone et ordinateur)
- « Remplacer l'exercice » devient **« Modifier l'exercice »**.
- Nouvelle entrée **« Ajouter un exercice »**.
- Les deux ouvrent `ExercisePicker` : Modifier filtre d'abord sur la zone de l'exercice courant
  (comme aujourd'hui), Ajouter sans filtre. Les exercices déjà dans la séance ne sont pas proposés.

### Ajouter (écriture locale)
- Nouveau `addSessionExercise(workoutId, afterWorkoutExerciseId, exercise)` dans
  `src/lib/offline/writes.ts`.
- Insère un `WorkoutExercise` juste **après l'exercice affiché** et décale de 1 l'`order` des
  suivants. Chaque ligne touchée est mise en file (`workoutExercise.put`).
- Plan de séries par défaut : 3 séries normales, comme l'éditeur de template.
- Met la fiche de l'exercice dans `localDb.exercises` si elle n'y est pas, pour que la
  séance puisse l'afficher.
- La séance bascule sur le nouvel exercice.

### Modifier (écriture locale)
- Nouveau `changeSessionExercise(workoutExerciseId, exercise)`.
- Si des séries existent, `ReplaceExercise` (renommé, par exemple `ChangeExercise`) affiche
  d'abord la confirmation Oui / Non.
- Change `exerciseId` sur place et garde le plan de séries. Supprime en local les séries de
  cet exercice et met en file un `setLog.delete` par série, puis le `workoutExercise.put`.
- Même mise à jour de `localDb.exercises` que pour Ajouter.

### Catalogue allégé
- Nouvelle route `GET /api/exercises/catalog` : tous les exercices visibles (catalogue et
  perso), champs allégés (`id, name, category, bodyPart, equipment, target, image`,
  `secondaryMuscles`, `isCustom`).
- Nouvelle table Dexie `catalog` (nouvelle version du schéma), remplie après une synchro
  réussie quand elle est vide ou date de plus de 24 h, et vidée à la déconnexion comme les
  autres tables.
- Les filtres zone et équipement passent en version client (même logique que
  `exerciseFilterWhere`, sur la base de `zoneOfExercise`), avec des tests qui vérifient
  qu'ils donnent les mêmes résultats.

### Sélecteur
- En ligne : comportement actuel (`/api/exercises` et marketplace).
- Hors ligne (`isEffectivelyOffline()`) ou si la requête échoue : recherche dans `catalog`,
  sans section marketplace et sans création rapide. Une petite mention « Hors ligne :
  catalogue local » s'affiche.

### Nettoyage
- La route `POST /api/workout-exercises/[id]/replace` et son mode `keep` ne servent plus :
  ils sont supprimés.

## Laissé à l'implémenteur
- Le nom exact des fonctions et des composants.
- Le texte précis de la mention hors ligne.
- Le recalcul de `lastSetAt` côté serveur après un `setLog.delete` (vérifier que
  `applySetLogSync` le fait déjà, sinon l'ajouter).

## Tests
- Unitaires : `addSessionExercise` (ordre décalé, ops en file, fiche ajoutée),
  `changeSessionExercise` (séries supprimées et ops `setLog.delete`, plan conservé), filtres
  client = filtres serveur sur un échantillon du catalogue, route catalog.
- Bout en bout (Playwright, hors ligne simulé) : Ajouter puis Modifier en mode avion,
  retour du réseau, vérification que le serveur a bien reçu les changements.
