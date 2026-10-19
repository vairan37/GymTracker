import { describe, expect, it } from "vitest";
import { mergeLocalSets, toStatRows } from "./dataset";
import { dataset, set } from "@/test/statsFixtures";

const ds = dataset(
  {
    w1: { day: "2026-10-01T09:00:00.000Z", exercises: ["bench"] },
    w2: { day: "2026-10-08T09:00:00.000Z", exercises: ["curl"] },
  },
  [set({ we: "w2:curl", n: 1, w: 12, r: 10 }), set({ we: "w1:bench", n: 1, w: 60, r: 8 })]
);

describe("toStatRows", () => {
  it("joins exercise, session and muscle group, oldest first", () => {
    const rows = toStatRows(ds);
    expect(rows.map((r) => r.exerciseId)).toEqual(["bench", "curl"]);
    expect(rows[0]).toMatchObject({ workoutId: "w1", workoutName: "Séance w1", muscle: "pectoraux", equipment: "barbell" });
    expect(rows[0].day).toEqual(new Date("2026-10-01T09:00:00.000Z"));
  });

  it("drops a set whose workout exercise is unknown", () => {
    const rows = toStatRows({ ...ds, sets: [...ds.sets, set({ we: "ghost", n: 1, w: 1, r: 1 })] });
    expect(rows).toHaveLength(2);
  });
});

describe("mergeLocalSets", () => {
  const pending = (s: ReturnType<typeof set>, extra = {}) => ({ ...s, syncedAt: null, ...extra });

  it("adds a set logged offline and replaces an edited one", () => {
    const merged = mergeLocalSets(ds, [
      pending(set({ we: "w1:bench", n: 2, w: 65, r: 6 })),
      pending(set({ we: "w1:bench", n: 1, w: 62.5, r: 8 })),
    ]);
    const bench = merged.sets.filter((s) => s.workoutExerciseId === "w1:bench");
    expect(bench.map((s) => [s.setNumber, s.weight])).toEqual([
      [1, 62.5],
      [2, 65],
    ]);
  });

  it("never counts a set twice when the snapshot and the device both hold it", () => {
    // Same clientId on both sides: pending edit, then synced after the snapshot.
    for (const syncedAt of [null, "2026-10-19T00:05:00.000Z"]) {
      const merged = mergeLocalSets(ds, [{ ...set({ we: "w1:bench", n: 1, w: 62.5, r: 8 }), syncedAt }]);
      const bench = merged.sets.filter((s) => s.clientId === "w1:bench-1-0");
      expect(bench).toHaveLength(1);
      expect(bench[0].weight).toBe(62.5);
      expect(merged.sets).toHaveLength(ds.sets.length);
      expect(toStatRows(merged).filter((r) => r.exerciseId === "bench")).toHaveLength(1);
    }
  });

  it("removes a tombstoned set", () => {
    const merged = mergeLocalSets(ds, [{ ...set({ we: "w2:curl", n: 1, w: 12, r: 10 }), syncedAt: "x", deleted: true }]);
    expect(merged.sets.map((s) => s.workoutExerciseId)).toEqual(["w1:bench"]);
  });

  it("keeps a set synced after the snapshot was built, which the snapshot can't hold yet", () => {
    const merged = mergeLocalSets(ds, [{ ...set({ we: "w1:bench", n: 2, w: 65, r: 6 }), syncedAt: "2026-10-19T00:05:00.000Z" }]);
    expect(merged.sets).toHaveLength(3);
  });

  it("ignores rows synced before the snapshot and rows of unknown workout exercises", () => {
    const merged = mergeLocalSets(ds, [
      { ...set({ we: "w1:bench", n: 1, w: 999, r: 1 }), syncedAt: "2026-10-01T00:00:00.000Z" },
      pending(set({ we: "elsewhere", n: 1, w: 50, r: 5 })),
    ]);
    expect(merged.sets.find((s) => s.workoutExerciseId === "w1:bench")?.weight).toBe(60);
    expect(merged.sets).toHaveLength(2);
  });
});
