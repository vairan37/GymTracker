import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "@/test/sqlite";
import { NO_FILTERS, type PickerFilters } from "@/lib/pickerFilters";
import { customExerciseSchema } from "@/lib/customExercises";
import { createCustomExercise, type ExerciseImageRef } from "./customExercises";
import { originOf, originSelect } from "@/lib/exerciseOrigin";
import {
  MAX_PUBLISHED,
  addFromMarketplace,
  type CopyImage,
  getMarketplaceExercise,
  listMarketplace,
  listMyPublications,
  searchMarketplace,
  parseMarketplaceFilters,
  publicationStatus,
  publishExercise,
  reportExercise,
  unpublishExercise,
} from "./marketplace";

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

/** Publishes a new exercise of `userId`; returns its Exercise id. */
async function listed(userId: string, name: string, opts: Parameters<typeof make>[2] = {}) {
  const id = await make(userId, name, opts);
  const res = await publishExercise(db.prisma, userId, id, { force: true });
  if (!res.ok) throw new Error(res.reason);
  return id;
}

/** `userId` copies the listed exercise `exerciseId` (what add does). */
async function copy(userId: string, exerciseId: string, name = "Copie") {
  const source = await custom(exerciseId);
  const input = customExerciseSchema.parse({ name, muscleGroup: "quadriceps", equipment: "machine", instructions: "", imageUrl: "" });
  const res = await createCustomExercise(db.prisma, userId, input, null, { sourceId: source.id });
  if (!res.ok) throw new Error("copy failed");
  return res.exerciseId;
}

const popular = { sort: "popular" as const };

describe("listMarketplace", () => {
  it("lists published exercises only, with the author's display name", async () => {
    const shown = await listed("other", "Pendulum squat", { image: UPLOAD });
    await make("other", "JM press Smith");
    const cards = await listMarketplace(db.prisma, "me", popular);
    expect(cards).toEqual([
      {
        exerciseId: shown,
        name: "Pendulum squat",
        image: UPLOAD.url,
        muscleGroup: "quadriceps",
        equipment: "machine",
        author: "autre",
        adds: 0,
        mine: false,
        added: false,
      },
    ]);
  });

  it("never exposes the owner's id or email", async () => {
    await listed("other", "Pendulum squat");
    const [card] = await listMarketplace(db.prisma, "me", popular);
    const json = JSON.stringify(card);
    expect(json).not.toContain("other@t");
    expect(Object.keys(card).sort()).toEqual(
      ["added", "adds", "author", "equipment", "exerciseId", "image", "mine", "muscleGroup", "name"].sort()
    );
  });

  it("leaves out deleted and hidden exercises", async () => {
    const deleted = await listed("other", "Pendulum squat");
    await db.prisma.exercise.update({ where: { id: deleted }, data: { deletedAt: new Date() } });
    const hidden = await listed("other", "JM press Smith");
    await db.prisma.customExercise.update({ where: { exerciseId: hidden }, data: { hiddenAt: new Date() } });
    expect(await listMarketplace(db.prisma, "me", popular)).toEqual([]);
  });

  it("filters by name, muscle group and equipment", async () => {
    await listed("other", "Pendulum squat", { muscleGroup: "quadriceps", equipment: "machine" });
    await listed("other", "JM press Smith", { muscleGroup: "triceps", equipment: "barre" });
    const names = async (f: Parameters<typeof listMarketplace>[2]) =>
      (await listMarketplace(db.prisma, "me", f)).map((c) => c.name);
    expect(await names({ ...popular, q: "pendulum" })).toEqual(["Pendulum squat"]);
    expect(await names({ ...popular, muscleGroup: "triceps" })).toEqual(["JM press Smith"]);
    expect(await names({ ...popular, equipment: "machine" })).toEqual(["Pendulum squat"]);
  });

  it("sorts by adds, or by publication date", async () => {
    const old = await listed("other", "Pendulum squat");
    const recent = await listed("other", "JM press Smith");
    await db.prisma.customExercise.update({ where: { exerciseId: old }, data: { publishedAt: new Date("2026-12-01") } });
    await db.prisma.customExercise.update({ where: { exerciseId: recent }, data: { publishedAt: new Date("2026-12-05") } });
    await copy("me", old);
    expect((await listMarketplace(db.prisma, "third", popular)).map((c) => c.name)).toEqual(["Pendulum squat", "JM press Smith"]);
    expect((await listMarketplace(db.prisma, "third", { sort: "recent" })).map((c) => c.name)).toEqual([
      "JM press Smith",
      "Pendulum squat",
    ]);
  });

  it("counts live copies, and marks the user's own and already added exercises", async () => {
    const theirs = await listed("other", "Pendulum squat");
    await listed("me", "JM press Smith");
    await copy("me", theirs);
    const deletedCopy = await copy("third", theirs, "Autre copie");
    await db.prisma.exercise.update({ where: { id: deletedCopy }, data: { deletedAt: new Date() } });
    const cards = await listMarketplace(db.prisma, "me", popular);
    expect(cards.find((c) => c.name === "Pendulum squat")).toMatchObject({ adds: 1, added: true, mine: false });
    expect(cards.find((c) => c.name === "JM press Smith")).toMatchObject({ adds: 0, added: false, mine: true });
  });
});

