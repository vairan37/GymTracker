/**
 * The one table folding the catalog's ~28 equipment values into the few
 * categories the stats show. Order is fixed so each category keeps its
 * chart color whatever the period; "autres" is the catch-all, including any
 * value a catalog update adds.
 */
export const EQUIPMENT_GROUPS = [
  { key: "barre", label: "Barre", equipments: ["barbell", "ez barbell", "olympic barbell", "trap bar"] },
  { key: "halteres", label: "Haltères", equipments: ["dumbbell", "kettlebell"] },
  {
    key: "machine",
    label: "Machine",
    equipments: [
      "leverage machine",
      "smith machine",
      "sled machine",
      "assisted",
      "skierg machine",
      "elliptical machine",
      "stepmill machine",
      "stationary bike",
      "upper body ergometer",
    ],
  },
  { key: "poulie", label: "Poulie", equipments: ["cable"] },
  // "weighted" is a bodyweight move with added load (weighted pull-up, dip).
  { key: "poids-du-corps", label: "Poids du corps", equipments: ["body weight", "weighted"] },
  {
    key: "autres",
    label: "Autres",
    equipments: ["band", "resistance band", "stability ball", "medicine ball", "bosu ball", "rope", "roller", "wheel roller", "hammer", "tire"],
  },
] as const;

export type EquipmentGroupKey = (typeof EQUIPMENT_GROUPS)[number]["key"];

const BY_EQUIPMENT = new Map<string, EquipmentGroupKey>(
  EQUIPMENT_GROUPS.flatMap((g) => g.equipments.map((e) => [e, g.key] as const))
);

export function equipmentGroupOf(equipment: string): EquipmentGroupKey {
  return BY_EQUIPMENT.get(equipment.toLowerCase()) ?? "autres";
}
