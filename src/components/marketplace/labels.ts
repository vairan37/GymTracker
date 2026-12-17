import { MUSCLE_GROUP_OPTIONS, EQUIPMENT_OPTIONS } from "@/lib/customExercises";

// Keyed by plain string: the labels are looked up with stored column values.
const MUSCLE = new Map<string, string>(MUSCLE_GROUP_OPTIONS.map((o) => [o.value, o.label]));
const EQUIPMENT = new Map<string, string>(EQUIPMENT_OPTIONS.map((o) => [o.value, o.label]));

/** « Quadriceps · Machine » for a marketplace card. */
export function groupLine(muscleGroup: string, equipment: string): string {
  return `${MUSCLE.get(muscleGroup) ?? muscleGroup} · ${EQUIPMENT.get(equipment) ?? equipment}`;
}

export function addsLabel(adds: number): string {
  return adds === 1 ? "1 ajout" : `${adds} ajouts`;
}
