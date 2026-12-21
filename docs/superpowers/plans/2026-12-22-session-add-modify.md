# Ajouter / Modifier un exercice en séance — plan d'implémentation

> **Pour les agents :** sous-skill requis : superpowers:executing-plans (exécution native choisie : l'utilisateur a dit « code »). Les étapes utilisent des cases à cocher (`- [ ]`).

**Objectif :** deux actions séparées dans le menu ⋯ d'un exercice en séance, Ajouter et Modifier, qui marchent hors ligne. Le sélecteur s'appuie sur un catalogue local quand il n'y a pas de réseau.

**Architecture :** les écritures se font en local (Dexie et outbox) avec les ops de synchro existantes (`workoutExercise.put`, `setLog.delete`). Un catalogue allégé est récupéré par `GET /api/exercises/catalog`, stocké dans une table Dexie `catalog`, puis cherché en local hors ligne avec les mêmes filtres que le serveur.

**Stack :** Next 16, Dexie, fake-indexeddb et vitest, Prisma/libSQL (`createTestDb`), Playwright pour le contrôle de bout en bout.

**Spec :** `docs/superpowers/specs/2026-12-22-session-add-modify-design.md`

## Contraintes globales
- Aucune série perdue sans « Oui » explicite à l'écrasement dans Modifier.
- Ne jamais toucher un template (`isTemplate`).
- Un exercice ajouté a 3 séries normales et s'insère juste après l'exercice affiché.
- Texte de la confirmation : « Les N série(s) faite(s) sur X seront effacée(s). Continuer ? », boutons « Oui, modifier » / « Non ».
- Catalogue rafraîchi après une synchro réussie s'il est vide ou plus vieux que 24 h. Vidé lors d'un changement de compte.
- Hors ligne : pas de marketplace, pas de création rapide, mention « Hors ligne : catalogue local ».

## Points à surveiller
1. Ajouter ou Modifier pendant qu'une synchro est en cours : les ops restent en file et partent à la synchro suivante (testé dans la tâche 4 : outbox).
2. Modifier un exercice dont des séries sont encore en attente d'envoi : elles disparaissent du téléphone et de l'outbox, et un `setLog.delete` est envoyé (tâche 4).
3. Le catalogue n'a jamais été chargé (première ouverture hors ligne) : le sélecteur montre au moins les exercices déjà sur l'appareil (`localDb.exercises`) (tâche 3).
4. Un exercice déjà dans la séance n'est pas proposé, hors ligne comme en ligne (tâche 5, `excludeIds`).
5. Une recherche hors ligne en minuscules ou majuscules, ou sur une partie du nom, trouve l'exercice comme le `contains` du serveur (tâche 3).

---

### Tâche 1 : route catalogue (serveur)
**Fichiers :** créer `src/lib/server/catalog.ts`, `src/lib/server/catalog.test.ts`, `src/app/api/exercises/catalog/route.ts`.
**Produit :** `catalogExercises(prisma, userId): Promise<CatalogExercise[]>` ; `CatalogExercise = SyncedExercise & { isCustom: boolean }` (type dans `src/lib/sync/protocol.ts`).
- [ ] Test : renvoie les exercices du catalogue et les perso de l'utilisateur, pas ceux d'un autre utilisateur ni les perso supprimés (`deletedAt`), avec `secondaryMuscles` en tableau et `isCustom` correct.
- [ ] Implémentation : `visibleExercises(userId)` combiné à `secondaryMusclesOf`, tri par nom.
- [ ] Route GET : 401 sans session, `{ exercises }` sinon.
- [ ] Tests au vert, puis commit.

### Tâche 2 : filtres du sélecteur côté client
**Fichiers :** modifier `src/lib/pickerFilters.ts`, `src/lib/server/pickerFilters.test.ts`.
**Produit :** `matchesPickerFilters(e: { target: string; bodyPart: string; equipment: string }, f: PickerFilters): boolean`.
- [ ] Test de parité dans `pickerFilters.test.ts` : pour chaque combinaison déjà testée, `rows.filter(matchesPickerFilters)` donne les mêmes noms que `exerciseFilterWhere`.
- [ ] Implémentation, avec la même logique que `exerciseFilterWhere` (zone = cibles des groupes, ou partie du corps pour une cible inconnue ; « autres » = équipement non listé).
- [ ] Tests au vert, puis commit.

### Tâche 3 : catalogue local (Dexie)
**Fichiers :** modifier `src/lib/offline/db.ts` (version 7 : `catalog: "id"`, meta `catalogFetchedAt: string`), `src/lib/offline/sync.ts` (appel après une synchro réussie, `clearLocalData` vide aussi `catalog`) ; créer `src/lib/offline/catalog.ts` et `catalog.test.ts`.
**Produit :**
- `refreshCatalog(now?: number): Promise<void>` : ne fait rien si la dernière récupération date de moins de 24 h. Sinon, fetch `/api/exercises/catalog` puis remplace la table, sans bruit en cas d'erreur.
- `searchLocalCatalog(q: string, f: PickerFilters, limit: number): Promise<ExerciseSummary[]>` : `catalog`, ou `localDb.exercises` si `catalog` est vide. Recherche insensible à la casse sur une partie du nom, tri par nom.
- `catalogExerciseById(id): Promise<LocalExercise | undefined>`.
- [ ] Tests : recherche insensible à la casse et partielle ; filtres appliqués ; repli sur `localDb.exercises` quand le catalogue est vide ; `refreshCatalog` ne refait pas de fetch avant 24 h et le refait après.
- [ ] Implémentation, tests au vert, puis commit.

### Tâche 4 : écritures locales Ajouter et Modifier
**Fichiers :** modifier `src/lib/offline/writes.ts` (et `tables()` avec `localDb.exercises`), `src/lib/offline/sync.test.ts`.
**Produit :**
- `addSessionExercise(workoutId: string, afterWorkoutExerciseId: string, exercise: LocalExercise): Promise<string>` : renvoie l'id du nouveau `WorkoutExercise`.
- `changeSessionExercise(workoutExerciseId: string, exercise: LocalExercise): Promise<void>`.
- Les deux refusent un template (ils lèvent une erreur) et font un `put` de la fiche dans `localDb.exercises`.
- [ ] Tests :
  - Ajouter après l'exercice d'ordre 0, dans une séance de 2 : le nouvel exercice a l'ordre 1, l'ancien d'ordre 1 passe à 2, `plannedSets` vaut 3 et le type est normal. L'outbox contient `workoutExercise:<new>` et `workoutExercise:<décalé>`.
  - Modifier : `exerciseId` change, `plannedSets` et le type de séries sont conservés, les séries locales disparaissent, l'outbox contient un `setLog:<id>` de type `setLog.delete` et le `workoutExercise:<id>`.
  - Un template est refusé.
- [ ] Implémentation, tests au vert, puis commit.

### Tâche 5 : sélecteur hors ligne
**Fichiers :** modifier `src/components/workouts/ExercisePicker.tsx`, `src/components/workouts/MarketplacePick.tsx` (pas de recherche marketplace hors ligne).
- [ ] Hors ligne (`isEffectivelyOffline()`), ou si le fetch échoue : résultats tirés de `searchLocalCatalog(q, filters, pickerLimit(q))`, mention « Hors ligne : catalogue local », pas de `QuickCreateRow`, pas de section marketplace.
- [ ] tsc et lint au vert, puis commit.

### Tâche 6 : interface Ajouter / Modifier et nettoyage
**Fichiers :** renommer `src/components/session/ReplaceExercise.tsx` en `ChangeExercise.tsx` ; créer `src/components/session/AddExercise.tsx` ; modifier `src/components/session/SetLogger.tsx` (menu : « Ajouter un exercice », « Modifier l'exercice ») et `src/components/session/ActiveSession.tsx` (`onReplaced` devient `onShow(workoutExerciseId)` : bascule locale sans `syncNow`) ; supprimer `src/app/api/workout-exercises/[id]/replace/route.ts`.
- [ ] ChangeExercise : sélecteur filtré sur la zone ; avec des séries faites, l'AlertDialog de confirmation, puis `changeSessionExercise`, puis le toast « Modifié : X ».
- [ ] AddExercise : sélecteur sans filtre, puis `addSessionExercise`, le toast « X ajouté » et la bascule sur le nouvel exercice.
- [ ] Ajouter une séance qui contient l'exercice (`localDb.exercises`) : la fiche vient de `catalogExerciseById` ou de l'`ExerciseSummary`, avec `gifUrl` vide à défaut.
- [ ] Tous les tests, tsc et lint au vert, puis commit.

### Tâche 7 : contrôle de bout en bout et changelog
- [ ] Playwright (iPhone 13, compte de test) : séance en cours, mode hors ligne (`context.setOffline(true)`), Ajouter un exercice trouvé dans le catalogue local, Modifier un exercice avec séries puis confirmer, retour du réseau, attendre la synchro, puis vérifier dans `dev.db` (sqlite3) le nouvel exercice, le changement et les séries supprimées.
- [ ] Ajouter la nouveauté à la prochaine entrée de changelog seulement quand l'utilisateur prépare la release (pas maintenant).
- [ ] Merge `--no-ff` dans dev, sans push.
