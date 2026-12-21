# Revenir à la séance type

Date : 2026-12-22. Statut : choix de l'utilisateur, « 1 » (retour exact avec confirmation). Petit changement : la conception et le plan sont dans ce document.

## Intention
On peut maintenant ajouter, modifier et retirer des exercices en séance. Il faut donc pouvoir revenir à la séance type (le template d'où la séance a été lancée, `sourceId`) quand elle a été modifiée. Pour l'utilisateur, c'est « obligatoire si on peut ajouter et supprimer ».

## Conception
- Retour **exact** à la version **actuelle** du template.
- Un exercice du template encore présent dans la séance (même `exerciseId`, pris dans l'ordre) est **gardé avec ses séries**. Il reprend l'ordre et le plan de séries du template.
- Les exercices de la séance absents du template sont supprimés avec leurs séries. Les exercices du template absents de la séance sont recréés, vides, avec le plan du template.
- Le menu ⋯ affiche « Revenir à la séance type » seulement si la séance diffère du template (ordre, exercices ou plan de séries) et si le template existe encore sur l'appareil.
- Si des séries vont être effacées, une confirmation s'affiche : « N série(s) faite(s) sur des exercices ajoutés ou modifiés sera/seront effacée(s). Continuer ? », avec « Oui, revenir » et « Non ». Sinon, le retour est immédiat. Toast : « Séance remise par défaut ».
- Tout se fait hors ligne (écriture locale et ops de synchro existantes).

## Approches
- Retour exact avec confirmation (**choisi par l'utilisateur**).
- Garder tout exercice qui a des séries : écarté, la séance ne serait pas vraiment « par défaut ».

## Plan
1. Fonction pure `planTemplateReset(session, template)` dans `src/lib/sessionReset.ts` : `{ changed, keep: {id, order, plan}[], remove: string[], create: {exerciseId, order, plan}[] }`. Tests : séance identique → `changed` faux ; exemple ajouté, modifié, retiré ; ordre changé ; plan changé ; exercice en double dans le template.
2. `resetSessionToTemplate(workoutId)` dans `writes.ts`, avec ses tests (lignes et outbox, séries gardées sur les exercices conservés).
3. Hook UI `useResetToTemplate(workoutId)` (useLiveQuery : `changed` et séries perdues) avec le dialogue, et l'entrée de menu dans SetLogger.
4. Vérification Playwright hors ligne, puis merge dans dev sans push.
