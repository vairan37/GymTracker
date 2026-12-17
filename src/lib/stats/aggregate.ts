import { groupSets, isMainStep, sidesOf, type SetGroup, type Side } from "@/lib/sets";
import {
  effectiveWeight,
  summarizeSets,
  volumeOf,
  type LiftStats,
  type RepRangeKey,
  type SetsSummary,
  type UserSetLogRow,
} from "./core";
import type { StatRow } from "./dataset";
import { weekKeyOf } from "./calendar";
import { EQUIPMENT_GROUPS, equipmentGroupOf, type EquipmentGroupKey } from "./equipment";
import { MUSCLE_GROUPS, MUSCLE_ZONES, type MuscleSlug, type MuscleZone } from "./muscles";
import { bucketIndexOf, inRange, weeksIn, type Bucket, type DateRange } from "./period";

/**
 * Pure aggregations over StatRow[] (see toStatRows). Callers filter rows by
 * period first (filterRows) and pass the user's body weight, which stands in
 * for the load of a bodyweight exercise logged without one (effectiveWeight).
 *
 * Counting rules, shared by every chart:
 * - volume = Σ weight × reps over every drop step and every side — a
 *   unilateral set adds left and right;
 * - a set is one setNumber of one workout exercise: a drop set counts once,
 *   a unilateral set counts once;
 * - loads, records and 1RM read main steps only, and never compare one side
 *   with a bilateral set;
 * - a session is a workout with at least one logged set.
 */

export function filterRows<T extends { day: Date }>(rows: readonly T[], range: DateRange): T[] {
  return rows.filter((r) => inRange(r.day, range));
}

export function firstDayOf(rows: readonly { day: Date }[]): Date | null {
  return rows.reduce<Date | null>((min, r) => (min == null || r.day < min ? r.day : min), null);
}

export function totalVolume(rows: readonly StatRow[], bodyWeightKg: number | null): number {
  return rows.reduce((sum, r) => sum + volumeOf(r, bodyWeightKg), 0);
}

