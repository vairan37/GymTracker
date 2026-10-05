import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, seedWorkoutExercise } from "@/test/sqlite";
import { planRemoveSet, planRemoveStep, type EditPlan } from "@/lib/sets";
import { applySetLogSync, syncPayloadSchema } from "./setLogSync";

const at = "2026-10-01T10:00:00.000Z";
type Wire = {
  clientId: string;
  setNumber: number;
  dropIndex?: number;
  setType?: "normal" | "drop";
  weight?: number;
  reps?: number;
  unilateral?: boolean;
  repsRight?: number | null;
  weightRight?: number | null;
};

let db: Awaited<ReturnType<typeof createTestDb>>;
let weId: string;

beforeEach(async () => {
  db = await createTestDb();
  weId = (await seedWorkoutExercise(db.prisma)).id;
});
afterEach(() => db.cleanup());

function payload(setLogs: Wire[], deleted: string[] = []) {
  return syncPayloadSchema.parse({
    setLogs: setLogs.map((l) => ({
      workoutExerciseId: weId,
      reps: l.reps ?? 8,
      weight: l.weight ?? 60,
      rpe: null,
      note: null,
      createdAt: at,
      ...l,
    })),
    deleted: deleted.map((clientId) => ({ clientId, workoutExerciseId: weId })),
  });
}

async function stored() {
  const rows = await db.prisma.setLog.findMany({ orderBy: [{ setNumber: "asc" }, { dropIndex: "asc" }] });
  return rows.map((r) => `${r.clientId}:${r.setNumber}.${r.dropIndex}:${r.setType}`);
}

/** Turns a planner's output into what the client queue would send. */
async function syncPlan(plan: EditPlan) {
  const current = await db.prisma.setLog.findMany();
  const updates = plan.update.map(({ clientId, patch }) => {
    const r = current.find((c) => c.clientId === clientId)!;
    return { clientId, setNumber: r.setNumber, dropIndex: r.dropIndex, setType: r.setType as "normal" | "drop", ...patch };
  });
  return applySetLogSync(db.prisma, "user-1", payload(updates, plan.remove));
}

