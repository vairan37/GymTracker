/**
 * The one list of muscle groups the stats use: radar, ranking and the
 * /stats/muscles/[muscle] URLs all read it. An exercise belongs to exactly
 * one group, picked from its PRIMARY muscle (`Exercise.target`); secondary
 * muscles are ignored, so a set is never counted twice.
 *
 * `zone` folds groups into fewer axes for charts where a dozen labels would
 * not fit (the radar on a phone).
 */
export const MUSCLE_GROUPS = [
  { slug: "pectoraux", label: "Pectoraux", zone: "pecs", targets: ["pectorals", "serratus anterior"] },
  { slug: "dos", label: "Dos", zone: "dos", targets: ["lats", "upper back", "traps", "spine", "levator scapulae"] },
  { slug: "epaules", label: "Épaules", zone: "epaules", targets: ["delts"] },
  { slug: "biceps", label: "Biceps", zone: "bras", targets: ["biceps"] },
  { slug: "triceps", label: "Triceps", zone: "bras", targets: ["triceps"] },
  { slug: "avant-bras", label: "Avant-bras", zone: "bras", targets: ["forearms"] },
  { slug: "abdos", label: "Abdos", zone: "abdos", targets: ["abs"] },
  { slug: "quadriceps", label: "Quadriceps", zone: "jambes", targets: ["quads", "adductors"] },
  { slug: "ischios", label: "Ischios", zone: "jambes", targets: ["hamstrings"] },
  { slug: "fessiers", label: "Fessiers", zone: "jambes", targets: ["glutes", "abductors"] },
  { slug: "mollets", label: "Mollets", zone: "jambes", targets: ["calves"] },
  { slug: "cardio", label: "Cardio", zone: "cardio", targets: ["cardiovascular system"] },
] as const;

export type MuscleSlug = (typeof MUSCLE_GROUPS)[number]["slug"];
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const MUSCLE_ZONES = [
  { key: "pecs", label: "Pecs" },
  { key: "dos", label: "Dos" },
  { key: "epaules", label: "Épaules" },
  { key: "bras", label: "Bras" },
  { key: "abdos", label: "Abdos" },
  { key: "jambes", label: "Jambes" },
  { key: "cardio", label: "Cardio" },
] as const;

export type MuscleZone = (typeof MUSCLE_ZONES)[number]["key"];

const BY_TARGET = new Map<string, MuscleSlug>(
  MUSCLE_GROUPS.flatMap((g) => g.targets.map((t) => [t, g.slug] as const))
);

/**
 * Fallback for a target missing from MUSCLE_GROUPS (a catalog update):
 * the exercise's body part still lands it in a sensible group.
 */
export const BY_BODY_PART: Record<string, MuscleSlug> = {
  chest: "pectoraux",
  back: "dos",
  neck: "dos",
  shoulders: "epaules",
  "upper arms": "biceps",
  "lower arms": "avant-bras",
  waist: "abdos",
  "upper legs": "quadriceps",
  "lower legs": "mollets",
  cardio: "cardio",
};

const BY_SLUG = new Map<string, MuscleGroup>(MUSCLE_GROUPS.map((g) => [g.slug, g]));

/**
 * The group of an exercise: its primary target, else its body part. An
 * exercise with neither known (no catalog entry has that) lands in "cardio",
 * the group with no load, so it never inflates a muscle's numbers.
 */
export function muscleGroupOf(exercise: { target: string; bodyPart: string }): MuscleSlug {
  return BY_TARGET.get(exercise.target) ?? BY_BODY_PART[exercise.bodyPart] ?? "cardio";
}

export function isMuscleSlug(value: string): value is MuscleSlug {
  return BY_SLUG.has(value);
}

export function muscleGroup(slug: MuscleSlug): MuscleGroup {
  return BY_SLUG.get(slug)!;
}

export function muscleLabel(slug: MuscleSlug): string {
  return muscleGroup(slug).label;
}

/**
 * Secondary muscles as the catalogue names them (`Exercise.secondaryMuscles`,
 * a free list, unlike `target`), folded into the same groups. Names that
 * fit no group (hip flexors, ankles, feet…) are left out.
 */
const SECONDARY_TO_GROUP: Record<string, MuscleSlug> = {
  chest: "pectoraux",
  "upper chest": "pectoraux",
  back: "dos",
  "upper back": "dos",
  "lower back": "dos",
  lats: "dos",
  "latissimus dorsi": "dos",
  rhomboids: "dos",
  trapezius: "dos",
  traps: "dos",
  sternocleidomastoid: "dos",
  shoulders: "epaules",
  deltoids: "epaules",
  "rear deltoids": "epaules",
  "rotator cuff": "epaules",
  biceps: "biceps",
  brachialis: "biceps",
  triceps: "triceps",
  forearms: "avant-bras",
  wrists: "avant-bras",
  "wrist flexors": "avant-bras",
  "wrist extensors": "avant-bras",
  hands: "avant-bras",
  "grip muscles": "avant-bras",
  core: "abdos",
  obliques: "abdos",
  abdominals: "abdos",
  "lower abs": "abdos",
  quadriceps: "quadriceps",
  "inner thighs": "quadriceps",
  groin: "quadriceps",
  hamstrings: "ischios",
  glutes: "fessiers",
  calves: "mollets",
  soleus: "mollets",
};

/** The group of a secondary muscle name, null when it fits none. */
export function secondaryGroupOf(name: string): MuscleSlug | null {
  return SECONDARY_TO_GROUP[name.toLowerCase()] ?? BY_TARGET.get(name.toLowerCase()) ?? null;
}