export function countSets(rows: readonly StatRow[]): number {
  return groupSets(rows).length;
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

export type SessionSummary = {
  workoutId: string;
  name: string;
  day: Date;
  volume: number;
  sets: number;
  /** Muscle groups worked, most sets first. */
  muscles: MuscleSlug[];
};

function groupBy<T>(rows: readonly T[], key: (row: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const k = key(row);
    const list = groups.get(k);
    if (list) list.push(row);
    else groups.set(k, [row]);
  }
  return groups;
}

/** One summary per session, newest first. */
export function sessionSummaries(rows: readonly StatRow[], bodyWeightKg: number | null): SessionSummary[] {
  return Array.from(groupBy(rows, (r) => r.workoutId).values(), (sessionRows) => {
    const setsPerMuscle = new Map<MuscleSlug, number>();
    for (const set of groupSets(sessionRows)) {
      setsPerMuscle.set(set.main.muscle, (setsPerMuscle.get(set.main.muscle) ?? 0) + 1);
    }
    return {
      workoutId: sessionRows[0].workoutId,
      name: sessionRows[0].workoutName,
      day: sessionRows[0].day,
      volume: totalVolume(sessionRows, bodyWeightKg),
      sets: groupSets(sessionRows).length,
      muscles: Array.from(setsPerMuscle).sort((a, b) => b[1] - a[1]).map(([m]) => m),
      lastSetAt: Math.max(...sessionRows.map((r) => r.createdAt.getTime())),
    };
  })
    // Same day: the session logged last comes first.
    .sort((a, b) => b.day.getTime() - a.day.getTime() || b.lastSetAt - a.lastSetAt)
    .map(({ workoutId, name, day, volume, sets, muscles }) => ({ workoutId, name, day, volume, sets, muscles }));
}

export type BucketValue = { key: string; label: string; value: number };

export function volumeByBucket(rows: readonly StatRow[], buckets: readonly Bucket[], bodyWeightKg: number | null): BucketValue[] {
  const values = buckets.map((b) => ({ key: b.key, label: b.label, value: 0 }));
  for (const r of rows) {
    const i = bucketIndexOf(buckets, r.day);
    if (i >= 0) values[i].value += volumeOf(r, bodyWeightKg);
  }
  return values;
}

export function sessionsByBucket(sessions: readonly { day: Date }[], buckets: readonly Bucket[]): BucketValue[] {
  const values = buckets.map((b) => ({ key: b.key, label: b.label, value: 0 }));
  for (const s of sessions) {
    const i = bucketIndexOf(buckets, s.day);
    if (i >= 0) values[i].value += 1;
  }
  return values;
}

export type GoalWeek = {
  key: string;
  label: string;
  sessions: number;
  goal: number;
  reached: boolean;
  /** The week holding `today`: not over yet, so "not reached" isn't a miss. */
  inProgress: boolean;
};

/**
 * Sessions per Paris week (Monday to Sunday) against the weekly goal.
 * `weeks` are week buckets (timeBuckets with "week"). Pass every session,
 * not only the period's: the first week bucket starts on the Monday before
 * the period, and counting only the period's sessions would cut it short.
 */
export function weeklyGoalHistory(
  sessions: readonly { day: Date }[],
  weeklyGoal: number,
  weeks: readonly Bucket[],
  today: Date
): GoalWeek[] {
  const current = weekKeyOf(today);
  return sessionsByBucket(sessions, weeks).map((w) => ({
    key: w.key,
    label: w.label,
    sessions: w.value,
    goal: weeklyGoal,
    reached: w.value >= weeklyGoal,
    inProgress: w.key === current,
  }));
}

/** Sessions done this Paris week (Monday to today) against the goal. */
export function currentWeekProgress(sessions: readonly { day: Date }[], weeklyGoal: number, today: Date) {
  const week = weekKeyOf(today);
  const done = sessions.filter((s) => weekKeyOf(s.day) === week && s.day <= today).length;
  return { sessions: done, goal: weeklyGoal, ratio: weeklyGoal > 0 ? Math.min(1, done / weeklyGoal) : 0 };
}

/** Distinct sets per equipment category, every category present, in EQUIPMENT_GROUPS order. */
export function equipmentGroupSplit(rows: readonly StatRow[]): { key: EquipmentGroupKey; label: string; sets: number }[] {
  const counts = new Map<EquipmentGroupKey, number>();
  for (const set of groupSets(rows)) {
    const key = equipmentGroupOf(set.main.equipment);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return EQUIPMENT_GROUPS.map((g) => ({ key: g.key, label: g.label, sets: counts.get(g.key) ?? 0 }));
}

// ---------------------------------------------------------------------------
// Muscles
// ---------------------------------------------------------------------------

/** Distinct sets per muscle group, every group present (0 when not worked), in MUSCLE_GROUPS order. */
export function setsByMuscle(rows: readonly StatRow[]): { slug: MuscleSlug; label: string; sets: number }[] {
  const counts = new Map<MuscleSlug, number>();
  for (const set of groupSets(rows)) counts.set(set.main.muscle, (counts.get(set.main.muscle) ?? 0) + 1);
  return MUSCLE_GROUPS.map((g) => ({ slug: g.slug, label: g.label, sets: counts.get(g.slug) ?? 0 }));
}

/** Same as setsByMuscle, folded into MUSCLE_ZONES. */
export function setsByZone(rows: readonly StatRow[]): { key: MuscleZone; label: string; sets: number }[] {
  const byMuscle = setsByMuscle(rows);
  return MUSCLE_ZONES.map((z) => ({
    key: z.key,
    label: z.label,
    sets: byMuscle.filter((m) => MUSCLE_GROUPS.find((g) => g.slug === m.slug)!.zone === z.key).reduce((s, m) => s + m.sets, 0),
  }));
}

/** Sessions per week that worked these rows' muscle, over the range. */
export function sessionsPerWeek(rows: readonly StatRow[], range: DateRange, firstDay: Date | null): number {
  return new Set(rows.map((r) => r.workoutId)).size / weeksIn(range, firstDay);
}

/** Each exercise's share of the rows (one muscle's rows, typically), most sets first. `share` is of the rows' sets (0–1). */
export function exerciseContribution(
  rows: readonly StatRow[],
  bodyWeightKg: number | null
): { exerciseId: string; name: string; sets: number; share: number; volume: number }[] {
  const total = groupSets(rows).length;
  return Array.from(groupBy(rows, (r) => r.exerciseId).values(), (exRows) => {
    const sets = groupSets(exRows).length;
    return {
      exerciseId: exRows[0].exerciseId,
      name: exRows[0].exerciseName,
      sets,
      share: total > 0 ? sets / total : 0,
      volume: totalVolume(exRows, bodyWeightKg),
    };
  }).sort((a, b) => b.sets - a.sets || b.volume - a.volume);
}

/** Radar axes: every zone but cardio (no load, not a muscle to balance). */
export const RADAR_ZONES = MUSCLE_ZONES.filter((z) => z.key !== "cardio");

export type ZoneComparison = { key: MuscleZone; label: string; current: number; previous: number | null };

/**
 * Sets per radar zone in the current range and in the one before it
 * (`previous` null for "tout": no comparison, previous stays null).
 */
export function setsByZoneComparison(allRows: readonly StatRow[], range: DateRange, previous: DateRange | null): ZoneComparison[] {
  const current = setsByZone(filterRows(allRows, range));
  const before = previous ? setsByZone(filterRows(allRows, previous)) : null;
  return RADAR_ZONES.map((z) => ({
    key: z.key,
    label: z.label,
    current: current.find((c) => c.key === z.key)!.sets,
    previous: before ? before.find((c) => c.key === z.key)!.sets : null,
  }));
}

/**
 * The stacked volume chart's series: five zones with their own color, and
 * abs + cardio folded into "Autres" (mostly unloaded, so little volume).
 * Fixed, so a series keeps its color whatever the period.
 */
export const VOLUME_STACK = [
  { key: "pecs", label: "Pecs", zones: ["pecs"] },
  { key: "dos", label: "Dos", zones: ["dos"] },
  { key: "epaules", label: "Épaules", zones: ["epaules"] },
  { key: "bras", label: "Bras", zones: ["bras"] },
  { key: "jambes", label: "Jambes", zones: ["jambes"] },
  { key: "autres", label: "Autres", zones: ["abdos", "cardio"] },
] as const satisfies readonly { key: string; label: string; zones: readonly MuscleZone[] }[];

export type VolumeStackKey = (typeof VOLUME_STACK)[number]["key"];

const ZONE_OF = new Map<MuscleSlug, MuscleZone>(MUSCLE_GROUPS.map((g) => [g.slug, g.zone]));
const STACK_OF = new Map<MuscleZone, VolumeStackKey>(VOLUME_STACK.flatMap((s) => s.zones.map((z) => [z, s.key] as const)));

/** Volume per bucket and per VOLUME_STACK series. */
export function volumeByStackByBucket(
  rows: readonly StatRow[],
  buckets: readonly Bucket[],
  bodyWeightKg: number | null
): ({ key: string; label: string } & Record<VolumeStackKey, number>)[] {
  const zero = Object.fromEntries(VOLUME_STACK.map((s) => [s.key, 0])) as Record<VolumeStackKey, number>;
  const values = buckets.map((b) => ({ key: b.key, label: b.label, ...zero }));
  for (const r of rows) {
    const i = bucketIndexOf(buckets, r.day);
    if (i >= 0) values[i][STACK_OF.get(ZONE_OF.get(r.muscle)!)!] += volumeOf(r, bodyWeightKg);
  }
  return values;
}

export type MuscleSession = {
  workoutId: string;
  name: string;
  day: Date;
  exercises: { exerciseId: string; name: string; sets: SetGroup<StatRow>[] }[];
};

/** The latest session among the rows (one muscle's, typically), its sets grouped per exercise in logged order. */
export function latestSession(rows: readonly StatRow[]): MuscleSession | null {
  if (rows.length === 0) return null;
  const last = rows[rows.length - 1];
  const sessionRows = rows.filter((r) => r.workoutId === last.workoutId);
  return {
    workoutId: last.workoutId,
    name: last.workoutName,
    day: last.day,
    exercises: Array.from(groupBy(sessionRows, (r) => r.exerciseId).values(), (exRows) => ({
      exerciseId: exRows[0].exerciseId,
      name: exRows[0].exerciseName,
      sets: groupSets(exRows),
    })),
  };
}

// ---------------------------------------------------------------------------
// One exercise. These take the rows of a single exercise.
// ---------------------------------------------------------------------------

/**
 * The per-exercise functions below read only what the server's set rows
 * (UserSetLogRow) also carry, so the home page can use them too.
 *
 * Each session is read in its own mode: bilateral when it has a bilateral
 * main set, otherwise the heavier side of its unilateral sets. PRs are only
 * judged against earlier sessions of the same mode, so a switch between
 * modes can't fake a record, and switching never hides a session.
 */
export type ProgressionMode = "bilateral" | "unilateral";

/** The mode of some rows: one session's, or a whole exercise's ("unilateral" only if it never had a bilateral set). */
export function progressionModeOf(rows: readonly UserSetLogRow[]): ProgressionMode {
  return rows.some((r) => isMainStep(r) && !r.unilateral) ? "bilateral" : "unilateral";
}

function modeStats(summary: SetsSummary, mode: ProgressionMode): LiftStats | null {
  if (mode === "bilateral") return summary.bilateral;
  const sides = [summary.left, summary.right].filter((s): s is LiftStats => s != null);
  if (sides.length === 0) return null;
  return sides.reduce((best, s) => (s.maxWeight > best.maxWeight ? s : best));
}

/** Best Epley estimate in the mode: bilateral sets, or the better side's. */
function modeOneRepMax(summary: SetsSummary, mode: ProgressionMode): number | null {
  const sides = mode === "bilateral" ? [summary.bilateral] : [summary.left, summary.right];
  const values = sides.flatMap((s) => (s?.oneRepMax == null ? [] : [s.oneRepMax]));
  return values.length === 0 ? null : Math.max(...values);
}

export type ExerciseSession = SetsSummary & {
  workoutId: string;
  name: string;
  day: Date;
  /** How this session is read: its bilateral sets, or its better side. */
  mode: ProgressionMode;
  /** Heaviest main step in the session's mode; null if the session has none. */
  load: number | null;
  /** Most reps done at that load. */
  loadReps: number | null;
  /** Best Epley estimate in the session's mode. */
  oneRepMax: number | null;
  /** The load beats every earlier session's of the same mode. The first one of a mode is a baseline, not a PR. */
  isPr: boolean;
};

function weightResolver(rows: readonly UserSetLogRow[], bodyWeightKg: number | null) {
  const equipment = rows[0]?.equipment ?? "";
  return (weight: number | null) => effectiveWeight({ weight, equipment }, bodyWeightKg) ?? 0;
}

/** One entry per session of the exercise, oldest first. */
export function exerciseSessions(rows: readonly UserSetLogRow[], bodyWeightKg: number | null): ExerciseSession[] {
  const resolve = weightResolver(rows, bodyWeightKg);
  const best: Record<ProgressionMode, number | null> = { bilateral: null, unilateral: null };
  return Array.from(groupBy(rows, (r) => r.workoutId).values(), (sessionRows) => {
    const mode = progressionModeOf(sessionRows);
    const summary = summarizeSets(sessionRows, resolve);
    const stats = modeStats(summary, mode);
    const load = stats?.maxWeight ?? null;
    let loadReps: number | null = null;
    if (load != null) {
      for (const r of sessionRows) {
        if (!isMainStep(r) || r.unilateral !== (mode === "unilateral")) continue;
        for (const side of sidesOf(r)) {
          if (resolve(side.weight) === load && side.reps != null) loadReps = Math.max(loadReps ?? 0, side.reps);
        }
      }
    }
    return {
      ...summary,
      workoutId: sessionRows[0].workoutId,
      name: sessionRows[0].workoutName,
      day: sessionRows[0].day,
      mode,
      load,
      loadReps,
      oneRepMax: modeOneRepMax(summary, mode),
      isPr: false,
    };
  })
    .sort((a, b) => a.day.getTime() - b.day.getTime())
    .map((s) => {
      if (s.load == null) return s;
      const previous = best[s.mode];
      const isPr = previous != null && s.load > previous;
      best[s.mode] = Math.max(previous ?? -Infinity, s.load);
      return { ...s, isPr };
    });
}

/** Which side a session's load was lifted on: "both" in bilateral mode, else the heavier side. */
function sideOfLoad(s: ExerciseSession): Side {
  if (s.mode === "bilateral") return "both";
  return s.left && s.left.maxWeight === s.load ? "left" : "right";
}

export type ProgressionMetric = "load" | "oneRepMax";

export type ProgressionPoint = {
  day: Date;
  mode: ProgressionMode;
  value: number;
  /** A new all-time record load; only marked on the load metric. */
  isPr: boolean;
  /** Reps at the session's max load (load metric only). */
  reps: number | null;
  sets: number;
};

/**
 * One point per session for the progression chart: the max load, or the
 * Epley estimated 1RM (weight × (1 + reps / 30), best main step), each in
 * the session's mode (bilateral sets, else the better side). Sessions
 * without a value are skipped.
 */
export function progressionSeries(sessions: readonly ExerciseSession[], metric: ProgressionMetric): ProgressionPoint[] {
  return sessions.flatMap((s) => {
    const value = metric === "load" ? s.load : s.oneRepMax;
    if (value == null) return [];
    return [{ day: s.day, mode: s.mode, value, isPr: metric === "load" && s.isPr, reps: metric === "load" ? s.loadReps : null, sets: s.sets }];
  });
}

export type ExerciseKeyStats = {
  /** Heaviest load (either mode, its side given), and the first session it was reached. */
  pr: { weight: number; day: Date; side: Side } | null;
  oneRepMax: number | null;
  sessions: number;
};

export function exerciseKeyStats(rows: readonly StatRow[], bodyWeightKg: number | null): ExerciseKeyStats {
  const sessions = exerciseSessions(rows, bodyWeightKg);
  let pr: ExerciseKeyStats["pr"] = null;
  let oneRepMax: number | null = null;
  for (const s of sessions) {
    if (s.oneRepMax != null) oneRepMax = Math.max(oneRepMax ?? 0, s.oneRepMax);
    if (s.load == null || (pr && s.load <= pr.weight)) continue;
    pr = { weight: s.load, day: s.day, side: sideOfLoad(s) };
  }
  return { pr, oneRepMax, sessions: sessions.length };
}

export type PeriodPr = {
  exerciseId: string;
  name: string;
  weight: number;
  reps: number | null;
  day: Date;
  side: Side;
};

/**
 * The latest PR set within `range`, across exercises — the one "dernier
 * PR" of the app (stats dashboard and home page). A PR is judged
 * against the whole history, as on the exercise page (a session beating
 * every earlier one; an exercise's first session is a baseline, not a PR),
 * so `allRows` must not be cut to the period. Same day: the heavier wins.
 */
export function latestPrInRange(allRows: readonly UserSetLogRow[], range: DateRange, bodyWeightKg: number | null): PeriodPr | null {
  let latest: PeriodPr | null = null;
  for (const exRows of groupBy(allRows, (r) => r.exerciseId).values()) {
    for (const s of exerciseSessions(exRows, bodyWeightKg)) {
      if (!s.isPr || s.load == null || !inRange(s.day, range)) continue;
      const newer = !latest || s.day > latest.day || (s.day.getTime() === latest.day.getTime() && s.load > latest.weight);
      if (newer) {
        latest = { exerciseId: exRows[0].exerciseId, name: exRows[0].exerciseName, weight: s.load, reps: s.loadReps, day: s.day, side: sideOfLoad(s) };
      }
    }
  }
  return latest;
}

/**
 * Best weight per session in one rep range, in the session's mode: the
 * bilateral value, or each side's; null where the session had no set in
 * that range.
 */
export function repRangeSeries(
  sessions: readonly ExerciseSession[],
  range: RepRangeKey
): { day: Date; bilateral: number | null; left: number | null; right: number | null }[] {
  const pick = (s: LiftStats | null) => s?.prByRange[range] ?? null;
  return sessions.map((s) =>
    s.mode === "bilateral"
      ? { day: s.day, bilateral: pick(s.bilateral), left: null, right: null }
      : { day: s.day, bilateral: null, left: pick(s.left), right: pick(s.right) }
  );
}

/** Max load per side, for the sessions that had unilateral sets. */
export function sideComparison(sessions: readonly ExerciseSession[]): { day: Date; left: number | null; right: number | null }[] {
  return sessions
    .filter((s) => s.left || s.right)
    .map((s) => ({ day: s.day, left: s.left?.maxWeight ?? null, right: s.right?.maxWeight ?? null }));
}

export function usesDropSets(rows: readonly StatRow[]): boolean {
  return rows.some((r) => r.setType === "drop");
}

export function usesUnilateral(rows: readonly StatRow[]): boolean {
  return rows.some((r) => r.unilateral);
}

export type DropSetSession = {
  workoutId: string;
  day: Date;
  sets: {
    setNumber: number;
    steps: { dropIndex: number; weight: number; reps: number | null; weightRight: number | null; repsRight: number | null }[];
  }[];
};

/** Every set of the latest session that has a drop set, steps in order. */
export function latestDropSetSession(rows: readonly StatRow[], bodyWeightKg: number | null): DropSetSession | null {
  const latest = [...rows].reverse().find((r) => r.setType === "drop");
  if (!latest) return null;
  const resolve = weightResolver(rows, bodyWeightKg);
  const sessionRows = rows.filter((r) => r.workoutId === latest.workoutId);
  return {
    workoutId: latest.workoutId,
    day: latest.day,
    sets: groupSets(sessionRows).map((set) => ({
      setNumber: set.setNumber,
      steps: set.steps.map((s) => ({
        dropIndex: s.dropIndex,
        weight: resolve(s.weight),
        reps: s.reps,
        weightRight: s.unilateral ? resolve(s.weightRight) : null,
        repsRight: s.unilateral ? s.repsRight : null,
      })),
    })),
  };
}

// ---------------------------------------------------------------------------
// Exercise list
// ---------------------------------------------------------------------------

export type ExerciseSummary = {
  exerciseId: string;
  name: string;
  muscle: MuscleSlug;
  equipment: string;
  sessions: number;
  lastDay: Date;
  lastLoad: number | null;
  /** Load per session in the latest session's mode, oldest first (sessions without a load skipped), for the sparkline. */
  trend: number[];
  /** Relative change from the first to the last load; null with fewer than two loads. */
  progression: number | null;
};

export function exerciseSummaries(rows: readonly StatRow[], bodyWeightKg: number | null): ExerciseSummary[] {
  return Array.from(groupBy(rows, (r) => r.exerciseId).values(), (exRows) => {
    const sessions = exerciseSessions(exRows, bodyWeightKg);
    // One mode in the sparkline, the current one: a side alone vs. both arms isn't progress.
    const mode = sessions[sessions.length - 1].mode;
    const trend = sessions.flatMap((s) => (s.load == null || s.mode !== mode ? [] : [s.load]));
    const first = trend[0];
    const last = trend[trend.length - 1];
    return {
      exerciseId: exRows[0].exerciseId,
      name: exRows[0].exerciseName,
      muscle: exRows[0].muscle,
      equipment: exRows[0].equipment,
      sessions: sessions.length,
      lastDay: sessions[sessions.length - 1].day,
      lastLoad: sessions[sessions.length - 1].load,
      trend,
      progression: trend.length >= 2 && first > 0 ? (last - first) / first : null,
    };
  });
}

export const EXERCISE_SORTS = [
  { key: "recent", label: "Récent" },
  { key: "frequent", label: "Plus pratiqué" },
  { key: "progression", label: "Progression" },
] as const;

export type ExerciseSort = (typeof EXERCISE_SORTS)[number]["key"];

/** Whether a select's value is one of the exercise list's sorts. */
export function isExerciseSort(value: string): value is ExerciseSort {
  return EXERCISE_SORTS.some((s) => s.key === value);
}

export function sortExercises(list: readonly ExerciseSummary[], sort: ExerciseSort): ExerciseSummary[] {
  const byRecent = (a: ExerciseSummary, b: ExerciseSummary) => b.lastDay.getTime() - a.lastDay.getTime();
  const compare: Record<ExerciseSort, (a: ExerciseSummary, b: ExerciseSummary) => number> = {
    recent: byRecent,
    frequent: (a, b) => b.sessions - a.sessions || byRecent(a, b),
    // Exercises without a progression yet go last.
    progression: (a, b) => (b.progression ?? -Infinity) - (a.progression ?? -Infinity) || byRecent(a, b),
  };
  return [...list].sort(compare[sort]);
}

/** The exercise of the most recent set, or null. Rows are oldest first (see toStatRows). */
export function lastWorkedExerciseId(rows: readonly StatRow[]): string | null {
  return rows.length === 0 ? null : rows[rows.length - 1].exerciseId;
}

/** One session of an exercise, reduced to what the session screen shows. */
export type LiftPoint = { load: number | null; oneRepMax: number | null };

export type QuickStats = {
  /** Heaviest load ever (progression mode, see exerciseSessions). */
  pr: number | null;
  /** Best Epley estimate ever. */
  oneRepMax: number | null;
  /** Mean of each session's heaviest load over the last `lastN` sessions that have one. */
  average: number | null;
};

export const QUICK_STATS_SESSIONS = 5;

/** PR / 1RM / average for the exercise header of a running session; sessions oldest first. */
export function quickStats(sessions: readonly LiftPoint[], lastN = QUICK_STATS_SESSIONS): QuickStats {
  const loads = sessions.flatMap((s) => (s.load == null ? [] : [s.load]));
  const oneRepMaxes = sessions.flatMap((s) => (s.oneRepMax == null ? [] : [s.oneRepMax]));
  const recent = loads.slice(-lastN);
  return {
    pr: loads.length ? Math.max(...loads) : null,
    oneRepMax: oneRepMaxes.length ? Math.max(...oneRepMaxes) : null,
    average: recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : null,
  };
}
