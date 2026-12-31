import { z } from "zod";
import { MAX_DISTANCE_KM, MAX_DURATION_SEC, parseTrackMode, TRACK_MODES } from "@/lib/trackMode";

/**
 * Every kind of set the app knows. A set is one or more logged rows sharing
 * a setNumber; `dropIndex` orders them (0 = the main step). Adding a type
 * (warm-up, to-failure…) means adding it here and a label below — storage,
 * grouping and sync already handle any type.
 */
export const SET_TYPES = ["normal", "drop"] as const;
export type SetType = (typeof SET_TYPES)[number];
export const setTypeSchema = z.enum(SET_TYPES);

export const SET_TYPE_LABELS: Record<SetType, string> = {
  normal: "Normale",
  drop: "Dégressive",
};

/** Whether a stored string is one of the known set types. */
export function isSetType(value: string | null | undefined): value is SetType {
  return SET_TYPES.some((t) => t === value);
}

/** Reads a stored type, falling back to "normal" for anything unknown. */
export function parseSetType(value: string | null | undefined): SetType {
  return isSetType(value) ? value : "normal";
}

export const DROP_UNITS = ["percent", "kg"] as const;
export type DropUnit = (typeof DROP_UNITS)[number];
export const DROP_SCOPES = ["last", "all"] as const;
export type DropScope = (typeof DROP_SCOPES)[number];

export const MIN_DROP_STEPS = 2;
export const MAX_DROP_STEPS = 6;

/** How a template plans the sets of one exercise (mirrors WorkoutExercise columns). */
export type SetPlan = {
  plannedSets: number;
  plannedSetType: string;
  /** Steps per drop set, main step included. */
  dropSteps: number;
  dropAmount: number;
  dropUnit: string;
  dropScope: string;
  /** "reps", "duration" or "distance" (see src/lib/trackMode.ts); absent = "reps". */
  trackMode?: string;
  /** "duration" mode: the planned time of each set, in seconds. */
  plannedDurationSec?: number | null;
  /** "distance" mode: the planned distance of each set, in km. */
  plannedDistanceKm?: number | null;
};

export const setPlanSchema = z.object({
  plannedSetType: setTypeSchema,
  dropSteps: z.number().int().min(MIN_DROP_STEPS).max(MAX_DROP_STEPS),
  dropAmount: z.number().min(0).max(500),
  dropUnit: z.enum(DROP_UNITS),
  dropScope: z.enum(DROP_SCOPES),
  trackMode: z.enum(TRACK_MODES),
  plannedDurationSec: z.number().int().min(1).max(MAX_DURATION_SEC).nullable(),
  plannedDistanceKm: z.number().positive().max(MAX_DISTANCE_KM).nullable(),
});

/** How many sets an exercise can plan (as the API accepts). */
export const MAX_PLANNED_SETS = 20;

/** The largest drop between steps, in the plan's unit. */
export function maxDropAmount(unit: string): number {
  return unit === "percent" ? 100 : 500;
}

/** The type a template asks for on a given set number. */
export function plannedSetTypeFor(setNumber: number, plan: SetPlan): SetType {
  const type = parseSetType(plan.plannedSetType);
  if (type !== "drop") return type;
  return plan.dropScope === "all" || setNumber === plan.plannedSets ? "drop" : "normal";
}

/** Rounds to the user's usual load increment (e.g. 1.5 kg plates). */
export function roundToStep(value: number, step: number): number {
  const rounded = step > 0 ? Math.round(value / step) * step : value;
  return Math.round(rounded * 100) / 100;
}

/**
 * Prefill for the step after `previousWeight`: the planned drop, rounded to
 * the load step. Always drops by at least one step so a small percentage on
 * a light weight doesn't round back to the same load.
 */
export function nextDropWeight(
  previousWeight: number,
  drop: { amount: number; unit: string },
  loadStep: number
): number {
  const raw = drop.unit === "kg" ? previousWeight - drop.amount : previousWeight * (1 - drop.amount / 100);
  let next = roundToStep(raw, loadStep);
  if (next >= previousWeight && previousWeight > 0) next = roundToStep(previousWeight - loadStep, loadStep);
  return Math.max(0, next);
}

/** The minimal shape a row needs to be grouped into sets. */
export type SetRowKey = {
  workoutExerciseId: string;
  setNumber: number;
  dropIndex: number;
  setType: string;
};

export type SetGroup<T extends SetRowKey> = {
  workoutExerciseId: string;
  setNumber: number;
  setType: SetType;
  /** The main step (dropIndex 0, or the lowest one if it is missing). */
  main: T;
  /** Every step of the set, main first, in dropIndex order. */
  steps: T[];
};

/**
 * The one place rows become sets. Groups by (workoutExerciseId, setNumber),
 * keeps exercises in first-seen order and sets in setNumber order. A set's
 * type is its main step's type.
 */
