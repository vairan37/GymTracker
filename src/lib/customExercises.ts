/**
 * Shared by the creation form and the API: what a custom exercise is made
 * of, and how it maps onto the catalogue's columns.
 */
import { z } from "zod";
import { MUSCLE_GROUPS, type MuscleSlug } from "@/lib/stats/muscles";
import { EQUIPMENT_GROUPS, type EquipmentGroupKey } from "@/lib/stats/equipment";

/** Body part (catalogue column, used by filters and suggestions) for each muscle group. */
const BODY_PART: Record<MuscleSlug, string> = {
  pectoraux: "chest",
  dos: "back",
  epaules: "shoulders",
  biceps: "upper arms",
  triceps: "upper arms",
  "avant-bras": "lower arms",
  abdos: "waist",
  quadriceps: "upper legs",
  ischios: "upper legs",
  fessiers: "upper legs",
  mollets: "lower legs",
  cardio: "cardio",
};

/** Stored equipment for each choice: a catalogue value, so stats and the bodyweight default apply. */
export const EQUIPMENT_VALUE: Record<EquipmentGroupKey, string> = {
  barre: "barbell",
  halteres: "dumbbell",
  machine: "leverage machine",
  poulie: "cable",
  "poids-du-corps": "body weight",
  autres: "other",
};

const MUSCLE_SLUG_SET = new Set<string>(MUSCLE_GROUPS.map((g) => g.slug));
const EQUIPMENT_KEY_SET = new Set<string>(EQUIPMENT_GROUPS.map((g) => g.key));

/** Whether a string (search param, form field, stored column) is a muscle group slug. */
export function isMuscleSlug(value: string): value is MuscleSlug {
  return MUSCLE_SLUG_SET.has(value);
}

/** Whether a string (search param, form field, stored column) is an equipment choice. */
export function isEquipmentKey(value: string): value is EquipmentGroupKey {
  return EQUIPMENT_KEY_SET.has(value);
}

export const MUSCLE_GROUP_OPTIONS = MUSCLE_GROUPS.map((g) => ({ value: g.slug, label: g.label }));
export const EQUIPMENT_OPTIONS = EQUIPMENT_GROUPS.map((g) => ({ value: g.key, label: g.label }));

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const IMAGE_TYPES = ["image/gif", "image/png", "image/jpeg", "image/webp"] as const;

const slugs = MUSCLE_GROUPS.map((g) => g.slug) as [MuscleSlug, ...MuscleSlug[]];
const equipmentKeys = EQUIPMENT_GROUPS.map((g) => g.key) as [EquipmentGroupKey, ...EquipmentGroupKey[]];

export const customExerciseSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Le nom doit faire au moins 2 caractères.")
    .max(80, "Le nom doit faire 80 caractères au plus."),
  muscleGroup: z.enum(slugs, "Choisis un groupe musculaire."),
  equipment: z.enum(equipmentKeys, "Choisis un équipement."),
  instructions: z.string().trim().max(2000, "Les instructions doivent faire 2000 caractères au plus."),
  imageUrl: z
    .union([
      z.literal(""),
      z.url({ protocol: /^https?$/, error: "L'URL de l'image doit commencer par http:// ou https://." }),
    ])
    .transform((v) => v || null),
});

export type CustomExerciseInput = z.output<typeof customExerciseSchema>;

/** The catalogue columns of the Exercise row mirroring a custom exercise. */
export function toExerciseColumns(input: CustomExerciseInput, imageUrl: string | null) {
  const group = MUSCLE_GROUPS.find((g) => g.slug === input.muscleGroup)!;
  const bodyPart = BODY_PART[input.muscleGroup];
  return {
    name: input.name,
    category: bodyPart,
    bodyPart,
    equipment: EQUIPMENT_VALUE[input.equipment],
    target: group.targets[0],
    muscleGroup: group.targets[0],
    secondaryMuscles: [],
    instructionsFr: input.instructions,
    // One step per non-empty line, like the catalogue's numbered steps.
    instructionStepsFr: input.instructions
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean),
    image: imageUrl ?? "",
    gifUrl: imageUrl ?? "",
    attribution: "Exercice personnel",
  };
}
