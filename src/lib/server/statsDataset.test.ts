import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ prisma: {} }));
const { toStatsDataset } = await import("./statsDataset");
const { STATS_DATASET_VERSION, toStatRows } = await import("@/lib/stats");

const exercise = { id: "bench", name: "Bench", target: "pectorals", bodyPart: "chest", equipment: "barbell", image: "" };
const log = (setNumber: number) => ({
  clientId: `c${setNumber}`,
  setNumber,
  setType: "normal",
  dropIndex: 0,
  unilateral: false,
  reps: 8,
  weight: 60,
  repsRight: null,
  weightRight: null,
  createdAt: new Date("2026-10-01T10:00:00.000Z"),
});

describe("toStatsDataset", () => {
  const now = new Date("2026-10-19T00:00:00.000Z");
  const ds = toStatsDataset("u1", { weeklyGoal: 3, bodyWeightKg: 80, units: "kg" }, [
    { id: "w1", name: "Push", date: null, createdAt: new Date("2026-10-01T09:00:00.000Z"), exercises: [{ id: "we1", exercise, setLogs: [log(1), log(2)] }] },
    // A session with an exercise but nothing logged yet: kept so offline sets can join it.
    { id: "w2", name: "Pull", date: new Date("2026-10-05T09:00:00.000Z"), createdAt: now, exercises: [{ id: "we2", exercise, setLogs: [] }] },
  ], now);

  it("is versioned, owned and dated", () => {
    expect(ds).toMatchObject({ version: STATS_DATASET_VERSION, userId: "u1", generatedAt: now.toISOString() });
  });

  it("uses the workout date, else its creation date", () => {
    expect(ds.sessions.w1.day).toBe("2026-10-01T09:00:00.000Z");
    expect(ds.sessions.w2.day).toBe("2026-10-05T09:00:00.000Z");
  });

  it("keeps every workout exercise and serializes sets as JSON-safe values", () => {
    expect(Object.keys(ds.workoutExercises)).toEqual(["we1", "we2"]);
    expect(ds.sets).toHaveLength(2);
    expect(ds.sets[0]).toMatchObject({ workoutExerciseId: "we1", createdAt: "2026-10-01T10:00:00.000Z" });
    expect(JSON.parse(JSON.stringify(ds))).toEqual(ds);
    expect(toStatRows(ds)).toHaveLength(2);
  });
});
