import { readFile } from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "../src/generated/prisma";
import { PrismaLibSQL } from "@prisma/adapter-libsql";

const adapter = new PrismaLibSQL({
  url: process.env.DATABASE_URL!,
  authToken: process.env.DATABASE_AUTH_TOKEN,
});
const prisma = new PrismaClient({ adapter });

type RawExercise = {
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

// The dataset ships paths like "images/0001-xxx.jpg"; the files are copied
// into public/media/{images,videos}, so we rewrite to the public URL.
function toPublicPath(datasetPath: string): string {
  return `/media/${datasetPath}`;
}

async function main() {
  const filePath = path.join(process.cwd(), "data", "exercises.json");
  const raw = await readFile(filePath, "utf-8");
  const exercises: RawExercise[] = JSON.parse(raw);

  console.log(`Importing ${exercises.length} exercises...`);

  let imported = 0;
  for (const ex of exercises) {
    await prisma.exercise.upsert({
      where: { id: ex.id },
      create: {
        id: ex.id,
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
      },
      update: {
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
      },
    });
    imported++;
    if (imported % 200 === 0) {
      console.log(`  ${imported}/${exercises.length}`);
    }
  }

  console.log(`Done. Imported ${imported} exercises.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