describe("parseMarketplaceFilters", () => {
  it("keeps known values and defaults to popular", () => {
    expect(parseMarketplaceFilters({ q: " squat ", muscleGroup: "triceps", equipment: "machine" })).toEqual({
      q: "squat",
      muscleGroup: "triceps",
      equipment: "machine",
      sort: "popular",
    });
  });

  it("drops unknown values", () => {
    expect(parseMarketplaceFilters({ muscleGroup: "nope", equipment: ["machine"], sort: "x", q: "" })).toEqual({
      sort: "popular",
    });
    expect(parseMarketplaceFilters({ sort: "recent" })).toEqual({ sort: "recent" });
  });
});

describe("getMarketplaceExercise", () => {
  it("returns a listed exercise with its instructions", async () => {
    const id = await listed("other", "Pendulum squat");
    expect(await getMarketplaceExercise(db.prisma, "me", id)).toMatchObject({
      exerciseId: id,
      name: "Pendulum squat",
      author: "autre",
      instructions: "Descendre\n\nRemonter",
    });
  });

  it("returns nothing for an unpublished, deleted, hidden or catalogue exercise", async () => {
    const draft = await make("other", "Pendulum squat");
    const hidden = await listed("other", "JM press Smith");
    await db.prisma.customExercise.update({ where: { exerciseId: hidden }, data: { hiddenAt: new Date() } });
    const deleted = await listed("other", "RDL machine verticale");
    await db.prisma.exercise.update({ where: { id: deleted }, data: { deletedAt: new Date() } });
    for (const id of [draft, hidden, deleted, "0652", "nope"]) {
      expect(await getMarketplaceExercise(db.prisma, "me", id)).toBeNull();
    }
  });

  it("still shows the author their own hidden exercise", async () => {
    const hidden = await listed("me", "JM press Smith");
    await db.prisma.customExercise.update({ where: { exerciseId: hidden }, data: { hiddenAt: new Date() } });
    expect(await getMarketplaceExercise(db.prisma, "me", hidden)).toMatchObject({ mine: true, hidden: true });
  });
});

describe("reportExercise", () => {
  it("records one report per user", async () => {
    const id = await listed("other", "Pendulum squat");
    expect(await reportExercise(db.prisma, "me", id)).toEqual({ ok: true });
    expect(await reportExercise(db.prisma, "me", id)).toEqual({ ok: true });
    expect(await db.prisma.exerciseReport.count()).toBe(1);
    expect((await custom(id)).hiddenAt).toBeNull();
  });

  it("hides the exercise at the third distinct report", async () => {
    await db.prisma.user.create({ data: { id: "fourth", email: "fourth@t", passwordHash: "x" } });
    const id = await listed("other", "Pendulum squat");
    for (const u of ["me", "third", "anon"]) await reportExercise(db.prisma, u, id);
    expect((await custom(id)).hiddenAt).toBeInstanceOf(Date);
    expect(await listMarketplace(db.prisma, "fourth", popular)).toEqual([]);
  });

  it("refuses the user's own exercise and unlisted ones", async () => {
    const mine = await listed("me", "Pendulum squat");
    const draft = await make("other", "JM press Smith");
    expect(await reportExercise(db.prisma, "me", mine)).toEqual({ ok: false, reason: "own" });
    expect(await reportExercise(db.prisma, "me", draft)).toEqual({ ok: false, reason: "not_found" });
  });
});

