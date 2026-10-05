import { describe, expect, it } from "vitest";
import {
  formatStepLoad,
  groupSets,
  nextDropWeight,
  nextSetNumber,
  planAddStep,
  planNewSet,
  planRemoveSet,
  planRemoveStep,
  plannedSetTypeFor,
  resolveDropSteps,
  resolveRightSide,
  sidesOf,
  type EditPlan,
} from "./sets";

type Row = { clientId: string; workoutExerciseId: string; setNumber: number; dropIndex: number; setType: string };
const row = (clientId: string, setNumber: number, dropIndex = 0, setType = dropIndex > 0 ? "drop" : "normal"): Row => ({
  clientId,
  workoutExerciseId: "we",
  setNumber,
  dropIndex,
  setType,
});

/** Applies an edit plan the way the local store does, for asserting on the result. */
function apply(rows: Row[], plan: EditPlan): Row[] {
  const next = rows
    .filter((r) => !plan.remove.includes(r.clientId))
    .map((r) => ({ ...r, ...plan.update.find((u) => u.clientId === r.clientId)?.patch }));
  plan.create.forEach((c, i) => next.push({ clientId: `new-${i}`, workoutExerciseId: "we", ...c }));
  return next.sort((a, b) => a.setNumber - b.setNumber || a.dropIndex - b.dropIndex);
}
const shape = (rows: Row[]) => rows.map((r) => `${r.clientId}:${r.setNumber}.${r.dropIndex}:${r.setType}`);

describe("groupSets", () => {
  it("keeps normal sets exactly one row per set, in setNumber order", () => {
    const rows = [row("b", 2), row("a", 1), row("c", 3)];
    const groups = groupSets(rows);
    expect(groups.map((g) => [g.setNumber, g.setType, g.main.clientId, g.steps.length])).toEqual([
      [1, "normal", "a", 1],
      [2, "normal", "b", 1],
      [3, "normal", "c", 1],
    ]);
  });

  it("gathers the steps of a drop set under their set, main step first", () => {
    const rows = [row("s2", 1, 2, "drop"), row("m", 1, 0, "drop"), row("s1", 1, 1, "drop"), row("n", 2)];
    const [drop, normal] = groupSets(rows);
    expect(drop.setType).toBe("drop");
    expect(drop.main.clientId).toBe("m");
    expect(drop.steps.map((s) => s.clientId)).toEqual(["m", "s1", "s2"]);
    expect(normal.steps).toHaveLength(1);
  });

  it("keeps sets of different exercises apart", () => {
    const rows = [row("a", 1), { ...row("b", 1), workoutExerciseId: "other" }];
    expect(groupSets(rows)).toHaveLength(2);
  });
});

describe("edit planners", () => {
  const dropSet = [row("m1", 1, 0, "drop"), row("d1", 1, 1), row("d2", 1, 2), row("m2", 2), row("m3", 3)];

  it("removing a middle drop step closes the gap", () => {
    const after = apply(dropSet, planRemoveStep(dropSet, "d1"));
    expect(shape(after)).toEqual(["m1:1.0:drop", "d2:1.1:drop", "m2:2.0:normal", "m3:3.0:normal"]);
  });

  it("removing the last drop step turns the set back into a normal set", () => {
    const rows = [row("m1", 1, 0, "drop"), row("d1", 1, 1)];
    expect(shape(apply(rows, planRemoveStep(rows, "d1")))).toEqual(["m1:1.0:normal"]);
  });

  it("removing the main step removes the whole set and renumbers the next ones", () => {
    const after = apply(dropSet, planRemoveStep(dropSet, "m1"));
    expect(shape(after)).toEqual(["m2:1.0:normal", "m3:2.0:normal"]);
  });

  it("removing a set shifts only the later sets", () => {
    const after = apply(dropSet, planRemoveSet(dropSet, 2));
    expect(shape(after)).toEqual(["m1:1.0:drop", "d1:1.1:drop", "d2:1.2:drop", "m3:2.0:normal"]);
  });

  it("adding a step to a normal set makes it a drop set", () => {
    const rows = [row("m1", 1), row("m2", 2)];
    const plan = planAddStep(rows, 2, { reps: 8, weight: 40, rpe: null, repsRight: null, weightRight: null });
    expect(shape(apply(rows, plan))).toEqual(["m1:1.0:normal", "m2:2.0:drop", "new-0:2.1:drop"]);
  });

  it("a new set always takes the number after the highest, even with gaps", () => {
    expect(nextSetNumber([row("a", 1), row("b", 3)])).toBe(4);
    const plan = planNewSet([row("a", 1), row("b", 3)], "drop", [
      { reps: 8, weight: 60, rpe: 8, repsRight: null, weightRight: null },
      { reps: 8, weight: 48, rpe: null, repsRight: null, weightRight: null },
    ]);
    expect(plan.create.map((c) => [c.setNumber, c.dropIndex, c.setType])).toEqual([
      [4, 0, "drop"],
      [4, 1, "drop"],
    ]);
  });

  it("a single-step set is stored as normal even if drop was asked", () => {
    const plan = planNewSet([], "drop", [{ reps: 8, weight: 60, rpe: 8, repsRight: null, weightRight: null }]);
    expect(plan.create).toEqual([
      { reps: 8, weight: 60, rpe: 8, repsRight: null, weightRight: null, setNumber: 1, dropIndex: 0, setType: "normal", unilateral: false },
    ]);
  });
});

