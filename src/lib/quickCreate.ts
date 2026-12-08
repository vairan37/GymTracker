import { MUSCLE_GROUPS, type EquipmentGroupKey, type MuscleSlug } from "@/lib/stats";
import type { PickerFilters } from "@/lib/pickerFilters";

export type QuickCreateDraft = { name: string; muscleGroup: MuscleSlug | null; equipment: EquipmentGroupKey | null };

/**
 * The picker's « Créer » form, filled from what the user was looking for:
 * the search as name, and the filters when they point at one choice (a zone
 * holding a single muscle group, one equipment).
 */
export function quickCreateDefaults(q: string, filters: PickerFilters): QuickCreateDraft {
  const groups = filters.zones.length === 1 ? MUSCLE_GROUPS.filter((g) => g.zone === filters.zones[0]) : [];
  return {
    name: q.trim(),
    muscleGroup: groups.length === 1 ? groups[0].slug : null,
    equipment: filters.equipment.length === 1 ? filters.equipment[0] : null,
  };
}