describe("addFromMarketplace", () => {
  let copied: string[];
  const copyImage: CopyImage = async (url, userId) => {
    copied.push(`${userId}:${url}`);
    return "https://blob.example/exercises/me/copie.gif";
  };
  beforeEach(() => {
    copied = [];
  });

  it("copies the exercise into the user's library, image included", async () => {
    const src = await listed("other", "Pendulum squat", { image: UPLOAD });
    const res = await addFromMarketplace(db.prisma, "me", src, { copyImage });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.exerciseId).not.toBe(src);
    const ex = await db.prisma.exercise.findUniqueOrThrow({ where: { id: res.exerciseId }, include: { custom: true } });
    expect(ex).toMatchObject({ ownerId: "me", name: "Pendulum squat", gifUrl: "https://blob.example/exercises/me/copie.gif" });
    expect(ex.custom).toMatchObject({
      ownerId: "me",
      name: "Pendulum squat",
      muscleGroup: "quadriceps",
      equipment: "machine",
      instructions: "Descendre\n\nRemonter",
      imageUrl: "https://blob.example/exercises/me/copie.gif",
      imageKind: "upload",
      sourceId: (await custom(src)).id,
      publishedAt: null,
    });
    expect(copied).toEqual([`me:${UPLOAD.url}`]);
    expect((await getMarketplaceExercise(db.prisma, "third", src))!.adds).toBe(1);
  });

  it("copies an exercise without image without calling copyImage", async () => {
    const src = await listed("other", "Pendulum squat");
    expect((await addFromMarketplace(db.prisma, "me", src, { copyImage })).ok).toBe(true);
    expect(copied).toEqual([]);
  });

  it("creates the copy without image when the image copy fails", async () => {
    const src = await listed("other", "Pendulum squat", { image: UPLOAD });
    const res = await addFromMarketplace(db.prisma, "me", src, { copyImage: async () => null });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect((await custom(res.exerciseId)).imageUrl).toBeNull();
  });

  it("refuses the user's own exercise", async () => {
    const mine = await listed("me", "Pendulum squat");
    expect(await addFromMarketplace(db.prisma, "me", mine, { copyImage })).toEqual({ ok: false, reason: "own" });
  });

  it("refuses an exercise the user already added", async () => {
    const src = await listed("other", "Pendulum squat");
    await addFromMarketplace(db.prisma, "me", src, { copyImage });
    expect(await addFromMarketplace(db.prisma, "me", src, { copyImage, name: "Autre nom" })).toEqual({
      ok: false,
      reason: "already_added",
    });
  });

  it("adds again once the previous copy was deleted", async () => {
    const src = await listed("other", "Pendulum squat");
    const first = await addFromMarketplace(db.prisma, "me", src, { copyImage });
    if (!first.ok) throw new Error("first add failed");
    await db.prisma.exercise.update({ where: { id: first.exerciseId }, data: { deletedAt: new Date() } });
    expect((await addFromMarketplace(db.prisma, "me", src, { copyImage })).ok).toBe(true);
  });

  it("refuses an unlisted exercise", async () => {
    const draft = await make("other", "Pendulum squat");
    const hidden = await listed("other", "JM press Smith");
    await db.prisma.customExercise.update({ where: { exerciseId: hidden }, data: { hiddenAt: new Date() } });
    for (const id of [draft, hidden, "0652"]) {
      expect(await addFromMarketplace(db.prisma, "me", id, { copyImage })).toEqual({ ok: false, reason: "not_found" });
    }
  });

  it("asks for another name when the user has a close one, then adds under it", async () => {
    await make("me", "Pendulum squats");
    const src = await listed("other", "Pendulum squat", { image: UPLOAD });
    expect(await addFromMarketplace(db.prisma, "me", src, { copyImage })).toEqual({
      ok: false,
      reason: "similar",
      similarTo: "Pendulum squats",
    });
    expect(copied).toEqual([]);
    const res = await addFromMarketplace(db.prisma, "me", src, { copyImage, name: "Pendulum squat Hammer" });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect((await custom(res.exerciseId)).name).toBe("Pendulum squat Hammer");
  });

  it.each(["", "   ", "x".repeat(200)])("refuses the name %j", async (name) => {
    const src = await listed("other", "Pendulum squat");
    expect(await addFromMarketplace(db.prisma, "me", src, { copyImage, name })).toMatchObject({
      ok: false,
      reason: "invalid_name",
    });
    expect(await db.prisma.customExercise.count({ where: { ownerId: "me" } })).toBe(0);
  });
});

