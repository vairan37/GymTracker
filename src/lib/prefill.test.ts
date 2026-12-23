import { describe, expect, it } from "vitest";
import { composerDefaults, durationDefaults, type SetSource } from "./prefill";
import type { SetPlan } from "./sets";

const plan = (over: Partial<SetPlan> = {}): SetPlan => ({
  plannedSets: 3,
  plannedSetType: "normal",
  dropSteps: 3,
  dropAmount: 20,
  dropUnit: "percent",
  dropScope: "last",
  ...over,
});
const step = (reps: number, weight: number | null, repsRight: number | null = null, weightRight: number | null = null) => ({
  reps,
  weight,
  repsRight,
  weightRight,
});
const set = (setNumber: number, s: Partial<SetSource> & Pick<SetSource, "steps">) => ({
  setNumber,
  setType: s.setType ?? "normal",
  unilateral: s.unilateral ?? false,
  steps: s.steps,
});

describe("composerDefaults", () => {
  it("never done: nothing to start from, inputs unchanged", () => {
    expect(composerDefaults({ setNumber: 1, plan: plan(), previous: null, history: [] })).toEqual({
      main: null,
      unilateral: false,
      right: { reps: null, weight: null },
      drops: [],
    });
  });

  it("never done with a drop plan: steps come from the plan", () => {
    const d = composerDefaults({ setNumber: 1, plan: plan({ plannedSetType: "drop", dropScope: "all" }), previous: null, history: [] });
    expect(d.drops).toHaveLength(2);
    expect(d.drops.every((s) => s.weight == null && s.reps == null)).toBe(true);
  });

  it("normal set: load and reps from last time", () => {
    const d = composerDefaults({ setNumber: 1, plan: plan(), previous: null, history: [set(1, { steps: [step(8, 60)] })] });
    expect(d).toEqual({ main: { reps: 8, weight: 60 }, unilateral: false, right: { reps: null, weight: null }, drops: [] });
  });

  it("same set number last time wins, then this session's previous set, then last time's last set", () => {
    const history = [set(1, { steps: [step(10, 60)] }), set(2, { steps: [step(8, 65)] })];
    const previous = { setType: "normal" as const, unilateral: false, steps: [step(10, 62.5)] };
    expect(composerDefaults({ setNumber: 2, plan: plan(), previous, history }).main).toEqual({ reps: 8, weight: 65 });
    expect(composerDefaults({ setNumber: 3, plan: plan(), previous, history }).main).toEqual({ reps: 10, weight: 62.5 });
    expect(composerDefaults({ setNumber: 3, plan: plan(), previous: null, history }).main).toEqual({ reps: 8, weight: 65 });
  });

  it("drop set: every step comes back as logged", () => {
    const history = [set(1, { setType: "drop", steps: [step(12, 40), step(10, 32), step(8, 25)] })];
    const d = composerDefaults({ setNumber: 1, plan: plan(), previous: null, history });
    expect(d.main).toEqual({ reps: 12, weight: 40 });
    expect(d.drops).toEqual([
      { reps: 10, weight: 32, repsRight: null, weightRight: null },
      { reps: 8, weight: 25, repsRight: null, weightRight: null },
    ]);
  });

  it("unilateral: both sides; an equal side stays linked, a different one is kept", () => {
    const even = composerDefaults({ setNumber: 1, plan: plan(), previous: null, history: [set(1, { unilateral: true, steps: [step(12, 8, 12, 8)] })] });
    expect(even).toMatchObject({ unilateral: true, main: { reps: 12, weight: 8 }, right: { reps: null, weight: null } });
    const uneven = composerDefaults({ setNumber: 1, plan: plan(), previous: null, history: [set(1, { unilateral: true, steps: [step(12, 8, 10, 7)] })] });
    expect(uneven.right).toEqual({ reps: 10, weight: 7 });
  });

  it("unilateral + drop: every step with both sides", () => {
    const history = [
      set(1, { setType: "drop", unilateral: true, steps: [step(10, 12, 9, 10), step(10, 9, 10, 9), step(12, 7, 11, 6)] }),
    ];
    const d = composerDefaults({ setNumber: 1, plan: plan(), previous: null, history });
    expect(d).toMatchObject({ unilateral: true, main: { reps: 10, weight: 12 }, right: { reps: 9, weight: 10 } });
    expect(d.drops).toEqual([
      { reps: 10, weight: 9, repsRight: null, weightRight: null },
      { reps: 12, weight: 7, repsRight: 11, weightRight: 6 },
    ]);
  });

  it("a template's planned type decides whether the set is a drop set", () => {
    const history = [set(1, { setType: "drop", steps: [step(10, 40), step(10, 32)] }), set(2, { steps: [step(8, 45)] })];
    // Planned "drop on the last set" (3): set 1 is normal even though it was a drop set last time.
    const p = plan({ plannedSetType: "drop", dropScope: "last", plannedSets: 3 });
    expect(composerDefaults({ setNumber: 1, plan: p, previous: null, history }).drops).toEqual([]);
    // Set 3 is planned as drop, last time's set 3 doesn't exist: steps from the plan.
    expect(composerDefaults({ setNumber: 3, plan: p, previous: null, history }).drops).toHaveLength(2);
  });

  it("this session's previous drop set: same step count, re-derived from the main inputs", () => {
    const previous = { setType: "drop" as const, unilateral: false, steps: [step(10, 40), step(10, 32), step(10, 25)] };
    const d = composerDefaults({ setNumber: 2, plan: plan(), previous, history: [] });
    expect(d.drops).toEqual([
      { reps: null, weight: null, repsRight: null, weightRight: null },
      { reps: null, weight: null, repsRight: null, weightRight: null },
    ]);
  });

  it("bodyweight exercise: starts from the current body weight, not last time's", () => {
    // Pull-ups logged at 70 kg; the user now weighs 75 kg.
    const history = [set(1, { steps: [step(8, 70)] })];
    const d = composerDefaults({ setNumber: 1, plan: plan(), previous: null, history, bodyWeightKg: 75 });
    expect(d.main).toEqual({ reps: 8, weight: 75 });
  });

  it("bodyweight exercise never done: starts from the body weight", () => {
    const d = composerDefaults({ setNumber: 1, plan: plan(), previous: null, history: [], bodyWeightKg: 75 });
    expect(d.main).toEqual({ reps: null, weight: 75 });
  });

  it("bodyweight unilateral: the right side follows the body weight too", () => {
    const history = [set(1, { unilateral: true, steps: [step(8, 70, 6, 70)] })];
    const d = composerDefaults({ setNumber: 1, plan: plan(), previous: null, history, bodyWeightKg: 75 });
    expect(d.right).toEqual({ reps: 6, weight: null });
  });
});

