# Retirer un exercice d'une séance en cours

Date : 2026-12-22. Statut : validé par l'utilisateur. Petit changement : la conception courte et le plan sont dans ce document.

## Intention
Aujourd'hui, pour enlever un exercice d'une séance en cours, il faut modifier la séance type ou terminer la séance avant la fin. L'utilisateur veut le faire directement depuis le menu ⋯ de l'exercice.

## Conception (validée)
- Le menu ⋯ contient « Ajouter un exercice », « Modifier l'exercice » et « Retirer de la séance » (en rouge).
- Sans série faite : l'exercice est retiré directement, avec le toast « X retiré ».
- Avec des séries : confirmation « Les N séries faites sur X seront effacées. Continuer ? » (« La série faite… sera effacée » au singulier), avec les boutons « Oui, retirer » et « Non ».
- Après le retrait, la séance montre l'exercice suivant, ou le précédent si c'était le dernier. L'`order` des suivants baisse de 1.
- S'il ne reste qu'un exercice, l'entrée est grisée.
- Le template n'est jamais touché. Tout marche hors ligne (écriture locale, puis synchro).

## Approches
- **Écriture locale (choisie)** : `workoutExercise.delete`, déjà géré par le serveur (il supprime les séries en cascade et pose un tombstone). C'est le même modèle qu'Ajouter et Modifier.
- Route serveur : écartée, parce qu'elle exige le réseau.
- Retrait sans confirmation, ou option « garder les séries » : écartés (perte de données ou confusion).

## Plan
1. `removeSessionExercise(workoutExerciseId): Promise<void>` dans `src/lib/offline/writes.ts`. Il refuse un template et refuse de retirer le dernier exercice (il lève une erreur). Il passe par `removeWorkoutExerciseLocally`, décale l'`order` des suivants (`workoutExercise.put`) et met en file `workoutExercise.delete`.
   Tests dans `sync.test.ts` : retrait du milieu (ordres 0,1,2 → 0,1 ; outbox avec delete et put des décalés ; séries locales parties, aussi celles qui attendaient d'être envoyées) ; template refusé ; dernier exercice refusé.
2. UI : `RemoveExercise` (AlertDialog) dans `src/components/session/`. Dans SetLogger, l'entrée de menu, grisée quand `sessionExerciseIds.length <= 1`. Dans ActiveSession, la sélection reste dans les bornes après le retrait.
3. Vérification Playwright : retirer un exercice avec une série hors ligne, revenir en ligne, contrôler `dev.db`.