describe("publicationStatus", () => {
  it("describes the user's own exercise", async () => {
    const id = await listed("me", "Pendulum squat");
    await copy("other", id);
    expect(await publicationStatus(db.prisma, "me", id)).toEqual({
      published: true,
      hidden: false,
      isCopy: false,
      adds: 1,
      displayName: "moi",
    });
  });

  it("marks a copy, and an unpublished exercise of a user without pseudo", async () => {
    const src = await listed("other", "Pendulum squat");
    const mine = await copy("anon", src);
    expect(await publicationStatus(db.prisma, "anon", mine)).toEqual({
      published: false,
      hidden: false,
      isCopy: true,
      adds: 0,
      displayName: null,
    });
  });

  it("returns nothing for someone else's or a catalogue exercise", async () => {
    const theirs = await listed("other", "Pendulum squat");
    expect(await publicationStatus(db.prisma, "me", theirs)).toBeNull();
    expect(await publicationStatus(db.prisma, "me", "0652")).toBeNull();
  });
});

describe("pasted image urls never reach other users", () => {
  /** A listed exercise whose image somehow became a pasted url (e.g. an edit racing the publication). */
  async function listedWithUrlImage() {
    const id = await listed("other", "Pendulum squat", { image: UPLOAD });
    await db.prisma.customExercise.update({
      where: { exerciseId: id },
      data: { imageUrl: "https://tracker.example/pixel.gif", imageKind: "url" },
    });
    return id;
  }

  it("shows no image for it in the list or the sheet", async () => {
    const id = await listedWithUrlImage();
    expect((await listMarketplace(db.prisma, "me", popular))[0].image).toBeNull();
    expect((await getMarketplaceExercise(db.prisma, "me", id))!.image).toBeNull();
  });

  it("adds it without copying the url", async () => {
    const id = await listedWithUrlImage();
    let calls = 0;
    const res = await addFromMarketplace(db.prisma, "me", id, {
      copyImage: async () => {
        calls++;
        return "https://blob.example/x.gif";
      },
    });
    expect(res.ok).toBe(true);
    expect(calls).toBe(0);
  });

  it("publishing only goes through while the image is still an upload or none", async () => {
    const id = await make("me", "Pendulum squat", { image: UPLOAD });
    // The image turns into a url between publishExercise's check and its write.
    const prisma = db.prisma;
    const raced = new Proxy(prisma, {
      get(target, prop, receiver) {
        if (prop === "user") {
          return {
            ...target.user,
            findUniqueOrThrow: async (args: Parameters<typeof target.user.findUniqueOrThrow>[0]) => {
              await target.customExercise.update({
                where: { exerciseId: id },
                data: { imageUrl: "https://tracker.example/pixel.gif", imageKind: "url" },
              });
              return target.user.findUniqueOrThrow(args);
            },
          };
        }
        return Reflect.get(target, prop, receiver);
      },
    });
    expect(await publishExercise(raced, "me", id, {})).toEqual({ ok: false, reason: "url_image" });
    expect((await custom(id)).publishedAt).toBeNull();
  });
});

