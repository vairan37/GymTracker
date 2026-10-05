import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ prisma: {} }));
const { summarizeSets, findRecentPr } = await import("./stats");

const r = (setNumber: number, dropIndex: number, weight: number, reps: number, setType = dropIndex > 0 ? "drop" : "normal") => ({
  workoutExerciseId: "we",
  setNumber,
  dropIndex,
  setType,
  unilateral: false,
  weight,
  reps,
  repsRight: null as number | null,
  weightRight: null as number | null,
});
/** A unilateral row: left in weight/reps, right in weightRight/repsRight. */
const u = (setNumber: number, dropIndex: number, left: [number, number], right: [number, number], setType = dropIndex > 0 ? "drop" : "normal") => ({
  ...r(setNumber, dropIndex, left[0], left[1], setType),
  unilateral: true,
  weightRight: right[0],
  repsRight: right[1],
});
const weightOf = (weight: number | null) => weight ?? 0;

describe("summarizeSets", () => {
  it("normal sets: same numbers as the per-row computation used before", () => {
    const rows = [r(1, 0, 60, 8), r(2, 0, 65, 6), r(3, 0, 70, 3)];
    const s = summarizeSets(rows, weightOf);
    expect(s.sets).toBe(3);
    expect(s.volume).toBe(60 * 8 + 65 * 6 + 70 * 3);
    expect(s.bilateral?.maxWeight).toBe(70);
    expect(s.bilateral?.oneRepMax).toBeCloseTo(Math.max(...rows.map((x) => x.weight * (1 + x.reps / 30))));
    expect(s.bilateral?.prByRange).toEqual({ "1-3": 70, "4-6": 65, "8-12": 60 });
    expect(s.left).toBeNull();
    expect(s.right).toBeNull();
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
    expect(s.bilateral?.maxWeight).toBe(70);
    expect(s.bilateral?.oneRepMax).toBeCloseTo(70 * (1 + 8 / 30));
    // The 10-rep drop step at 44 kg is not a 8-12 record; the main 70 kg is.
    expect(s.bilateral?.prByRange).toEqual({ "8-12": 70, "15+": 50 });
  });
});

describe("summarizeSets — unilateral", () => {
  it("volume adds both sides; records stay per side", () => {
    const s = summarizeSets([u(1, 0, [12, 10], [10, 9]), u(2, 0, [12, 8], [12, 8])], weightOf);
    expect(s.volume).toBe(12 * 10 + 10 * 9 + 12 * 8 + 12 * 8);
    expect(s.sets).toBe(2);
    expect(s.bilateral).toBeNull();
    expect(s.left).toEqual({ maxWeight: 12, oneRepMax: expect.closeTo(12 * (1 + 10 / 30)), prByRange: { "8-12": 12 } });
    expect(s.right?.maxWeight).toBe(12);
    expect(s.right?.prByRange).toEqual({ "8-12": 12 });
  });

  it("unilateral + drop: volume adds every step on both sides, records read the main step", () => {
    const rows = [u(1, 0, [12, 10], [10, 10], "drop"), u(1, 1, [9, 10], [7.5, 10]), u(1, 2, [7, 12], [6, 11])];
    const s = summarizeSets(rows, weightOf);
    expect(s.volume).toBe(12 * 10 + 10 * 10 + 9 * 10 + 7.5 * 10 + 7 * 12 + 6 * 11);
    expect(s.sets).toBe(1);
    expect(s.left?.maxWeight).toBe(12);
    expect(s.right?.maxWeight).toBe(10);
    // The 12-rep drop step is lighter: it must not become the 8-12 record.
    expect(s.left?.prByRange).toEqual({ "8-12": 12 });
  });

  it("mixed session: one volume, never a side compared with a bilateral set", () => {
    const rows = [r(1, 0, 20, 8), u(2, 0, [12, 10], [12, 10]), r(3, 0, 22, 6)];
    const s = summarizeSets(rows, weightOf);
    expect(s.volume).toBe(20 * 8 + 12 * 10 * 2 + 22 * 6);
    expect(s.sets).toBe(3);
    expect(s.bilateral?.maxWeight).toBe(22);
    expect(s.left?.maxWeight).toBe(12);
    expect(s.right?.maxWeight).toBe(12);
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

  it("keeps unilateral records apart from bilateral ones", () => {
    const old = new Date("2026-09-01");
    const recent = new Date("2026-10-01");
    const base = { exerciseId: "e", exerciseName: "Curl", target: "", equipment: "dumbbell", workoutId: "w", workoutName: "" };
    const pr = findRecentPr([
      { ...base, ...r(1, 0, 30, 8), createdAt: old, day: old },
      // 14 kg per arm is far below the 30 kg bilateral record, yet it is the
      // first — so a record — on the left side.
      { ...base, ...u(1, 0, [14, 8], [12, 8]), createdAt: recent, day: recent },
    ]);
    expect(pr).toMatchObject({ weight: 14, side: "left" });
  });
});
