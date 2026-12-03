import { describe, expect, it } from "vitest";
import { exerciseSummaries } from "./aggregate";
import {
  exercisesBySession,
  keepSelectedOption,
  prsBySession,
  sortExerciseTable,
  weeklySetsByMuscle,
  type ExerciseTableSort,
} from "./desktop";
import { toStatRows } from "./dataset";
import { dataset, set } from "@/test/statsFixtures";

const day = (d: number, m = 10) => `2026-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}T18:00:00+02:00`;
const today = new Date("2026-10-19T20:00:00+02:00"); // Monday 19 Oct is the start of its week

/** Same fixture as aggregate.test.ts. */
const ds = dataset(
  {
    w1: { day: day(5), exercises: ["bench", "curl"] },
    w2: { day: day(7), exercises: ["bench", "pullup"] },
    w3: { day: day(12), exercises: ["bench", "curl"] },
    w4: { day: day(19), exercises: ["curl"] },
  },
  [
    set({ we: "w1:bench", n: 1, w: 60, r: 8 }),
    set({ we: "w1:bench", n: 2, w: 70, r: 5 }),
    set({ we: "w1:curl", n: 1, w: 12, r: 10, right: [10, 10] }),
    set({ we: "w2:bench", n: 1, w: 72.5, r: 3 }),
    set({ we: "w2:bench", n: 2, w: 60, r: 8, type: "drop" }),
    set({ we: "w2:bench", n: 2, w: 45, r: 10, drop: 1 }),
    set({ we: "w2:pullup", n: 1, w: null, r: 8 }),
    set({ we: "w3:bench", n: 1, w: 70, r: 6 }),
    set({ we: "w3:curl", n: 1, w: 14, r: 8, right: [12, 8] }),
    set({ we: "w4:curl", n: 1, w: 30, r: 8 }),
  ],
  { bodyWeightKg: 80 }
);
const rows = toStatRows(ds);
const bw = 80;

describe("weeklySetsByMuscle", () => {
  it("lists muscles per week, cardio out, forearms only when worked", () => {
    const { weeks, muscles } = weeklySetsByMuscle(rows, today, 3);
    expect(weeks.map((w) => w.key)).toEqual(["2026-10-05", "2026-10-12", "2026-10-19"]);
    expect(muscles.map((m) => m.slug)).not.toContain("cardio");
    expect(muscles.map((m) => m.slug)).not.toContain("avant-bras");
    expect(muscles).toHaveLength(10);
    expect(muscles.find((m) => m.slug === "pectoraux")!.sets).toEqual([4, 1, 0]);
    expect(muscles.find((m) => m.slug === "biceps")!.sets).toEqual([1, 1, 1]);
  });
});

describe("prsBySession", () => {
  it("counts PRs per session, the first session of an exercise being a baseline", () => {
    // bench: w1 70 (baseline), w2 72.5 (PR), w3 70 ; curl: w1 G12 (baseline), w3 G14 (PR), w4 bilateral 30 (baseline of its mode)
    expect(Object.fromEntries(prsBySession(rows, bw))).toEqual({ w2: 1, w3: 1 });
  });
});

describe("exercisesBySession", () => {
  it("counts distinct exercises per session", () => {
    expect(Object.fromEntries(exercisesBySession(rows))).toEqual({ w1: 2, w2: 2, w3: 2, w4: 1 });
  });
});

describe("sortExerciseTable", () => {
  it("sorts the table, missing values last both ways", () => {
    const list = exerciseSummaries(rows, bw);
    const ids = (s: ExerciseTableSort) => sortExerciseTable(list, s).map((e) => e.exerciseId);
    expect(ids({ key: "load", desc: true })).toEqual(["pullup", "bench", "curl"]);
    expect(ids({ key: "load", desc: false })).toEqual(["curl", "bench", "pullup"]);
    expect(ids({ key: "progression", desc: true }).at(-1)).toBe("pullup"); // one session: no progression
    expect(ids({ key: "progression", desc: false }).at(-1)).toBe("pullup");
    expect(ids({ key: "name", desc: false })).toEqual(["curl", "bench", "pullup"]); // Curl, Développé, Traction
  });
});

describe("keepSelectedOption", () => {
  const options = [{ value: "dos", label: "Dos" }];
  it("keeps a selected value the period no longer offers, so it shows and can be cleared", () => {
    expect(keepSelectedOption(options, "pectoraux", (v) => `${v} (aucun)`)).toEqual([
      { value: "dos", label: "Dos" },
      { value: "pectoraux", label: "pectoraux (aucun)" },
    ]);
  });
  it("changes nothing when the value is offered or empty", () => {
    expect(keepSelectedOption(options, "dos", (v) => v)).toEqual(options);
    expect(keepSelectedOption(options, "", (v) => v)).toEqual(options);
  });
});
