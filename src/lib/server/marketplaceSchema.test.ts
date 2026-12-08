import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "@/test/sqlite";

let db: Awaited<ReturnType<typeof createTestDb>>;

async function customExercise(id: string, ownerId: string, sourceId?: string) {
  await db.prisma.exercise.create({
    data: {
      id: `custom_${id}`, name: id, category: "back", bodyPart: "back", equipment: "body weight", target: "lats",
      muscleGroup: "lats", secondaryMuscles: [], instructionsFr: "", instructionStepsFr: [], image: "", gifUrl: "",
      attribution: "", ownerId,
      custom: {
        create: { id, ownerId, name: id, muscleGroup: "lats", equipment: "poids-du-corps", instructions: "", sourceId },
      },
    },
  });
}

beforeEach(async () => {
  db = await createTestDb();
  for (const u of ["author", "me", "other"]) {
    await db.prisma.user.create({ data: { id: u, email: `${u}@t`, passwordHash: "x" } });
  }
  await customExercise("src", "author");
  await db.prisma.customExercise.update({ where: { id: "src" }, data: { publishedAt: new Date() } });
});
afterEach(() => db.cleanup());

describe("marketplace schema", () => {
  it("deleting the source exercise detaches its copies", async () => {
    await customExercise("copy", "me", "src");
    await db.prisma.exercise.delete({ where: { id: "custom_src" } });
    const copy = await db.prisma.customExercise.findUniqueOrThrow({ where: { id: "copy" } });
    expect(copy.sourceId).toBeNull();
  });

  it("deleting the author's account keeps the copies of others", async () => {
    await customExercise("copy", "me", "src");
    await db.prisma.user.delete({ where: { id: "author" } });
    const copy = await db.prisma.customExercise.findUniqueOrThrow({ where: { id: "copy" } });
    expect(copy.sourceId).toBeNull();
  });

  it("deleting a user removes their reports and the reports on their exercises", async () => {
    await customExercise("mine", "me");
    await db.prisma.exerciseReport.create({ data: { customExerciseId: "src", reporterId: "me" } });
    await db.prisma.exerciseReport.create({ data: { customExerciseId: "mine", reporterId: "other" } });
    await db.prisma.user.delete({ where: { id: "me" } });
    expect(await db.prisma.exerciseReport.count()).toBe(0);
  });

  it("a user reports an exercise only once", async () => {
    await db.prisma.exerciseReport.create({ data: { customExerciseId: "src", reporterId: "me" } });
    await expect(
      db.prisma.exerciseReport.create({ data: { customExerciseId: "src", reporterId: "me" } })
    ).rejects.toThrow();
  });

  it("display names are unique", async () => {
    await db.prisma.user.update({ where: { id: "me" }, data: { displayName: "vic" } });
    await expect(db.prisma.user.update({ where: { id: "other" }, data: { displayName: "vic" } })).rejects.toThrow();
  });

  it("hiddenAt starts empty", async () => {
    const src = await db.prisma.customExercise.findUniqueOrThrow({ where: { id: "src" } });
    expect(src.hiddenAt).toBeNull();
  });
});