export function groupSets<T extends SetRowKey>(rows: readonly T[]): SetGroup<T>[] {
  const exerciseOrder = new Map<string, number>();
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    if (!exerciseOrder.has(row.workoutExerciseId)) exerciseOrder.set(row.workoutExerciseId, exerciseOrder.size);
    const key = `${row.workoutExerciseId}\u0000${row.setNumber}`;
    const steps = groups.get(key);
    if (steps) steps.push(row);
    else groups.set(key, [row]);
  }
  return Array.from(groups.values())
    .map((steps) => {
      steps.sort((a, b) => a.dropIndex - b.dropIndex);
      const main = steps[0];
      return {
        workoutExerciseId: main.workoutExerciseId,
        setNumber: main.setNumber,
        setType: parseSetType(main.setType),
        main,
        steps,
      };
    })
    .sort(
      (a, b) =>
        exerciseOrder.get(a.workoutExerciseId)! - exerciseOrder.get(b.workoutExerciseId)! ||
        a.setNumber - b.setNumber
    );
}

export function isMainStep(row: { dropIndex: number }): boolean {
  return row.dropIndex === 0;
}

/** Number for a new set: after the highest one, so gaps never cause a collision. */
export function nextSetNumber(rows: readonly { setNumber: number }[]): number {
  return rows.reduce((max, r) => Math.max(max, r.setNumber), 0) + 1;
}

// ---------------------------------------------------------------------------
// Edit planners. Pure: given the live rows of ONE workout exercise, they say
// which rows to create, patch and delete so numbering stays dense and every
// step of a set moves together. Callers apply the plan in one transaction.
// ---------------------------------------------------------------------------

/** One step's values. Right-side fields are null on a bilateral set. */
export type StepValues = {
  reps: number | null;
  weight: number | null;
  rpe: number | null;
  repsRight: number | null;
  weightRight: number | null;
  /** A duration set (see src/lib/trackMode.ts): its time, and optional distance. */
  durationSec?: number | null;
  distanceKm?: number | null;
};

export type RowPatch = { clientId: string; patch: Partial<{ setNumber: number; dropIndex: number; setType: SetType }> };

export type EditPlan = {
  create: Array<StepValues & { setNumber: number; dropIndex: number; setType: SetType; unilateral: boolean }>;
  update: RowPatch[];
  remove: string[];
};

type PlannableRow = { clientId: string; setNumber: number; dropIndex: number; setType: string; unilateral?: boolean };

/** Bilateral steps carry no right side, whatever the caller passed. */
function forSides(values: StepValues, unilateral: boolean): StepValues {
  return unilateral ? values : { ...values, repsRight: null, weightRight: null };
}

/** Deletes a whole set and shifts the following sets down by one. */
export function planRemoveSet(rows: readonly PlannableRow[], setNumber: number): EditPlan {
  const plan: EditPlan = { create: [], update: [], remove: [] };
  for (const row of rows) {
    if (row.setNumber === setNumber) plan.remove.push(row.clientId);
    else if (row.setNumber > setNumber) plan.update.push({ clientId: row.clientId, patch: { setNumber: row.setNumber - 1 } });
  }
  return plan;
}

/**
 * Deletes one step. Removing the main step removes the whole set; removing a
 * drop step closes the gap, and a set left with only its main step becomes a
 * normal set again.
 */
export function planRemoveStep(rows: readonly PlannableRow[], clientId: string): EditPlan {
  const target = rows.find((r) => r.clientId === clientId);
  if (!target) return { create: [], update: [], remove: [] };
  if (target.dropIndex === 0) return planRemoveSet(rows, target.setNumber);

  const siblings = rows.filter((r) => r.setNumber === target.setNumber && r.clientId !== clientId);
  const plan: EditPlan = { create: [], update: [], remove: [clientId] };
  const onlyMainLeft = siblings.length === 1;
  for (const row of siblings) {
    const patch: RowPatch["patch"] = {};
    if (row.dropIndex > target.dropIndex) patch.dropIndex = row.dropIndex - 1;
    if (onlyMainLeft && row.setType !== "normal") patch.setType = "normal";
    if (Object.keys(patch).length > 0) plan.update.push({ clientId: row.clientId, patch });
  }
  return plan;
}

/**
 * Appends a drop step to a logged set, turning it into a drop set if needed.
 * The step is unilateral when the set is.
 */
export function planAddStep(rows: readonly PlannableRow[], setNumber: number, values: StepValues): EditPlan {
  const steps = rows.filter((r) => r.setNumber === setNumber);
  if (steps.length === 0) return { create: [], update: [], remove: [] };
  const unilateral = steps.some((s) => s.dropIndex === 0 && s.unilateral);
  const plan: EditPlan = {
    create: [
      {
        ...forSides(values, unilateral),
        setNumber,
        dropIndex: Math.max(...steps.map((s) => s.dropIndex)) + 1,
        setType: "drop",
        unilateral,
      },
    ],
    update: [],
    remove: [],
  };
  for (const row of steps) {
    if (row.setType !== "drop") plan.update.push({ clientId: row.clientId, patch: { setType: "drop" } });
  }
  return plan;
}

