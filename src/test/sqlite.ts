import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { PrismaLibSQL } from "@prisma/adapter-libsql";
import { PrismaClient } from "@/generated/prisma";
import { applyMigrations } from "../../scripts/lib/migrations";

export { applyMigration } from "../../scripts/lib/migrations";

/**
 * A throwaway SQLite file built from the versioned migrations — the same SQL
 * that runs on Turso — so tests exercise the real schema and constraints.
 * `upTo` stops before the named migration (to seed pre-migration data).
 */
export async function createTestDb({ upTo }: { upTo?: string } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "gymtracker-test-"));
  const url = `file:${join(dir, "test.db")}`;
  const client = createClient({ url });
  await applyMigrations(client, { upTo });
  const prisma = new PrismaClient({ adapter: new PrismaLibSQL({ url }) });
  return {
    client,
    prisma,
    async cleanup() {
      await prisma.$disconnect();
      client.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

/** Minimal user → workout → workoutExercise chain to hang set logs on. */
export async function seedWorkoutExercise(prisma: PrismaClient, userId = "user-1") {
  await prisma.user.upsert({
    where: { id: userId },
    create: { id: userId, email: `${userId}@test.local`, passwordHash: "x" },
    update: {},
  });
  await prisma.exercise.upsert({
    where: { id: "ex-1" },
    create: {
      id: "ex-1",
      name: "Développé couché",
      category: "strength",
      bodyPart: "chest",
      equipment: "barbell",
      target: "pectorals",
      muscleGroup: "chest",
      secondaryMuscles: [],
      instructionsFr: "",
      instructionStepsFr: [],
      image: "",
      gifUrl: "",
      attribution: "",
    },
    update: {},
  });
  const workout = await prisma.workout.create({ data: { userId, name: "Push" } });
  return prisma.workoutExercise.create({
    data: { workoutId: workout.id, userId, exerciseId: "ex-1", order: 0, plannedSets: 3 },
  });
}
