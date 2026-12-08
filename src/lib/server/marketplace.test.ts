import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "@/test/sqlite";
import { customExerciseSchema } from "@/lib/customExercises";
import { createCustomExercise, type ExerciseImageRef } from "./customExercises";
import { MAX_PUBLISHED, publishExercise, unpublishExercise } from "./marketplace";

let db: Awaited<ReturnType<typeof createTestDb>>;
beforeEach(async () => {
  db = await createTestDb();
  for (const [id, displayName] of [["me", "moi"], ["other", "autre"], ["third", "tiers"], ["anon", null]] as const) {
    await db.prisma.user.create({ data: { id, email: `${id}@t`, passwordHash: "x", displayName } });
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

const UPLOAD: ExerciseImageRef = { url: "https://blob.example/exercises/me/pendulum.gif", kind: "upload" };

/** A custom exercise of `userId`; returns its Exercise id. */
async function make(
  userId: string,
  name: string,
  { image = null, muscleGroup = "quadriceps", equipment = "machine" }: { image?: ExerciseImageRef | null; muscleGroup?: string; equipment?: string } = {}
) {
  const input = customExerciseSchema.parse({ name, muscleGroup, equipment, instructions: "Descendre\n\nRemonter", imageUrl: "" });
  const res = await createCustomExercise(db.prisma, userId, input, image);
  if (!res.ok) throw new Error(`similar to ${res.similarTo}`);
  return res.exerciseId;
}

const custom = (exerciseId: string) => db.prisma.customExercise.findUniqueOrThrow({ where: { exerciseId } });

describe("publishExercise", () => {
  it("publishes the user's own exercise", async () => {
    const id = await make("me", "Pendulum squat", { image: UPLOAD });
    expect(await publishExercise(db.prisma, "me", id, {})).toEqual({ ok: true });
    expect((await custom(id)).publishedAt).toBeInstanceOf(Date);
  });

  it("publishing again keeps the first publication date", async () => {
    const id = await make("me", "Pendulum squat");
    await publishExercise(db.prisma, "me", id, {});
    const first = (await custom(id)).publishedAt;
    expect(await publishExercise(db.prisma, "me", id, {})).toEqual({ ok: true });
    expect((await custom(id)).publishedAt).toEqual(first);
  });

  it("refuses another user's exercise and catalogue exercises", async () => {
    const id = await make("other", "Pendulum squat");
    expect(await publishExercise(db.prisma, "me", id, {})).toEqual({ ok: false, reason: "not_found" });
    expect(await publishExercise(db.prisma, "me", "0652", {})).toEqual({ ok: false, reason: "not_found" });
    expect((await custom(id)).publishedAt).toBeNull();
  });

  it("refuses a deleted exercise", async () => {
    const id = await make("me", "Pendulum squat");
    await db.prisma.exercise.update({ where: { id }, data: { deletedAt: new Date() } });
    expect(await publishExercise(db.prisma, "me", id, {})).toEqual({ ok: false, reason: "not_found" });
  });

  it("refuses a copy of a published exercise", async () => {
    const src = await make("other", "Pendulum squat");
    const id = await make("me", "JM press Smith");
    await db.prisma.customExercise.update({ where: { exerciseId: id }, data: { sourceId: (await custom(src)).id } });
    expect(await publishExercise(db.prisma, "me", id, {})).toEqual({ ok: false, reason: "is_copy" });
  });

  it("refuses a pasted image url", async () => {
    const id = await make("me", "Pendulum squat", { image: { url: "https://tracker.example/x.gif", kind: "url" } });
    expect(await publishExercise(db.prisma, "me", id, {})).toEqual({ ok: false, reason: "url_image" });
  });

  it("refuses a user without a display name", async () => {
    const id = await make("anon", "Pendulum squat");
    expect(await publishExercise(db.prisma, "anon", id, {})).toEqual({ ok: false, reason: "no_display_name" });
  });

  it(`refuses past ${MAX_PUBLISHED} published exercises`, async () => {
    expect(MAX_PUBLISHED).toBe(20);
    for (let i = 0; i < MAX_PUBLISHED; i++) {
      const id = await make("me", `Exercice ${"abcdefghijklmnopqrstuvwxyz"[i]}${"zyxwvutsrqponmlkjihgfedcba"[i]}q`);
      expect(await publishExercise(db.prisma, "me", id, { force: true })).toEqual({ ok: true });
    }
    const last = await make("me", "Pendulum squat");
    expect(await publishExercise(db.prisma, "me", last, {})).toEqual({ ok: false, reason: "limit" });
  });

  it("warns about a name close to the catalogue, and publishes when forced", async () => {
    const id = await make("me", "Pull up lesté");
    await db.prisma.customExercise.update({ where: { exerciseId: id }, data: { name: "pull up" } });
    expect(await publishExercise(db.prisma, "me", id, {})).toEqual({ ok: false, reason: "similar", similarTo: "pull-up" });
    expect((await custom(id)).publishedAt).toBeNull();
    expect(await publishExercise(db.prisma, "me", id, { force: true })).toEqual({ ok: true });
  });

  it("warns about a name close to another user's published exercise only", async () => {
    const theirs = await make("other", "Pendulum squat");
    const mine = await make("me", "Pendulum squats");
    expect(await publishExercise(db.prisma, "me", mine, {})).toEqual({ ok: true });
    await unpublishExercise(db.prisma, "me", mine);
    await publishExercise(db.prisma, "other", theirs, {});
    expect(await publishExercise(db.prisma, "me", mine, {})).toEqual({
      ok: false,
      reason: "similar",
      similarTo: "Pendulum squat",
    });
  });
});

describe("unpublishExercise", () => {
  it("unpublishes the user's own exercise", async () => {
    const id = await make("me", "Pendulum squat");
    await publishExercise(db.prisma, "me", id, {});
    expect(await unpublishExercise(db.prisma, "me", id)).toEqual({ ok: true });
    expect((await custom(id)).publishedAt).toBeNull();
  });

  it("refuses another user's exercise", async () => {
    const id = await make("other", "Pendulum squat");
    await publishExercise(db.prisma, "other", id, {});
    expect(await unpublishExercise(db.prisma, "me", id)).toEqual({ ok: false, reason: "not_found" });
    expect((await custom(id)).publishedAt).not.toBeNull();
  });
});
