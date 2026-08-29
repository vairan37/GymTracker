export const BODY_PART_LABELS: Record<string, string> = {
  back: "Dos",
  cardio: "Cardio",
  chest: "Pectoraux",
  "lower arms": "Avant-bras",
  "lower legs": "Mollets",
  neck: "Cou",
  shoulders: "Épaules",
  "upper arms": "Bras",
  "upper legs": "Cuisses",
  waist: "Abdominaux",
};

export function bodyPartLabel(bodyPart: string): string {
  return BODY_PART_LABELS[bodyPart] ?? bodyPart;
}
