import { BY_BODY_PART, EQUIPMENT_GROUPS, MUSCLE_GROUPS, MUSCLE_ZONES, muscleGroup, type EquipmentGroupKey, type MuscleZone } from "@/lib/stats";

/** The exercise picker's filters: zones and equipment groups, several of each allowed (empty = all). */
export type PickerFilters = { zones: MuscleZone[]; equipment: EquipmentGroupKey[] };

export const NO_FILTERS: PickerFilters = { zones: [], equipment: [] };

export const PICKER_ZONES = MUSCLE_ZONES;
export const PICKER_EQUIPMENT = EQUIPMENT_GROUPS.map(({ key, label }) => ({ key, label }));

const ZONE_KEYS = new Set<string>(MUSCLE_ZONES.map((z) => z.key));
const EQUIPMENT_KEYS = new Set<string>(EQUIPMENT_GROUPS.map((g) => g.key));

function list(value: string | null): string[] {
  return value ? value.split(",").filter(Boolean) : [];
}

/** `?zone=bras,pecs&equip=poulie`, unknown values dropped. */
export function parsePickerFilters(params: URLSearchParams): PickerFilters {
  return {
    zones: list(params.get("zone")).filter((z): z is MuscleZone => ZONE_KEYS.has(z)),
    equipment: list(params.get("equip")).filter((e): e is EquipmentGroupKey => EQUIPMENT_KEYS.has(e)),
  };
}

export function pickerFilterParams(f: PickerFilters): Record<string, string> {
  return {
    ...(f.zones.length ? { zone: f.zones.join(",") } : {}),
    ...(f.equipment.length ? { equip: f.equipment.join(",") } : {}),
  };
}

export function hasFilters(f: PickerFilters): boolean {
  return f.zones.length > 0 || f.equipment.length > 0;
}

export function toggle<T>(values: readonly T[], value: T): T[] {
  return values.includes(value) ? values.filter((v) => v !== value) : [...values, value];
}

const ALL_TARGETS = new Set<string>(MUSCLE_GROUPS.flatMap((g) => [...g.targets]));
const LISTED_EQUIPMENT = new Set<string>(
  EQUIPMENT_GROUPS.filter((g) => g.key !== "autres").flatMap((g) => [...g.equipments])
);

/**
 * The picker's filters on one exercise, on the device (the offline picker).
 * Same rules as the server's `exerciseFilterWhere`: a zone is its groups'
 * targets, or the body part's zone for a target no group lists; « Autres »
 * also takes any equipment no other group lists.
 */
export function matchesPickerFilters(
  e: { target: string; bodyPart: string; equipment: string },
  f: PickerFilters
): boolean {
  if (f.zones.length) {
    const inZone = ALL_TARGETS.has(e.target)
      ? MUSCLE_GROUPS.some((g) => f.zones.includes(g.zone) && (g.targets as readonly string[]).includes(e.target))
      : Object.hasOwn(BY_BODY_PART, e.bodyPart) && f.zones.includes(muscleGroup(BY_BODY_PART[e.bodyPart]).zone);
    if (!inZone) return false;
  }
  if (f.equipment.length) {
    const inGroup = EQUIPMENT_GROUPS.some(
      (g) => g.key !== "autres" && f.equipment.includes(g.key) && (g.equipments as readonly string[]).includes(e.equipment)
    );
    const other = f.equipment.includes("autres") && !LISTED_EQUIPMENT.has(e.equipment);
    if (!inGroup && !other) return false;
  }
  return true;
}
