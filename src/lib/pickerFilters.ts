import { EQUIPMENT_GROUPS, MUSCLE_ZONES, type EquipmentGroupKey, type MuscleZone } from "@/lib/stats";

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
