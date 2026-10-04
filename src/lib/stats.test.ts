import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ prisma: {} }));
const { summarizeSets, findRecentPr } = await import("./stats");

const r = (setNumber: number, dropIndex: number, weight: number, reps: number, setType = dropIndex > 0 ? "drop" : "normal") => ({
  workoutExerciseId: "we",
  setNumber,
  dropIndex,
  setType,
  weight,
  reps,
});
const weightOf = (row: { weight: number }) => row.weight;

describe("summarizeSets", () => {
  it("normal sets: same numbers as the per-row computation used before", () => {
    const rows = [r(1, 0, 60, 8), r(2, 0, 65, 6), r(3, 0, 70, 3)];
    const s = summarizeSets(rows, weightOf);
    expect(s.sets).toBe(3);
    expect(s.volume).toBe(60 * 8 + 65 * 6 + 70 * 3);
    expect(s.maxWeight).toBe(70);
    expect(s.oneRepMax).toBeCloseTo(Math.max(...rows.map((x) => x.weight * (1 + x.reps / 30))));
    expect(s.prByRange).toEqual({ "1-3": 70, "4-6": 65, "8-12": 60 });
  });

  it("mixed session: volume adds every step, sets count distinct sets, records use main steps", () => {
    const rows = [
      r(1, 0, 60, 8),
      r(2, 0, 70, 8, "drop"),
      r(2, 1, 56, 8),
      r(2, 2, 44, 10),
      r(3, 0, 50, 15),
    ];
    const s = summarizeSets(rows, weightOf);
    expect(s.volume).toBe(60 * 8 + 70 * 8 + 56 * 8 + 44 * 10 + 50 * 15);
    expect(s.sets).toBe(3);
    expect(s.maxWeight).toBe(70);
    expect(s.oneRepMax).toBeCloseTo(70 * (1 + 8 / 30));
    // The 10-rep drop step at 44 kg is not a 8-12 record; the main 70 kg is.
    expect(s.prByRange).toEqual({ "8-12": 70, "15+": 50 });
  });
});

describe("findRecentPr", () => {
  it("ignores drop steps", () => {
    const day = new Date("2026-10-01");
    const base = { exerciseId: "e", exerciseName: "Curl", target: "", equipment: "dumbbell", createdAt: day, workoutId: "w", workoutName: "", day };
    const pr = findRecentPr([
      { ...base, ...r(1, 0, 20, 8, "drop") },
      // A heavier value on a drop step must never count as a record.
      { ...base, ...r(1, 1, 25, 8) },
    ]);
    expect(pr?.weight).toBe(20);
  });
});
