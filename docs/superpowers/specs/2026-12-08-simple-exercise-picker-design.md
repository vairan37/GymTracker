# Ajout d'exercices simplifié (2026-12-08)

**Pourquoi** : composer une séance passait par deux chemins (« Par muscles » →
page `/suggest`, « Par exercices » → sélecteur), sur 4 écrans. L'utilisateur
veut une seule recherche avec des filtres.

**Décidé avec l'utilisateur**
- Un seul sélecteur partout : champ de recherche + puces **Zone** (Pecs, Dos,
  Épaules, Bras, Abdos, Jambes, Cardio) et **Équipement** (Barre, Haltères,
  Machine, Poulie, Poids du corps, Autres), plusieurs par ligne.
- Mobile : plus de choix de mode à la création ; « Créer et ajouter des
  exercices » ouvre l'éditeur avec le sélecteur ouvert (`?add=1`). Éditeur :
  un seul bouton « + Ajouter un exercice ». Le sélecteur reste ouvert, l'exo
  ajouté passe en ✓ « Dans la séance ».
- Desktop : plus de « Composer » ni d'onglets, recherche + filtres.
- Les filtres s'appliquent aussi au market (sans texte, un filtre suffit).
- `/workouts/[id]/suggest` supprimée. Remplacer un exo en séance ouvre le
  sélecteur filtré sur la zone de l'exo.

**Approches écartées** : garder « Suggérer par muscles » comme filtre caché
(deux chemins restent) ; un select « Muscle » fin (12 groupes) — la zone suffit
et c'est déjà le vocabulaire de la bibliothèque.

**Technique** : `src/lib/pickerFilters.ts` (types, URL `zone=` / `equip=`),
`src/lib/server/pickerFilters.ts` (where Prisma : zone = cibles des groupes,
repli sur le body part pour une cible inconnue ; « Autres » attrape tout
équipement non listé). `/api/exercises` et `/api/marketplace` lisent ces
paramètres. `PickerFilterBar` partagé.
