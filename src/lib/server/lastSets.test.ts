import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "@/test/sqlite";
import { getLastSetsByExercise, LAST_SETS_SQL, lastSetsArgs } from "./lastSets";
import { refreshLastSetAt } from "./setLogSync";

let db: Awaited<ReturnType<typeof createTestDb>>;
beforeEach(async () => {
  db = await createTestDb();
  for (const u of ["me", "other"]) {
    await db.prisma.user.create({ data: { id: u, email: `${u}@t`, passwordHash: "x" } });
  }
});
afterEach(() => db.cleanup());

async function exercise(id: string) {
  await db.prisma.exercise.create({
    data: {
      id, name: id, category: "", bodyPart: "", equipment: "dumbbell", target: "", muscleGroup: "",
      secondaryMuscles: [], instructionsFr: "", instructionStepsFr: [], image: "", gifUrl: "", attribution: "",
    },
  });
}

type Step = { reps: number; weight: number; repsRight?: number; weightRight?: number };
type LoggedSet = { type?: "normal" | "drop"; unilateral?: boolean; steps: Step[] };

let clock = Date.parse("2026-09-01T10:00:00Z");
/** A session of `exerciseId` with these sets, logged the way the sync does it. */
async function session(userId: string, exerciseId: string, sets: LoggedSet[]) {
  const workout = await db.prisma.workout.create({ data: { userId, name: "S", date: new Date(clock) } });
  const we = await db.prisma.workoutExercise.create({
    data: { workoutId: workout.id, userId, exerciseId, order: 0, plannedSets: sets.length || 3 },
  });
  for (const [i, set] of sets.entries()) {
    for (const [dropIndex, st] of set.steps.entries()) {
      clock += 60_000;
      await db.prisma.setLog.create({
        data: {
          workoutExerciseId: we.id, clientId: `${we.id}-${i}-${dropIndex}`, setNumber: i + 1, dropIndex,
          setType: set.type ?? "normal", unilateral: set.unilateral ?? false,
          reps: st.reps, weight: st.weight, repsRight: st.repsRight ?? null, weightRight: st.weightRight ?? null,
          createdAt: new Date(clock),
        },
      });
    }
  }
  await refreshLastSetAt(db.prisma, we.id);
  clock += 86_400_000;
  return workout.id;
}

const lookup = (exerciseIds: string[], exclude = "none", userId = "me") =>
  getLastSetsByExercise(db.prisma, userId, exclude, exerciseIds);

describe("getLastSetsByExercise", () => {
  it("an exercise never done is absent", async () => {
    await exercise("curl");
    expect((await lookup(["curl"])).has("curl")).toBe(false);
  });

  it("normal sets: the latest session's sets, in order", async () => {
    await exercise("bench");
    await session("me", "bench", [{ steps: [{ reps: 8, weight: 60 }] }]);
    await session("me", "bench", [{ steps: [{ reps: 8, weight: 62.5 }] }, { steps: [{ reps: 6, weight: 65 }] }]);
    expect((await lookup(["bench"])).get("bench")).toEqual([
      { setNumber: 1, setType: "normal", unilateral: false, steps: [{ reps: 8, weight: 62.5, repsRight: null, weightRight: null }] },
      { setNumber: 2, setType: "normal", unilateral: false, steps: [{ reps: 6, weight: 65, repsRight: null, weightRight: null }] },
    ]);
  });

  it("drop set: every step comes back", async () => {
    await exercise("ext");
    await session("me", "ext", [{ type: "drop", steps: [{ reps: 12, weight: 40 }, { reps: 10, weight: 32 }, { reps: 8, weight: 25 }] }]);
    const [set] = (await lookup(["ext"])).get("ext")!;
    expect(set.setType).toBe("drop");
    expect(set.steps.map((s) => [s.weight, s.reps])).toEqual([[40, 12], [32, 10], [25, 8]]);
  });

  it("unilateral: left and right sides come back", async () => {
    await exercise("raise");
    await session("me", "raise", [{ unilateral: true, steps: [{ reps: 12, weight: 8, repsRight: 10, weightRight: 7 }] }]);
    const [set] = (await lookup(["raise"])).get("raise")!;
    expect(set).toEqual({
      setNumber: 1, setType: "normal", unilateral: true,
      steps: [{ reps: 12, weight: 8, repsRight: 10, weightRight: 7 }],
    });
  });

  it("unilateral + drop: every step with both sides", async () => {
    await exercise("curl");
    await session("me", "curl", [
      { type: "drop", unilateral: true, steps: [{ reps: 10, weight: 12, repsRight: 9, weightRight: 10 }, { reps: 10, weight: 9, repsRight: 9, weightRight: 7.5 }] },
    ]);
    const [set] = (await lookup(["curl"])).get("curl")!;
    expect(set).toMatchObject({ setType: "drop", unilateral: true });
    expect(set.steps).toEqual([
      { reps: 10, weight: 12, repsRight: 9, weightRight: 10 },
      { reps: 10, weight: 9, repsRight: 9, weightRight: 7.5 },
    ]);
  });

  it("skips the current session, other users and emptied exercises", async () => {
    await exercise("bench");
    await session("me", "bench", [{ steps: [{ reps: 5, weight: 70 }] }]);
    await session("other", "bench", [{ steps: [{ reps: 5, weight: 200 }] }]);
    const current = await session("me", "bench", [{ steps: [{ reps: 5, weight: 72.5 }] }]);
    // A later session whose sets were all deleted: lastSetAt back to null.
    const emptied = await session("me", "bench", [{ steps: [{ reps: 1, weight: 999 }] }]);
    await db.prisma.setLog.deleteMany({ where: { workoutExercise: { workoutId: emptied } } });
    const we = await db.prisma.workoutExercise.findFirstOrThrow({ where: { workoutId: emptied } });
    await refreshLastSetAt(db.prisma, we.id);

    expect((await lookup(["bench"], current)).get("bench")![0].steps[0].weight).toBe(70);
  });

  it("runs one query whatever the number of exercises", async () => {
    const ids = Array.from({ length: 10 }, (_, i) => `ex${i}`);
    for (const id of ids) {
      await exercise(id);
      await session("me", id, [{ steps: [{ reps: 8, weight: 20 }] }]);
    }
    let calls = 0;
    const counting = {
      $queryRawUnsafe: ((...args: Parameters<typeof db.prisma.$queryRawUnsafe>) => {
        calls++;
        return db.prisma.$queryRawUnsafe(...args);
      }) as typeof db.prisma.$queryRawUnsafe,
    };
    await getLastSetsByExercise(counting, "me", "none", ids.slice(0, 1));
    expect(calls).toBe(1);
    const all = await getLastSetsByExercise(counting, "me", "none", ids);
    expect(calls).toBe(2);
    expect(all.size).toBe(10);
  });

  it("seeks the (userId, exerciseId, lastSetAt) index instead of scanning tables", async () => {
    const plan = await db.client.execute({
      sql: `EXPLAIN QUERY PLAN ${LAST_SETS_SQL}`,
      args: [...lastSetsArgs("me", "none", ["a", "b"])],
    });
    const details = plan.rows.map((r) => String(r.detail));
    expect(details.some((d) => d.includes("WorkoutExercise_userId_exerciseId_lastSetAt_idx"))).toBe(true);
    expect(details.some((d) => /SCAN (we|last|s)\b/.test(d) && !d.includes("USING"))).toBe(false);
    expect(details.some((d) => /SCAN "?(WorkoutExercise|SetLog)"?/.test(d))).toBe(false);
  });
});
