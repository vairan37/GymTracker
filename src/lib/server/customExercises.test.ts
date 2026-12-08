import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "@/test/sqlite";
import { customExerciseSchema } from "@/lib/customExercises";
import { createCustomExercise, deleteCustomExercise, updateCustomExercise, visibleExercises } from "./customExercises";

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

async function created(userId = "me", over: Record<string, string> = {}, image: Parameters<typeof createCustomExercise>[3] = null) {
  const res = await createCustomExercise(db.prisma, userId, input(over), image);
  if (!res.ok) throw new Error("refused");
  return res.exerciseId;
}

describe("updateCustomExercise", () => {
  it("rewrites the custom exercise and its Exercise row", async () => {
    const id = await created();
    const res = await updateCustomExercise(db.prisma, "me", id, input({ name: "Pompes larges", muscleGroup: "pectoraux" }), undefined);
    expect(res).toEqual({ ok: true, replacedUpload: null });
    const ex = await db.prisma.exercise.findUniqueOrThrow({ where: { id }, include: { custom: true } });
    expect(ex).toMatchObject({ name: "Pompes larges", bodyPart: "chest" });
    expect(ex.custom).toMatchObject({ name: "Pompes larges", muscleGroup: "pectoraux" });
  });

  it("keeps its own name without calling it a duplicate", async () => {
    const id = await created();
    expect((await updateCustomExercise(db.prisma, "me", id, input({ instructions: "Autre" }), undefined)).ok).toBe(true);
  });

  it("refuses a name too close to another exercise", async () => {
    const id = await created();
    expect(await updateCustomExercise(db.prisma, "me", id, input({ name: "Pull ups" }), undefined)).toEqual({
      ok: false, reason: "similar", similarTo: "pull-up",
    });
  });

  it("keeps the image when none is given and reports a replaced upload", async () => {
    const id = await created("me", {}, { url: "https://blob.test/a.png", kind: "upload" });
    await updateCustomExercise(db.prisma, "me", id, input(), undefined);
    expect((await db.prisma.exercise.findUniqueOrThrow({ where: { id } })).gifUrl).toBe("https://blob.test/a.png");

    const res = await updateCustomExercise(db.prisma, "me", id, input(), { url: "https://x.test/b.gif", kind: "url" });
    expect(res).toEqual({ ok: true, replacedUpload: "https://blob.test/a.png" });
    const ex = await db.prisma.exercise.findUniqueOrThrow({ where: { id }, include: { custom: true } });
    expect(ex.gifUrl).toBe("https://x.test/b.gif");
    expect(ex.custom).toMatchObject({ imageUrl: "https://x.test/b.gif", imageKind: "url" });
  });

  it("removes the image when given null", async () => {
    const id = await created("me", {}, { url: "https://x.test/a.gif", kind: "url" });
    expect(await updateCustomExercise(db.prisma, "me", id, input(), null)).toEqual({ ok: true, replacedUpload: null });
    expect((await db.prisma.exercise.findUniqueOrThrow({ where: { id } })).gifUrl).toBe("");
  });

  it("refuses another user's exercise and catalogue exercises", async () => {
    const theirs = await created("other");
    expect(await updateCustomExercise(db.prisma, "me", theirs, input(), undefined)).toEqual({ ok: false, reason: "not_found" });
    expect(await updateCustomExercise(db.prisma, "me", "0652", input(), undefined)).toEqual({ ok: false, reason: "not_found" });
  });
});

describe("deleteCustomExercise", () => {
  it("removes an unused exercise for good and reports its upload", async () => {
    const id = await created("me", {}, { url: "https://blob.test/a.png", kind: "upload" });
    expect(await deleteCustomExercise(db.prisma, "me", id)).toEqual({
      ok: true, mode: "deleted", removedUpload: "https://blob.test/a.png",
    });
    expect(await db.prisma.exercise.findUnique({ where: { id } })).toBeNull();
    expect(await db.prisma.customExercise.count()).toBe(0);
  });

  it("only hides an exercise used in a workout, which keeps it", async () => {
    const id = await created();
    const workout = await db.prisma.workout.create({ data: { userId: "me", name: "S", date: new Date() } });
    await db.prisma.workoutExercise.create({ data: { workoutId: workout.id, userId: "me", exerciseId: id, order: 0, plannedSets: 3 } });

    expect(await deleteCustomExercise(db.prisma, "me", id)).toEqual({ ok: true, mode: "hidden" });
    expect(await db.prisma.workoutExercise.count({ where: { exerciseId: id } })).toBe(1);
    expect(await db.prisma.exercise.findFirst({ where: { id, ...visibleExercises("me") } })).toBeNull();
    // The name is free again, and the hidden one can't be edited or deleted twice.
    expect((await createCustomExercise(db.prisma, "me", input(), null)).ok).toBe(true);
    expect(await deleteCustomExercise(db.prisma, "me", id)).toEqual({ ok: false, reason: "not_found" });
  });

  it("refuses another user's exercise and catalogue exercises", async () => {
    const theirs = await created("other");
    expect(await deleteCustomExercise(db.prisma, "me", theirs)).toEqual({ ok: false, reason: "not_found" });
    expect(await deleteCustomExercise(db.prisma, "me", "0652")).toEqual({ ok: false, reason: "not_found" });
    expect(await db.prisma.exercise.count()).toBe(2);
  });
});