/** Rows for a brand-new set, all steps written together, every step on the same sides. */
export function planNewSet(
  rows: readonly { setNumber: number }[],
  setType: SetType,
  steps: readonly StepValues[],
  unilateral = false
): EditPlan {
  const setNumber = nextSetNumber(rows);
  const type: SetType = steps.length > 1 ? setType : setType === "drop" ? "normal" : setType;
  return {
    create: steps.map((s, i) => ({ ...forSides(s, unilateral), setNumber, dropIndex: i, setType: type, unilateral })),
    update: [],
    remove: [],
  };
}

/** The SetPlan fields of a WorkoutExercise row, for passing to the client. */
export function pickSetPlan(we: SetPlan): SetPlan {
  return {
    plannedSets: we.plannedSets,
    plannedSetType: we.plannedSetType,
    dropSteps: we.dropSteps,
    dropAmount: we.dropAmount,
    dropUnit: we.dropUnit,
    dropScope: we.dropScope,
    trackMode: parseTrackMode(we.trackMode),
    plannedDurationSec: we.plannedDurationSec ?? null,
    plannedDistanceKm: we.plannedDistanceKm ?? null,
  };
}

/**
 * Fills in a drop set's steps from the main step: each step left null
 * follows the one before it — same reps, weight dropped by the plan and
 * rounded to the load step. A step the user set by hand keeps its value and
 * becomes the base for the next one.
 */
export function resolveDropSteps(
  main: { reps: number; weight: number | null },
  drafts: readonly { reps: number | null; weight: number | null }[],
  drop: { amount: number; unit: string },
  loadStep: number
): { reps: number; weight: number | null }[] {
  const resolved: { reps: number; weight: number | null }[] = [];
  for (const draft of drafts) {
    const prev = resolved[resolved.length - 1] ?? main;
    resolved.push({
      reps: draft.reps ?? prev.reps,
      weight: draft.weight ?? (prev.weight == null ? null : nextDropWeight(prev.weight, drop, loadStep)),
    });
  }
  return resolved;
}

// ---------------------------------------------------------------------------
// Sides. A unilateral row logs the left side in reps/weight and the right
// side in repsRight/weightRight; a bilateral row has a single "both" side.
// ---------------------------------------------------------------------------

export type Side = "both" | "left" | "right";
export const SIDE_LABELS: Record<Exclude<Side, "both">, string> = { left: "G", right: "D" };

export type SidedRow = {
  unilateral: boolean;
  reps: number | null;
  weight: number | null;
  repsRight: number | null;
  weightRight: number | null;
};

/** A row's sides with their own reps and weight — the one place this split is made. */
export function sidesOf(row: SidedRow): Array<{ side: Side; reps: number | null; weight: number | null }> {
  if (!row.unilateral) return [{ side: "both", reps: row.reps, weight: row.weight }];
  return [
    { side: "left", reps: row.reps, weight: row.weight },
    { side: "right", reps: row.repsRight, weight: row.weightRight },
  ];
}

/**
 * Right-side values for the composer, so a symmetric exercise takes no
 * extra taps. Each value the user left untouched (null override):
 * - main step: mirrors the left side;
 * - drop step: follows the right side's previous step (same reps, weight
 *   dropped by the plan), so a lighter right side keeps dropping from its
 *   own load — unless that left step was set by hand, which is mirrored.
 * With nothing edited, the right side equals the left one.
 */
export function resolveRightSide(
  left: readonly { reps: number; weight: number | null }[],
  leftDrafts: readonly { reps: number | null; weight: number | null }[],
  overrides: readonly { reps: number | null; weight: number | null }[],
  drop: { amount: number; unit: string },
  loadStep: number
): { reps: number; weight: number | null }[] {
  const right: { reps: number; weight: number | null }[] = [];
  left.forEach((l, i) => {
    const prev = right[i - 1];
    const leftByHand = leftDrafts[i] ?? { reps: null, weight: null };
    const followLeftReps = i === 0 || leftByHand.reps != null;
    const followLeftWeight = i === 0 || leftByHand.weight != null || prev.weight == null;
    right.push({
      reps: overrides[i]?.reps ?? (followLeftReps ? l.reps : prev.reps),
      weight:
        overrides[i]?.weight ?? (followLeftWeight ? l.weight : nextDropWeight(prev.weight!, drop, loadStep)),
    });
  });
  return right;
}

/** Reps or a load as shown: a comma for the decimals ("8,5"), a dash for none. */
export function formatAmount(value: number | null): string {
  return value == null ? "–" : String(value).replace(".", ",");
}

/** "60 kg × 8 reps", or "G 12 kg × 10 / D 12 kg × 9" for a unilateral step. */
export function formatStepLoad(row: SidedRow): string {
  const one = (weight: number | null, reps: number | null) => `${formatAmount(weight)} kg × ${formatAmount(reps)}`;
  if (!row.unilateral) return `${one(row.weight, row.reps)} reps`;
  return `${SIDE_LABELS.left} ${one(row.weight, row.reps)} / ${SIDE_LABELS.right} ${one(row.weightRight, row.repsRight)}`;
}
