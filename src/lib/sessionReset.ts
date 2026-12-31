import { pickSetPlan, type SetPlan } from "@/lib/sets";

/** What the reset needs of a workout exercise, in a session or its template. */
export type ResetRow = SetPlan & { id: string; exerciseId: string; order: number };

export type TemplateReset = {
  /** The session differs from its template: the reset has something to do. */
  changed: boolean;
  /** Session rows kept, with their sets, moved to the template's place and plan. */
  keep: { id: string; order: number; plan: SetPlan; from: string }[];
  /** Session rows not in the template (added or changed), deleted with their sets. */
  remove: string[];
  /** Template exercises missing from the session (removed or changed), created empty. */
  create: { exerciseId: string; order: number; plan: SetPlan; from: string }[];
};

// Compared normalized: a row from before duration exercises has no trackMode, which is "reps".
const samePlan = (a: SetPlan, b: SetPlan) => {
  const pa = pickSetPlan(a);
  const pb = pickSetPlan(b);
  return (Object.keys(pa) as (keyof SetPlan)[]).every((k) => pa[k] === pb[k]);
};

/**
 * Brings a running session back to its template, exactly: each template
 * exercise takes the session row of the same exercise (in order, so its sets
 * stay), or a new empty one; every other session row goes.
 */
export function planTemplateReset(session: readonly ResetRow[], template: readonly ResetRow[]): TemplateReset {
  const unused = [...session].sort((a, b) => a.order - b.order);
  // Positions compared by rank: orders can have gaps after edits.
  const rank = new Map(unused.map((s, i) => [s.id, i]));
  const keep: TemplateReset["keep"] = [];
  const create: TemplateReset["create"] = [];
  let changed = session.length !== template.length;
  [...template]
    .sort((a, b) => a.order - b.order)
    .forEach((t, order) => {
      const plan = pickSetPlan(t);
      const i = unused.findIndex((s) => s.exerciseId === t.exerciseId);
      if (i === -1) {
        create.push({ exerciseId: t.exerciseId, order, plan, from: t.id });
        changed = true;
        return;
      }
      const [s] = unused.splice(i, 1);
      if (rank.get(s.id) !== order || !samePlan(s, t)) changed = true;
      keep.push({ id: s.id, order, plan, from: t.id });
    });
  if (unused.length > 0) changed = true;
  return { changed, keep, remove: unused.map((s) => s.id), create };
}
