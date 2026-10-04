import "./lib/load-env";
import { PrismaClient } from "../src/generated/prisma";
import { PrismaLibSQL } from "@prisma/adapter-libsql";
import { describeDatabaseUrl } from "./lib/env";
import { readExercises, toExerciseData } from "./lib/exercises";

const adapter = new PrismaLibSQL({
  url: process.env.DATABASE_URL!,
  authToken: process.env.DATABASE_AUTH_TOKEN,
});
const prisma = new PrismaClient({ adapter });

async function main() {
  const exercises = await readExercises();

  console.log(`Base : ${describeDatabaseUrl(process.env.DATABASE_URL)}`);
  console.log(`Importing ${exercises.length} exercises...`);

  let imported = 0;
  for (const ex of exercises) {
    const data = toExerciseData(ex);
    await prisma.exercise.upsert({
      where: { id: ex.id },
      create: { id: ex.id, ...data },
      update: data,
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