describe("applySetLogSync", () => {
  it("syncs a normal set exactly as before (defaults: normal, main step)", async () => {
    // Shape sent by clients from before drop sets: no setType / dropIndex.
    const legacy = syncPayloadSchema.parse({
      setLogs: [{ clientId: "a", workoutExerciseId: weId, setNumber: 1, reps: 8, weight: 60, rpe: 8, note: null, createdAt: at }],
    });
    const res = await applySetLogSync(db.prisma, "user-1", legacy);
    expect(res.syncedClientIds).toEqual(["a"]);
    expect(await stored()).toEqual(["a:1.0:normal"]);
  });

  it("stores a unilateral drop set with both sides on every step", async () => {
    await applySetLogSync(
      db.prisma,
      "user-1",
      payload([
        { clientId: "m", setNumber: 1, setType: "drop", unilateral: true, weight: 12, reps: 10, weightRight: 10, repsRight: 9 },
        { clientId: "d", setNumber: 1, setType: "drop", dropIndex: 1, unilateral: true, weight: 9, reps: 10, weightRight: 7.5, repsRight: 9 },
      ])
    );
    const rows = await db.prisma.setLog.findMany({ orderBy: { dropIndex: "asc" } });
    expect(rows.map((r) => [r.dropIndex, r.unilateral, r.weight, r.reps, r.weightRight, r.repsRight])).toEqual([
      [0, true, 12, 10, 10, 9],
      [1, true, 9, 10, 7.5, 9],
    ]);
  });

  it("never keeps a right side on a bilateral row, and old clients sync bilateral", async () => {
    const legacy = syncPayloadSchema.parse({
      setLogs: [{ clientId: "a", workoutExerciseId: weId, setNumber: 1, reps: 8, weight: 60, rpe: null, note: null, createdAt: at }],
    });
    await applySetLogSync(db.prisma, "user-1", legacy);
    await applySetLogSync(db.prisma, "user-1", payload([{ clientId: "b", setNumber: 2, weightRight: 50, repsRight: 8 }]));
    const rows = await db.prisma.setLog.findMany({ orderBy: { setNumber: "asc" } });
    expect(rows.map((r) => [r.clientId, r.unilateral, r.repsRight, r.weightRight])).toEqual([
      ["a", false, null, null],
      ["b", false, null, null],
    ]);
  });

  it("writes every step of a drop set", async () => {
    await applySetLogSync(
      db.prisma,
      "user-1",
      payload([
        { clientId: "m", setNumber: 1, setType: "drop", dropIndex: 0 },
        { clientId: "d1", setNumber: 1, setType: "drop", dropIndex: 1, weight: 48 },
        { clientId: "d2", setNumber: 1, setType: "drop", dropIndex: 2, weight: 38 },
      ])
    );
    expect(await stored()).toEqual(["m:1.0:drop", "d1:1.1:drop", "d2:1.2:drop"]);
  });

  it("removing a step renumbers the following steps in one batch", async () => {
    await applySetLogSync(
      db.prisma,
      "user-1",
      payload([
        { clientId: "m", setNumber: 1, setType: "drop", dropIndex: 0 },
        { clientId: "d1", setNumber: 1, setType: "drop", dropIndex: 1 },
        { clientId: "d2", setNumber: 1, setType: "drop", dropIndex: 2 },
      ])
    );
    const rows = await db.prisma.setLog.findMany();
    await syncPlan(planRemoveStep(rows, "d1"));
    expect(await stored()).toEqual(["m:1.0:drop", "d2:1.1:drop"]);
  });

  it("removing a set renumbers the later sets without tripping the unique index", async () => {
    await applySetLogSync(
      db.prisma,
      "user-1",
      payload([
        { clientId: "a", setNumber: 1 },
        { clientId: "b", setNumber: 2, setType: "drop" },
        { clientId: "b1", setNumber: 2, setType: "drop", dropIndex: 1 },
        { clientId: "c", setNumber: 3 },
        { clientId: "d", setNumber: 4 },
      ])
    );
    const rows = await db.prisma.setLog.findMany();
    const res = await syncPlan(planRemoveSet(rows, 2));
    expect(res.syncedClientIds.sort()).toEqual(["b", "b1", "c", "d"]);
    expect(await stored()).toEqual(["a:1.0:normal", "c:2.0:normal", "d:3.0:normal"]);
  });

  it("applies a renumbering whatever the order of the batch", async () => {
    await applySetLogSync(
      db.prisma,
      "user-1",
      payload([
        { clientId: "a", setNumber: 1 },
        { clientId: "b", setNumber: 2 },
        { clientId: "c", setNumber: 3 },
      ])
    );
    // Set 1 deleted, later sets shifted down — sent in reverse order, so
    // "c" lands on 2 while "b" still holds it.
    const res = await applySetLogSync(
      db.prisma,
      "user-1",
      payload(
        [
          { clientId: "c", setNumber: 2 },
          { clientId: "b", setNumber: 1 },
        ],
        ["a"]
      )
    );
    expect(res.syncedClientIds.sort()).toEqual(["a", "b", "c"]);
    expect(await stored()).toEqual(["b:1.0:normal", "c:2.0:normal"]);
  });

  it("keeps the exercise's lastSetAt on its newest set, null once emptied", async () => {
    const lastSetAt = async () => (await db.prisma.workoutExercise.findUniqueOrThrow({ where: { id: weId } })).lastSetAt;
    expect(await lastSetAt()).toBeNull();
    await applySetLogSync(db.prisma, "user-1", payload([{ clientId: "a", setNumber: 1 }]));
    expect((await lastSetAt())?.toISOString()).toBe(at);
    await applySetLogSync(db.prisma, "user-1", payload([], ["a"]));
    expect(await lastSetAt()).toBeNull();
  });

  it("acknowledges a deletion even when the row never reached the server", async () => {
    const res = await applySetLogSync(db.prisma, "user-1", payload([], ["ghost"]));
    expect(res.syncedClientIds).toEqual(["ghost"]);
  });

  it("moves a set that already holds the slot to the end instead of losing it", async () => {
    await applySetLogSync(db.prisma, "user-1", payload([{ clientId: "other-device", setNumber: 1 }]));
    await applySetLogSync(
      db.prisma,
      "user-1",
      payload([
        { clientId: "m", setNumber: 1, setType: "drop" },
        { clientId: "d", setNumber: 1, setType: "drop", dropIndex: 1 },
      ])
    );
    expect(await stored()).toEqual(["m:1.0:drop", "d:1.1:drop", "other-device:2.0:normal"]);
  });

  it("ignores another user's workout exercise", async () => {
    const res = await applySetLogSync(db.prisma, "intruder", payload([{ clientId: "a", setNumber: 1 }]));
    expect(res.syncedClientIds).toEqual([]);
    expect(await stored()).toEqual([]);
  });
});

describe("unique (workoutExercise, setNumber, dropIndex)", () => {
  it("refuses two rows on the same step of the same set", async () => {
    await db.prisma.setLog.create({ data: { workoutExerciseId: weId, setNumber: 1, dropIndex: 1, clientId: "x" } });
    await expect(
      db.prisma.setLog.create({ data: { workoutExerciseId: weId, setNumber: 1, dropIndex: 1, clientId: "y" } })
    ).rejects.toThrow();
  });

  it("allows the same set number on another step", async () => {
    await db.prisma.setLog.create({ data: { workoutExerciseId: weId, setNumber: 1, dropIndex: 0, clientId: "x" } });
    await db.prisma.setLog.create({ data: { workoutExerciseId: weId, setNumber: 1, dropIndex: 1, clientId: "y" } });
    expect(await db.prisma.setLog.count()).toBe(2);
  });
});
