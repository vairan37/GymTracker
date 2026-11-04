import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "@/test/sqlite";
import { customExerciseSchema } from "@/lib/customExercises";
import { createCustomExercise, visibleExercises } from "./customExercises";

let db: Awaited<ReturnType<typeof createTestDb>>;
beforeEach(async () => {
  db = await createTestDb();
  for (const u of ["me", "other"]) {
    await db.prisma.user.create({ data: { id: u, email: `${u}@t`, passwordHash: "x" } });
  }
  await db.prisma.exercise.create({
    data: {
      id: "0652", name: "pull-up", category: "back", bodyPart: "back", equipment: "body weight", target: "lats",
      muscleGroup: "lats", secondaryMuscles: [], instructionsFr: "", instructionStepsFr: [], image: "a.png", gifUrl: "a.gif",
      attribution: "",
    },
  });
});
afterEach(() => db.cleanup());

const input = (over: Record<string, string> = {}) =>
  customExerciseSchema.parse({
    name: "Pompes diamant",
    muscleGroup: "triceps",
    equipment: "poids-du-corps",
    instructions: "Mains en losange\n\nDescendre lentement",
    imageUrl: "",
    ...over,
  });

describe("createCustomExercise", () => {
  it("creates the custom exercise and its catalogue-shaped Exercise row", async () => {
    const res = await createCustomExercise(db.prisma, "me", input(), null);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const ex = await db.prisma.exercise.findUniqueOrThrow({ where: { id: res.exerciseId }, include: { custom: true } });
    expect(ex).toMatchObject({
      name: "Pompes diamant",
      ownerId: "me",
      bodyPart: "upper arms",
      target: "triceps",
      equipment: "body weight",
      image: "",
      instructionStepsFr: ["Mains en losange", "Descendre lentement"],
    });
    expect(ex.custom).toMatchObject({ ownerId: "me", muscleGroup: "triceps", imageUrl: null });
  });

  it("keeps the image url and where it came from", async () => {
    const res = await createCustomExercise(db.prisma, "me", input(), { url: "https://x.test/a.gif", kind: "url" });
    if (!res.ok) throw new Error("refused");
    const ex = await db.prisma.exercise.findUniqueOrThrow({ where: { id: res.exerciseId }, include: { custom: true } });
    expect(ex).toMatchObject({ image: "https://x.test/a.gif", gifUrl: "https://x.test/a.gif" });
    expect(ex.custom?.imageKind).toBe("url");
  });

  it("refuses a name too close to a catalogue exercise", async () => {
    expect(await createCustomExercise(db.prisma, "me", input({ name: "Pull ups" }), null)).toEqual({
      ok: false,
      similarTo: "pull-up",
    });
  });

  it("refuses a name too close to the user's own custom exercise", async () => {
    await createCustomExercise(db.prisma, "me", input(), null);
    expect(await createCustomExercise(db.prisma, "me", input({ name: "pompes  DIAMANTS" }), null)).toEqual({
      ok: false,
      similarTo: "Pompes diamant",
    });
  });

  it("ignores other users' custom exercises", async () => {
    await createCustomExercise(db.prisma, "other", input(), null);
    expect((await createCustomExercise(db.prisma, "me", input(), null)).ok).toBe(true);
  });
});

describe("visibleExercises", () => {
  it("shows the catalogue and the user's own exercises only", async () => {
    await createCustomExercise(db.prisma, "me", input({ name: "Mine" }), null);
    await createCustomExercise(db.prisma, "other", input({ name: "Theirs" }), null);
    const names = async (userId: string | null) =>
      (await db.prisma.exercise.findMany({ where: visibleExercises(userId), orderBy: { name: "asc" } })).map((e) => e.name);
    expect(await names("me")).toEqual(["Mine", "pull-up"]);
    expect(await names(null)).toEqual(["pull-up"]);
  });

  it("deleting the user deletes their custom exercises", async () => {
    await createCustomExercise(db.prisma, "me", input(), null);
    await db.prisma.user.delete({ where: { id: "me" } });
    expect(await db.prisma.customExercise.count()).toBe(0);
    expect(await db.prisma.exercise.count()).toBe(1);
  });
});

describe("customExerciseSchema", () => {
  it("rejects a non-http image url", () => {
    const res = customExerciseSchema.safeParse({ name: "abc", muscleGroup: "dos", equipment: "barre", instructions: "", imageUrl: "javascript:alert(1)" });
    expect(res.success).toBe(false);
  });
});