describe("durationDefaults", () => {
  const history = [
    { setNumber: 1, durationSec: 1500, distanceKm: 4 },
    { setNumber: 2, durationSec: 300, distanceKm: null },
  ];

  it("follows this session's previous set first", () => {
    expect(
      durationDefaults({ setNumber: 2, plannedDurationSec: 1200, previous: { durationSec: 600, distanceKm: 1.5 }, history, fallbackSec: 45 })
    ).toEqual({ durationSec: 600, distanceKm: 1.5 });
  });

  it("then the planned time, with last time's distance", () => {
    expect(durationDefaults({ setNumber: 1, plannedDurationSec: 1200, previous: null, history, fallbackSec: 45 })).toEqual({
      durationSec: 1200,
      distanceKm: 4,
    });
  });

  it("then last time's set, and the fallback when there is nothing", () => {
    expect(durationDefaults({ setNumber: 2, plannedDurationSec: null, previous: null, history, fallbackSec: 45 })).toEqual({
      durationSec: 300,
      distanceKm: null,
    });
    expect(durationDefaults({ setNumber: 1, plannedDurationSec: null, previous: null, history: [], fallbackSec: 45 })).toEqual({
      durationSec: 45,
      distanceKm: null,
    });
  });

  it("ignores last time's sets logged in reps", () => {
    expect(
      durationDefaults({ setNumber: 1, plannedDurationSec: null, previous: { durationSec: null }, history: [{ setNumber: 1 }], fallbackSec: 45 })
    ).toEqual({ durationSec: 45, distanceKm: null });
  });
});
