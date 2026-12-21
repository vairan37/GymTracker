import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "@/test/sqlite";
import { catalogExercises } from "./catalog";

let db: Awaited<ReturnType<typeof createTestDb>>;

function exercise(id: string, extra: Record<string, unknown> = {}) {
  return {
    id, name: id, category: "chest", bodyPart: "chest", equipment: "barbell", target: "pectorals",
    muscleGroup: "pectorals", secondaryMuscles: ["triceps"], instructionsFr: "", instructionStepsFr: [],
    image: `/media/images/${id}.png`, gifUrl: `/media/videos/${id}.gif`, attribution: "", ...extra,
  };
}

beforeEach(async () => {
  db = await createTestDb();
  for (const id of ["u1", "u2"]) {
    await db.prisma.user.create({ data: { id, email: `${id}@t`, passwordHash: "x" } });
  }
  await db.prisma.exercise.create({ data: exercise("bench") });
  await db.prisma.exercise.create({ data: exercise("mine", { ownerId: "u1" }) });
  await db.prisma.exercise.create({ data: exercise("theirs", { ownerId: "u2" }) });
  await db.prisma.exercise.create({ data: exercise("gone", { ownerId: "u1", deletedAt: new Date() }) });
});
afterEach(() => db.cleanup());

describe("catalogExercises", () => {
  it("lists the catalogue and the user's own exercises, nothing else", async () => {
    const rows = await catalogExercises(db.prisma, "u1");
    expect(rows.map((r) => r.id)).toEqual(["bench", "mine"]);
  });

  it("sends what the device needs to show and file an exercise", async () => {
    const [bench, mine] = await catalogExercises(db.prisma, "u1");
    expect(bench).toEqual({
      id: "bench", name: "bench", category: "chest", bodyPart: "chest", equipment: "barbell", target: "pectorals",
      secondaryMuscles: ["triceps"], image: "/media/images/bench.png", gifUrl: "/media/videos/bench.gif", isCustom: false,
    });
    expect(mine.isCustom).toBe(true);
  });
});