describe("customExerciseSchema", () => {
  it("rejects a non-http image url", () => {
    const res = customExerciseSchema.safeParse({ name: "abc", muscleGroup: "dos", equipment: "barre", instructions: "", imageUrl: "javascript:alert(1)" });
    expect(res.success).toBe(false);
  });
});

describe("marketplace lifecycle", () => {
  const publish = (id: string) =>
    db.prisma.customExercise.update({ where: { exerciseId: id }, data: { publishedAt: new Date() } });
  const custom = (id: string) => db.prisma.customExercise.findUniqueOrThrow({ where: { exerciseId: id } });
  /** `other` copies `sourceExerciseId` (as the marketplace's add does). */
  async function copyOf(sourceExerciseId: string) {
    const res = await createCustomExercise(db.prisma, "other", input({ name: "Copie" }), null, {
      sourceId: (await custom(sourceExerciseId)).id,
    });
    if (!res.ok) throw new Error("copy failed");
    return res.exerciseId;
  }

  it("records the source of a copy", async () => {
    const src = await created();
    const copy = await copyOf(src);
    expect((await custom(copy)).sourceId).toBe((await custom(src)).id);
  });

  it("refuses a pasted image url on a published exercise", async () => {
    const id = await created("me", {}, { url: "https://blob.test/a.png", kind: "upload" });
    await publish(id);
    expect(await updateCustomExercise(db.prisma, "me", id, input(), { url: "https://x.test/b.gif", kind: "url" })).toEqual({
      ok: false, reason: "published_url_image",
    });
    expect((await custom(id)).imageUrl).toBe("https://blob.test/a.png");
  });

  it("edits a published exercise that keeps its upload, which stays published", async () => {
    const id = await created("me", {}, { url: "https://blob.test/a.png", kind: "upload" });
    await publish(id);
    expect((await updateCustomExercise(db.prisma, "me", id, input({ instructions: "Autre" }), undefined)).ok).toBe(true);
    expect((await custom(id)).publishedAt).not.toBeNull();
  });

  it("an edit of the source leaves the copies alone", async () => {
    const src = await created();
    await publish(src);
    const copy = await copyOf(src);
    await updateCustomExercise(db.prisma, "me", src, input({ name: "Pompes larges", instructions: "Autre" }), undefined);
    expect(await custom(copy)).toMatchObject({ name: "Copie", instructions: "Mains en losange\n\nDescendre lentement" });
  });

  it("deleting a used published exercise unpublishes it", async () => {
    const id = await created();
    await publish(id);
    const workout = await db.prisma.workout.create({ data: { userId: "me", name: "S", date: new Date() } });
    await db.prisma.workoutExercise.create({ data: { workoutId: workout.id, userId: "me", exerciseId: id, order: 0, plannedSets: 3 } });
    expect(await deleteCustomExercise(db.prisma, "me", id)).toEqual({ ok: true, mode: "hidden" });
    expect((await custom(id)).publishedAt).toBeNull();
  });

  it("deleting an unused published exercise detaches the copies, which stay", async () => {
    const src = await created();
    await publish(src);
    const copy = await copyOf(src);
    await deleteCustomExercise(db.prisma, "me", src);
    expect(await custom(copy)).toMatchObject({ sourceId: null, name: "Copie" });
    expect(await db.prisma.exercise.findFirst({ where: { id: copy, ...visibleExercises("other") } })).not.toBeNull();
  });

  it("deleting the author's account keeps the copies and the sessions using them", async () => {
    const src = await created();
    await publish(src);
    const copy = await copyOf(src);
    const workout = await db.prisma.workout.create({ data: { userId: "other", name: "S", date: new Date() } });
    await db.prisma.workoutExercise.create({ data: { workoutId: workout.id, userId: "other", exerciseId: copy, order: 0, plannedSets: 3 } });
    await db.prisma.user.delete({ where: { id: "me" } });
    expect(await custom(copy)).toMatchObject({ sourceId: null });
    expect(await db.prisma.workoutExercise.count({ where: { exerciseId: copy } })).toBe(1);
  });
});
