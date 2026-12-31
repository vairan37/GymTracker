import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb, seedWorkoutExercise } from "@/test/sqlite";
import { syncRequestSchema, type SyncOp } from "@/lib/sync/protocol";
import { CURSOR_OVERLAP_MS, runSync } from "./sync";

let db: Awaited<ReturnType<typeof createTestDb>>;

beforeEach(async () => {
  db = await createTestDb();
  await seedWorkoutExercise(db.prisma); // user-1, exercise ex-1
});
afterEach(() => db.cleanup());

const T0 = "2026-12-01T10:00:00.000Z";
const T1 = "2026-12-01T11:00:00.000Z";

const sync = (ops: SyncOp[], since: string | null = null, userId = "user-1") =>
  runSync(db.prisma, userId, syncRequestSchema.parse({ since, ops })).then((r) => r!);

const workoutPut = (id: string, name: string, at = T0): SyncOp => ({
  kind: "workout.put",
  id,
  clientUpdatedAt: at,
  data: { name, date: T0, isTemplate: false, sortOrder: 0, sourceId: null, createdAt: T0 },
});
const wePut = (id: string, workoutId: string, at = T0): SyncOp => ({
  kind: "workoutExercise.put",
  id,
  clientUpdatedAt: at,
  data: {
    workoutId,
    exerciseId: "ex-1",
    order: 0,
    plannedSets: 3,
    plannedSetType: "normal",
    dropSteps: 3,
    dropAmount: 20,
    dropUnit: "percent",
    dropScope: "last",
  },
});
const setPut = (clientId: string, workoutExerciseId: string, weight: number, at = T0): SyncOp => ({
  kind: "setLog.put",
  id: clientId,
  clientUpdatedAt: at,
  data: {
    workoutExerciseId,
    setNumber: 1,
    setType: "normal",
    dropIndex: 0,
    unilateral: false,
    reps: 8,
    weight,
    repsRight: null,
    weightRight: null,
    rpe: null,
    note: null,
    createdAt: T0,
  },
});

