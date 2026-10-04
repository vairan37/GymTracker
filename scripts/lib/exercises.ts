import { readFile } from "node:fs/promises";
import path from "node:path";

export type RawExercise = {
  id: string;
  name: string;
  category: string;
  body_part: string;
  equipment: string;
  target: string;
  muscle_group: string;
  secondary_muscles: string[];
  instructions: Record<string, string>;
  instruction_steps: Record<string, string[]>;
  image: string;
  gif_url: string;
  attribution: string;
};

export async function readExercises(): Promise<RawExercise[]> {
  const raw = await readFile(path.join(process.cwd(), "data", "exercises.json"), "utf-8");
  return JSON.parse(raw);
}

// The dataset ships paths like "images/0001-xxx.jpg"; the files are copied
// into public/media/{images,videos}, so we rewrite to the public URL.
function toPublicPath(datasetPath: string): string {
  return `/media/${datasetPath}`;
}

/** Exercise row fields (everything but the id) from a dataset entry. */
export function toExerciseData(ex: RawExercise) {
  return {
    name: ex.name,
    category: ex.category,
    bodyPart: ex.body_part,
    equipment: ex.equipment,
    target: ex.target,
    muscleGroup: ex.muscle_group,
    secondaryMuscles: ex.secondary_muscles,
    instructionsFr: ex.instructions.fr,
    instructionStepsFr: ex.instruction_steps.fr,
    image: toPublicPath(ex.image),
    gifUrl: toPublicPath(ex.gif_url),
    attribution: ex.attribution,
  };
}
