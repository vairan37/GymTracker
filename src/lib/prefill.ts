import { parseSetType, plannedSetTypeFor, type SetPlan, type SetType } from "@/lib/sets";

/** A logged set to start the next one from: this session's previous set, or a set from last time. */
export type SetSource = {
  setType: SetType;
  unilateral: boolean;
  /** Main step first, then the drop steps. */
  steps: ReadonlyArray<{ reps: number | null; weight: number | null; repsRight: number | null; weightRight: number | null }>;
};

/** Composer drop step: null values are derived (left from the previous step, right from the left). */
export type DraftStep = { reps: number | null; weight: number | null; repsRight: number | null; weightRight: number | null };

export type ComposerDefaults = {
  /** Main step values to start from; null when there is nothing to start from (keep the current inputs). */
  main: { reps: number | null; weight: number | null } | null;
  unilateral: boolean;
  /** Right-side overrides of the main step; null mirrors the left side. */
  right: { reps: number | null; weight: number | null };
  drops: DraftStep[];
};

const EMPTY_STEP: DraftStep = { reps: null, weight: null, repsRight: null, weightRight: null };

/** Only a side that differs is an override; an equal one stays linked to the left. */
const differs = (right: number | null, left: number | null) => (right !== left ? right : null);

/**
 * What the composer starts a set with. The source, in order:
 * 1. the same set number last time — redoing last session set by set;
 * 2. the previous set of this session;
 * 3. the last set of last time.
 * A template that plans a set type decides whether this set is a drop set;
 * otherwise the source does. A drop set from last time comes back with all
 * its steps as logged (both sides when unilateral); one from this session
 * keeps its step count and re-derives the steps from the main inputs.
 * Nothing to start from: unchanged inputs, steps from the plan.
 * A bodyweight exercise with a known body weight always starts from the
 * current body weight, so a weigh-in carries over to the next session.
 */
export function composerDefaults({
  setNumber,
  plan,
  previous,
  history,
  bodyWeightKg = null,
}: {
  setNumber: number;
  plan: SetPlan;
  previous: SetSource | null;
  history: readonly (SetSource & { setNumber: number })[];
  /** Set for a bodyweight exercise when the user's weight is known. */
  bodyWeightKg?: number | null;
}): ComposerDefaults {
  const sameNumber = history.find((h) => h.setNumber === setNumber) ?? null;
  const source = sameNumber ?? previous ?? history[history.length - 1] ?? null;
  const fromHistory = source != null && source !== previous;

  const logged = source?.steps[0] ?? null;
  const main =
    bodyWeightKg == null
      ? logged
      : { reps: logged?.reps ?? null, weight: bodyWeightKg, repsRight: logged?.repsRight ?? null, weightRight: bodyWeightKg };
  const unilateral = source?.unilateral ?? false;
  const right =
    unilateral && main
      ? { reps: differs(main.repsRight, main.reps), weight: differs(main.weightRight, main.weight) }
      : { reps: null, weight: null };

  const planned = parseSetType(plan.plannedSetType) !== "normal";
  const isDrop = planned ? plannedSetTypeFor(setNumber, plan) === "drop" : source?.setType === "drop";
  let drops: DraftStep[] = [];
  if (isDrop && source?.setType === "drop" && fromHistory) {
    drops = source.steps.slice(1).map((s) => ({
      reps: s.reps,
      weight: s.weight,
      repsRight: unilateral ? differs(s.repsRight, s.reps) : null,
      weightRight: unilateral ? differs(s.weightRight, s.weight) : null,
    }));
  } else if (isDrop) {
    const count = source?.setType === "drop" ? source.steps.length : plan.dropSteps;
    drops = Array.from({ length: Math.max(1, count - 1) }, () => EMPTY_STEP);
  }

  return { main: main && { reps: main.reps, weight: main.weight }, unilateral, right, drops };
}

/** A duration set as the composer starts from it. */
export type DurationDraft = { durationSec: number; distanceKm: number | null };

/**
 * Where the next duration set starts: this session's previous set, else the
 * planned time, else last time's set of the same number (or its last one).
 * The distance follows the previous set, else last time's.
 */
export function durationDefaults({
  setNumber,
  plannedDurationSec,
  previous,
  history,
  fallbackSec,
}: {
  setNumber: number;
  plannedDurationSec: number | null | undefined;
  previous: { durationSec?: number | null; distanceKm?: number | null } | null;
  history: readonly { setNumber: number; durationSec?: number | null; distanceKm?: number | null }[];
  /** Nothing to start from at all. */
  fallbackSec: number;
}): DurationDraft {
  const timed = history.filter((h) => h.durationSec != null);
  const last = timed.find((h) => h.setNumber === setNumber) ?? timed[timed.length - 1] ?? null;
  const prev = previous?.durationSec != null ? previous : null;
  return {
    durationSec: prev?.durationSec ?? plannedDurationSec ?? last?.durationSec ?? fallbackSec,
    distanceKm: prev ? (prev.distanceKm ?? null) : (last?.distanceKm ?? null),
  };
}