describe("searchMarketplace (exercise picker)", () => {
  const noCopy: CopyImage = async () => null;

  it("finds listed exercises by name, without the user's own or those already added", async () => {
    const pendulum = await make("other", "Pendulum squat");
    const hack = await make("third", "Hack squat machine");
    const mine = await make("me", "Squat bulgare");
    const hidden = await make("third", "Sissy squat");
    const unlisted = await make("other", "Squat Smith");
    for (const [u, id] of [["other", pendulum], ["third", hack], ["me", mine], ["third", hidden]] as const) {
      await publishExercise(db.prisma, u, id, { force: true });
    }
    await db.prisma.customExercise.update({ where: { exerciseId: hidden }, data: { hiddenAt: new Date() } });
    await addFromMarketplace(db.prisma, "me", hack, { copyImage: noCopy });

    const found = await searchMarketplace(db.prisma, "me", "squat");
    expect(found.map((c) => c.exerciseId)).toEqual([pendulum]);
    expect(found.map((c) => c.exerciseId)).not.toContain(unlisted);
  });

  it("puts the most added first and caps the results", async () => {
    const a = await make("other", "Pendulum squat");
    const b = await make("other", "Belt squat");
    for (const id of [a, b]) await publishExercise(db.prisma, "other", id, { force: true });
    await addFromMarketplace(db.prisma, "third", b, { copyImage: noCopy });
    expect((await searchMarketplace(db.prisma, "me", "squat")).map((c) => c.exerciseId)).toEqual([b, a]);
    expect(await searchMarketplace(db.prisma, "me", "squat", NO_FILTERS, 1)).toHaveLength(1);
  });

  it("returns nothing for an empty query", async () => {
    const a = await make("other", "Pendulum squat");
    await publishExercise(db.prisma, "other", a, {});
    expect(await searchMarketplace(db.prisma, "me", "  ")).toEqual([]);
  });

  it("applies the zone and equipment filters, and lists by filter alone", async () => {
    const quads = await make("other", "Pendulum squat", { muscleGroup: "quadriceps", equipment: "machine" });
    const tri = await make("other", "JM press", { muscleGroup: "triceps", equipment: "barre" });
    for (const id of [quads, tri]) await publishExercise(db.prisma, "other", id, { force: true });
    const ids = async (q: string, f: PickerFilters) => (await searchMarketplace(db.prisma, "me", q, f)).map((c) => c.exerciseId);
    expect(await ids("", { zones: ["bras"], equipment: [] })).toEqual([tri]);
    expect(await ids("", { zones: [], equipment: ["machine"] })).toEqual([quads]);
    expect(await ids("press", { zones: ["jambes"], equipment: [] })).toEqual([]);
  });
});

describe("listMyPublications", () => {
  it("lists the user's published exercises, hidden ones included, never others' or unpublished", async () => {
    const pub = await make("me", "Pendulum squat");
    const hid = await make("me", "JM press Smith");
    await make("me", "Squat bulgare");
    const theirs = await make("other", "Belt squat");
    for (const [u, id] of [["me", pub], ["me", hid], ["other", theirs]] as const) {
      await publishExercise(db.prisma, u, id, { force: true });
    }
    await db.prisma.customExercise.update({ where: { exerciseId: hid }, data: { hiddenAt: new Date() } });
    await addFromMarketplace(db.prisma, "other", pub, { copyImage: async () => null });

    const mine = await listMyPublications(db.prisma, "me");
    expect(mine.map((c) => [c.name, c.hidden, c.adds]).sort()).toEqual([
      ["JM press Smith", true, 0],
      ["Pendulum squat", false, 1],
    ]);
  });

  it("drops a deleted exercise", async () => {
    const id = await make("me", "Pendulum squat");
    await publishExercise(db.prisma, "me", id, {});
    await db.prisma.exercise.update({ where: { id }, data: { deletedAt: new Date() } });
    expect(await listMyPublications(db.prisma, "me")).toEqual([]);
  });
});

describe("exercise origin (Perso / Market tag)", () => {
  it("tells a marketplace copy from the user's own exercise and the catalogue", async () => {
    const src = await make("other", "Pendulum squat");
    await publishExercise(db.prisma, "other", src, {});
    const added = await addFromMarketplace(db.prisma, "me", src, { copyImage: async () => null });
    if (!added.ok) throw new Error(added.reason);
    const own = await make("me", "JM press Smith");

    const origin = async (id: string) =>
      originOf(await db.prisma.exercise.findUniqueOrThrow({ where: { id }, select: originSelect }));
    expect(await origin(added.exerciseId)).toEqual({ isCustom: true, fromMarket: true });
    expect(await origin(own)).toEqual({ isCustom: true, fromMarket: false });
    expect(await origin("0652")).toEqual({ isCustom: false, fromMarket: false });
  });
});