describe("runSync", () => {
  it("creates a session made offline, children included, and acknowledges every op", async () => {
    const res = await sync([setPut("s1", "we1", 60), wePut("we1", "w1"), workoutPut("w1", "Push")]);
    expect(res.acked.sort()).toEqual(["setLog:s1", "workout:w1", "workoutExercise:we1"]);
    expect(res.full).toBe(true);
    expect(res.workouts.map((w) => w.id)).toContain("w1");
    expect(res.setLogs.find((s) => s.clientId === "s1")?.weight).toBe(60);
    expect(res.exercises.map((e) => e.id)).toEqual(["ex-1"]);
    expect(res.prefs.restSeconds).toBe(90);
  });

  it("keeps half reps for the other devices: plain, unilateral and drop sets", async () => {
    const half = (id: string, patch: object) => {
      const op = setPut(id, "we1", 60);
      return { ...op, data: { ...(op as { data: object }).data, ...patch } } as SyncOp;
    };
    await sync([
      workoutPut("w1", "Push"),
      wePut("we1", "w1"),
      half("s1", { reps: 8.5 }),
      half("s2", { setNumber: 2, unilateral: true, reps: 8.5, repsRight: 7.5, weightRight: 60 }),
      half("s3", { setNumber: 3, setType: "drop", reps: 8 }),
      half("s4", { setNumber: 3, setType: "drop", dropIndex: 1, reps: 5.5 }),
    ]);
    const other = await sync([]);
    const reps = other.setLogs.filter((s) => s.workoutExerciseId === "we1").map((s) => [s.clientId, s.reps, s.repsRight]);
    expect(reps.sort()).toEqual([["s1", 8.5, null], ["s2", 8.5, 7.5], ["s3", 8, null], ["s4", 5.5, null]]);
  });

  it("saves the other ops when one fails", async () => {
    // An impossible date passes no further than the database.
    const broken = { ...workoutPut("w-bad", "Bad"), clientUpdatedAt: T0 } as Extract<SyncOp, { kind: "workout.put" }>;
    const request = syncRequestSchema.parse({ since: null, ops: [broken, workoutPut("w1", "Push")] });
    (request.ops[0] as typeof broken).data = { ...broken.data, createdAt: "nope" };
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = (await runSync(db.prisma, "user-1", request))!;
    expect(res.acked).toEqual(["workout:w1"]);
    expect(quiet).toHaveBeenCalledOnce();
    quiet.mockRestore();
  });

  it("is idempotent when an outbox is replayed", async () => {
    const ops = [workoutPut("w1", "Push"), wePut("we1", "w1"), setPut("s1", "we1", 60)];
    await sync(ops);
    await sync(ops);
    expect(await db.prisma.setLog.count({ where: { clientId: "s1" } })).toBe(1);
    expect(await db.prisma.workout.count({ where: { id: "w1" } })).toBe(1);
  });

  it("keeps the newest edit (device time) and sends the stored row back", async () => {
    await sync([workoutPut("w1", "Push", T1), wePut("we1", "w1"), setPut("s1", "we1", 80, T1)]);
    const since = new Date(Date.now() + 60_000).toISOString(); // after every write
    const res = await sync([setPut("s1", "we1", 60, T0), workoutPut("w1", "Old name", T0)], since);
    expect(res.acked).toEqual(expect.arrayContaining(["setLog:s1", "workout:w1"]));
    expect(res.setLogs.find((s) => s.clientId === "s1")?.weight).toBe(80);
    expect((await db.prisma.workout.findUnique({ where: { id: "w1" } }))?.name).toBe("Push");
    expect(res.workouts.map((w) => w.id)).toEqual(["w1"]);
  });

  it("lets a deletion win over a later edit from another device", async () => {
    await sync([workoutPut("w1", "Push"), wePut("we1", "w1"), setPut("s1", "we1", 60)]);
    await sync([{ kind: "setLog.delete", id: "s1", clientUpdatedAt: T0, workoutExerciseId: "we1" }]);
    const res = await sync([setPut("s1", "we1", 70, T1)]);
    expect(res.acked).toContain("setLog:s1");
    expect(await db.prisma.setLog.count({ where: { clientId: "s1" } })).toBe(0);
  });

  it("drops children of a workout deleted elsewhere, retries those of one not synced yet", async () => {
    await sync([workoutPut("w1", "Push")]);
    await sync([{ kind: "workout.delete", id: "w1", clientUpdatedAt: T0 }]);
    const res = await sync([wePut("we1", "w1"), wePut("we2", "w-unknown")]);
    expect(res.acked).toEqual(["workoutExercise:we1"]);
  });

  it("pulls only what changed since the cursor, deletions as tombstones", async () => {
    const first = await sync([workoutPut("w1", "Push"), workoutPut("w2", "Pull")]);
    expect(Date.parse(first.cursor)).toBeLessThanOrEqual(Date.now() - CURSOR_OVERLAP_MS + 1000);
    const since = new Date(Date.now() + 1).toISOString();
    await new Promise((r) => setTimeout(r, 5));
    await sync([{ kind: "workout.delete", id: "w2", clientUpdatedAt: T1 }, workoutPut("w1", "Push A", T1)]);
    const res = await sync([], since);
    expect(res.full).toBe(false);
    expect(res.workouts.map((w) => w.name)).toEqual(["Push A"]);
    expect(res.tombstones).toEqual([{ entity: "workout", entityId: "w2" }]);
  });

  it("never touches another account's rows", async () => {
    await seedWorkoutExercise(db.prisma, "user-2");
    await sync([workoutPut("w1", "Push")], null, "user-2");
    const res = await sync([workoutPut("w1", "Hijack", T1), { kind: "workout.delete", id: "w1", clientUpdatedAt: T1 }]);
    expect(res.workouts.map((w) => w.id)).not.toContain("w1");
    expect((await db.prisma.workout.findUnique({ where: { id: "w1" } }))?.name).toBe("Push");
  });

  describe("exercise notes", () => {
    const notePut = (exerciseId: string, text: string, at = T0): SyncOp => ({
      kind: "exerciseNote.put",
      id: exerciseId,
      clientUpdatedAt: at,
      data: { text },
    });

    it("stores the user's note and pulls it back, trimmed", async () => {
      const res = await sync([notePut("ex-1", "  Siège cran 4 ")]);
      expect(res.acked).toEqual(["exerciseNote:ex-1"]);
      expect(res.exerciseNotes).toEqual([{ exerciseId: "ex-1", text: "Siège cran 4" }]);
    });

    it("keeps the newest edit and sends the stored note back", async () => {
      await sync([notePut("ex-1", "Cran 5", T1)]);
      const since = new Date(Date.now() + 60_000).toISOString();
      const res = await sync([notePut("ex-1", "Cran 3", T0)], since);
      expect(res.acked).toEqual(["exerciseNote:ex-1"]);
      expect(res.exerciseNotes).toEqual([{ exerciseId: "ex-1", text: "Cran 5" }]);
    });

    it("clears a note with an empty text, which a later pull carries", async () => {
      await sync([notePut("ex-1", "Cran 5")]);
      const since = new Date(Date.now() - 1).toISOString();
      const res = await sync([notePut("ex-1", "", T1)], since);
      expect(res.exerciseNotes).toEqual([{ exerciseId: "ex-1", text: "" }]);
      expect((await sync([])).exerciseNotes).toEqual([]); // a full pull skips empty notes
    });

    it("is private to its author", async () => {
      await seedWorkoutExercise(db.prisma, "user-2");
      await sync([notePut("ex-1", "Note de user-1")]);
      const other = await sync([], null, "user-2");
      expect(other.exerciseNotes).toEqual([]);
      await sync([notePut("ex-1", "Note de user-2", T1)], null, "user-2");
      expect((await sync([])).exerciseNotes).toEqual([{ exerciseId: "ex-1", text: "Note de user-1" }]);
    });

    it("drops a note on an unknown exercise or another user's own exercise", async () => {
      await db.prisma.exercise.update({ where: { id: "ex-1" }, data: { ownerId: "user-1" } });
      await seedWorkoutExercise(db.prisma, "user-2");
      const res = await sync([notePut("ex-1", "Pas à moi"), notePut("nope", "?")], null, "user-2");
      expect(res.acked.sort()).toEqual(["exerciseNote:ex-1", "exerciseNote:nope"]);
      expect(await db.prisma.exerciseNote.count()).toBe(0);
    });
  });
});