describe("drop prefill", () => {
  it("drops by percentage, rounded to the load step", () => {
    expect(nextDropWeight(60, { amount: 20, unit: "percent" }, 2.5)).toBe(47.5);
    expect(nextDropWeight(60, { amount: 20, unit: "percent" }, 1.5)).toBe(48);
  });

  it("drops by kg", () => {
    expect(nextDropWeight(60, { amount: 10, unit: "kg" }, 2.5)).toBe(50);
  });

  it("always drops at least one load step and never below zero", () => {
    expect(nextDropWeight(10, { amount: 5, unit: "percent" }, 2.5)).toBe(7.5);
    expect(nextDropWeight(2, { amount: 10, unit: "kg" }, 1)).toBe(0);
  });

  it("chains each step from the previous one and keeps manual values", () => {
    const steps = resolveDropSteps(
      { reps: 8, weight: 100 },
      [{ reps: null, weight: null }, { reps: 10, weight: null }, { reps: null, weight: 50 }],
      { amount: 20, unit: "percent" },
      2.5
    );
    expect(steps).toEqual([
      { reps: 8, weight: 80 },
      { reps: 10, weight: 65 },
      { reps: 10, weight: 50 },
    ]);
  });
});

describe("plannedSetTypeFor", () => {
  const plan = { plannedSets: 3, plannedSetType: "drop", dropSteps: 3, dropAmount: 20, dropUnit: "percent", dropScope: "last" };

  it("plans the drop on the last set only, or on every set", () => {
    expect([1, 2, 3].map((n) => plannedSetTypeFor(n, plan))).toEqual(["normal", "normal", "drop"]);
    expect([1, 2, 3].map((n) => plannedSetTypeFor(n, { ...plan, dropScope: "all" }))).toEqual(["drop", "drop", "drop"]);
  });

  it("plans nothing special for a normal template", () => {
    expect(plannedSetTypeFor(3, { ...plan, plannedSetType: "normal" })).toBe("normal");
  });
});

describe("unilateral sets", () => {
  const step = (reps: number, weight: number, repsRight: number | null = null, weightRight: number | null = null) => ({
    reps,
    weight,
    rpe: null,
    repsRight,
    weightRight,
  });

  it("a normal set is unchanged: bilateral, no right side, one 'both' side", () => {
    const [row] = planNewSet([], "normal", [step(8, 60, 7, 55)]).create;
    expect(row).toMatchObject({ unilateral: false, repsRight: null, weightRight: null });
    expect(sidesOf(row)).toEqual([{ side: "both", reps: 8, weight: 60 }]);
    expect(formatStepLoad(row)).toBe("60 kg × 8 reps");
  });

  it("a unilateral set keeps both sides on the same row", () => {
    const [row] = planNewSet([], "normal", [step(10, 12, 9, 10)], true).create;
    expect(row).toMatchObject({ unilateral: true, reps: 10, weight: 12, repsRight: 9, weightRight: 10 });
    expect(sidesOf(row)).toEqual([
      { side: "left", reps: 10, weight: 12 },
      { side: "right", reps: 9, weight: 10 },
    ]);
    expect(formatStepLoad(row)).toBe("G 12 kg × 10 / D 10 kg × 9");
  });

  it("unilateral + drop: every step is unilateral with its own sides", () => {
    const plan = planNewSet([], "drop", [step(10, 12, 10, 12), step(10, 9, 10, 9), step(12, 7, 11, 6)], true);
    expect(plan.create.map((c) => [c.dropIndex, c.setType, c.unilateral, c.weight, c.weightRight])).toEqual([
      [0, "drop", true, 12, 12],
      [1, "drop", true, 9, 9],
      [2, "drop", true, 7, 6],
    ]);
  });

  it("a step added to a unilateral set is unilateral; to a bilateral one, it drops the right side", () => {
    const uni = [{ ...row("m", 1, 0, "normal"), unilateral: true }];
    expect(planAddStep(uni, 1, step(10, 9, 9, 8)).create[0]).toMatchObject({ unilateral: true, weightRight: 8 });
    const bi = [row("m", 1)];
    expect(planAddStep(bi, 1, step(10, 9, 9, 8)).create[0]).toMatchObject({ unilateral: false, weightRight: null, repsRight: null });
  });

  const pct20 = { amount: 20, unit: "percent" };
  const untouched = { reps: null, weight: null };

  it("the right side mirrors the left when nothing is edited, drop steps included", () => {
    const left = [
      { reps: 10, weight: 20 },
      { reps: 10, weight: 16 },
    ];
    expect(resolveRightSide(left, [untouched, untouched], [untouched, untouched], pct20, 2)).toEqual(left);
  });

  it("a lighter right side keeps dropping from its own load", () => {
    const left = [
      { reps: 10, weight: 20 },
      { reps: 10, weight: 16 },
      { reps: 10, weight: 12 },
    ];
    const right = resolveRightSide(left, [untouched, untouched, untouched], [{ reps: 9, weight: 15 }, untouched, untouched], pct20, 1);
    expect(right).toEqual([
      { reps: 9, weight: 15 },
      { reps: 9, weight: 12 },
      { reps: 9, weight: 10 },
    ]);
  });

  it("a left step set by hand is mirrored; a right override always wins", () => {
    const left = [
      { reps: 10, weight: 20 },
      { reps: 12, weight: 14 },
    ];
    const byHand = [untouched, { reps: 12, weight: 14 }];
    expect(resolveRightSide(left, byHand, [untouched, untouched], pct20, 2)).toEqual(left);
    expect(resolveRightSide(left, byHand, [untouched, { reps: null, weight: 10 }], pct20, 2)).toEqual([
      { reps: 10, weight: 20 },
      { reps: 12, weight: 10 },
    ]);
  });
});
