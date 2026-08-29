export type ExerciseSummary = {
  id: string;
  name: string;
  category: string;
  bodyPart: string;
  equipment: string;
  target: string;
  image: string;
};

export type ExerciseDetail = ExerciseSummary & {
  muscleGroup: string;
  secondaryMuscles: string[];
  instructionsFr: string;
  instructionStepsFr: string[];
  gifUrl: string;
  attribution: string;
};
