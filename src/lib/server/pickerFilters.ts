import type { Prisma } from "@/generated/prisma";
import { BY_BODY_PART, EQUIPMENT_GROUPS, MUSCLE_GROUPS, muscleGroup } from "@/lib/stats";
import type { PickerFilters } from "@/lib/pickerFilters";

const ALL_TARGETS = MUSCLE_GROUPS.flatMap((g) => [...g.targets]);
const LISTED_EQUIPMENT = EQUIPMENT_GROUPS.filter((g) => g.key !== "autres").flatMap((g) => [...g.equipments]);

/**
 * The picker's filters on catalogue rows (`Exercise`), as `AND` parts. A
 * zone is its groups' targets, or — for a target no group lists — the
 * exercise's body part, as `zoneOfExercise` does. « Autres » also takes any
 * equipment no other group lists (a custom exercise's "other").
 */
export function exerciseFilterWhere(f: PickerFilters): Prisma.ExerciseWhereInput[] {
  const parts: Prisma.ExerciseWhereInput[] = [];
  if (f.zones.length) {
    const targets = MUSCLE_GROUPS.filter((g) => f.zones.includes(g.zone)).flatMap((g) => [...g.targets]);
    const bodyParts = Object.entries(BY_BODY_PART)
      .filter(([, slug]) => f.zones.includes(muscleGroup(slug).zone))
      .map(([bodyPart]) => bodyPart);
    parts.push({
      OR: [{ target: { in: targets } }, { target: { notIn: ALL_TARGETS }, bodyPart: { in: bodyParts } }],
    });
  }
  if (f.equipment.length) {
    const listed = EQUIPMENT_GROUPS.filter((g) => g.key !== "autres" && f.equipment.includes(g.key)).flatMap((g) => [
      ...g.equipments,
    ]);
    const or: Prisma.ExerciseWhereInput[] = [{ equipment: { in: listed } }];
    if (f.equipment.includes("autres")) or.push({ equipment: { notIn: LISTED_EQUIPMENT } });
    parts.push({ OR: or });
  }
  return parts;
}

/** The same filters on a marketplace exercise (`CustomExercise`, which stores the group keys). */
export function customFilterWhere(f: PickerFilters): Prisma.CustomExerciseWhereInput {
  return {
    ...(f.zones.length
      ? { muscleGroup: { in: MUSCLE_GROUPS.filter((g) => f.zones.includes(g.zone)).map((g) => g.slug) } }
      : {}),
    ...(f.equipment.length ? { equipment: { in: f.equipment } } : {}),
  };
}
