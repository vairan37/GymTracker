import { describe, expect, it } from "vitest";
import { planTemplateReset, type ResetRow } from "./sessionReset";

const plan = {
  plannedSets: 3,
  plannedSetType: "normal",
  dropSteps: 3,
  dropAmount: 20,
  dropUnit: "percent",
  dropScope: "last",
  trackMode: "reps",
  plannedDurationSec: null,
  plannedDistanceKm: null,
};
const row = (id: string, exerciseId: string, order: number, extra: Partial<ResetRow> = {}): ResetRow => ({ id, exerciseId, order, ...plan, ...extra });

// Template Push: bench, fly, dip.
const template = [row("t1", "bench", 0), row("t2", "fly", 1), row("t3", "dip", 2)];

describe("planTemplateReset", () => {
  it("leaves an untouched session alone", () => {
    const session = [row("s1", "bench", 0), row("s2", "fly", 1), row("s3", "dip", 2)];
    expect(planTemplateReset(session, template)).toMatchObject({ changed: false, remove: [], create: [] });
  });

  it("keeps the template's exercises, drops the added and changed ones, brings back the removed ones", () => {
    // fly changed into pec deck, dip removed, push-up added.
    const session = [row("s1", "bench", 0), row("s2", "pecdeck", 1), row("s4", "pushup", 2)];
    const r = planTemplateReset(session, template);
    expect(r.changed).toBe(true);
    expect(r.keep).toEqual([{ id: "s1", order: 0, plan, from: "t1" }]);
    expect(r.remove.sort()).toEqual(["s2", "s4"]);
    expect(r.create).toEqual([{ exerciseId: "fly", order: 1, plan, from: "t2" }, { exerciseId: "dip", order: 2, plan, from: "t3" }]);
  });

  it("puts the exercises back in the template's order", () => {
    const session = [row("s3", "dip", 0), row("s1", "bench", 1), row("s2", "fly", 2)];
    const r = planTemplateReset(session, template);
    expect(r.changed).toBe(true);
    expect(r.keep).toEqual([{ id: "s1", order: 0, plan, from: "t1" }, { id: "s2", order: 1, plan, from: "t2" }, { id: "s3", order: 2, plan, from: "t3" }]);
    expect(r.remove).toEqual([]);
  });

  it("restores the template's set plan", () => {
    const session = [row("s1", "bench", 0, { plannedSets: 5 }), row("s2", "fly", 1), row("s3", "dip", 2)];
    const r = planTemplateReset(session, template);
    expect(r.changed).toBe(true);
    expect(r.keep[0]).toEqual({ id: "s1", order: 0, plan, from: "t1" });
  });

  it("sees an untouched session as such when the template's orders have gaps", () => {
    const gappy = [row("t1", "bench", 0), row("t2", "fly", 2), row("t3", "dip", 5)];
    const session = [row("s1", "bench", 0), row("s2", "fly", 2), row("s3", "dip", 5)];
    expect(planTemplateReset(session, gappy).changed).toBe(false);
  });

  it("matches a repeated exercise once per occurrence", () => {
    const twice = [row("t1", "bench", 0), row("t2", "bench", 1)];
    const r = planTemplateReset([row("s1", "bench", 0)], twice);
    expect(r.keep).toEqual([{ id: "s1", order: 0, plan, from: "t1" }]);
    expect(r.create).toEqual([{ exerciseId: "bench", order: 1, plan, from: "t2" }]);
  });
});

describe("planTemplateReset and duration exercises", () => {
  const base = { plannedSets: 1, plannedSetType: "normal", dropSteps: 3, dropAmount: 20, dropUnit: "percent", dropScope: "last" };

  it("treats a row without trackMode as reps", () => {
    const plan = planTemplateReset(
      [{ ...base, id: "s", exerciseId: "bench", order: 0 }],
      [{ ...base, trackMode: "reps", plannedDurationSec: null, id: "t", exerciseId: "bench", order: 0 }]
    );
    expect(plan.changed).toBe(false);
  });

  it("brings back the template's duration plan", () => {
    const plan = planTemplateReset(
      [{ ...base, trackMode: "duration", plannedDurationSec: 600, id: "s", exerciseId: "run", order: 0 }],
      [{ ...base, trackMode: "duration", plannedDurationSec: 1200, id: "t", exerciseId: "run", order: 0 }]
    );
    expect(plan.changed).toBe(true);
    expect(plan.keep[0].plan).toMatchObject({ trackMode: "duration", plannedDurationSec: 1200 });
  });
});
