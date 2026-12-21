/*
 * Convention: `interface` for data contracts (what the API sends and
 * receives, what is stored on the device, domain entities), extended with
 * `extends`; `type` for unions, aliases and shapes derived from another one
 * (Omit, Pick, Partial, z.infer), component props and chart rows.
 */

export interface ExerciseSummary {
  id: string;
  name: string;
  category: string;
  bodyPart: string;
  equipment: string;
  target: string;
  /** Empty when there is no image: show ExerciseImage's placeholder. */
  image: string;
  /** The user's own exercise (CustomExercise), not the catalogue. */
  isCustom?: boolean;
  /** Added from the marketplace (tag « Market » instead of « Perso »). */
  fromMarket?: boolean;
  /** Muscles also worked, when known (the editor's summary counts them for half). */
  secondaryMuscles?: string[];
}

export interface ExerciseDetail extends ExerciseSummary {
  muscleGroup: string;
  secondaryMuscles: string[];
  instructionsFr: string;
  instructionStepsFr: string[];
  gifUrl: string;
  attribution: string;
}
