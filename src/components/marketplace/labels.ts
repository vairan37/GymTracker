import { MUSCLE_GROUP_OPTIONS, EQUIPMENT_OPTIONS } from "@/lib/customExercises";

const MUSCLE = new Map(MUSCLE_GROUP_OPTIONS.map((o) => [o.value as string, o.label]));
const EQUIPMENT = new Map(EQUIPMENT_OPTIONS.map((o) => [o.value as string, o.label]));

/** « Quadriceps · Machine » for a marketplace card. */
export function groupLine(muscleGroup: string, equipment: string): string {
  return `${MUSCLE.get(muscleGroup) ?? muscleGroup} · ${EQUIPMENT.get(equipment) ?? equipment}`;
}

export function addsLabel(adds: number): string {
  return adds === 1 ? "1 ajout" : `${adds} ajouts`;
}
