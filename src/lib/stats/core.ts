import { groupSets, isMainStep, sidesOf, type SetRowKey, type SidedRow } from "@/lib/sets";
import { addDays, civilDate, civilKey, startOfWeekCivil, weekKeyOf, type CivilDate } from "./calendar";

/**
 * One logged row. A drop set spans several rows (one per step): volume adds
 * every step, while records, progression and 1RM read the main step only
 * (`isMainStep`) — the drop steps are lighter by design.
 *
 * A unilateral row carries two sides (see sidesOf). Volume adds both — the
 * total load actually moved — while records never mix a side with a
 * bilateral set: they are kept per side ("both", "left", "right").
 */
export type UserSetLogRow = {
  workoutExerciseId: string;
  setNumber: number;
  setType: string;
  dropIndex: number;
  unilateral: boolean;
  repsRight: number | null;
  weightRight: number | null;
  exerciseId: string;
  exerciseName: string;
  target: string;
  equipment: string;
  weight: number | null;
  reps: number | null;
  createdAt: Date;
  workoutId: string;
  workoutName: string;
  /** Calendar day this set counts toward: the workout's date, or its createdAt if undated. */
  day: Date;
  /** Duration sets (cardio, planks): left out of every reps × weight figure. */
  durationSec?: number | null;
  distanceKm?: number | null;
};

/** A set logged as a time (see src/lib/trackMode.ts), not reps × weight. */
export function isDurationRow(row: { durationSec?: number | null }): boolean {
  return row.durationSec != null;
}

export function isBodyweightRow(row: Pick<UserSetLogRow, "equipment">): boolean {
  return row.equipment?.toLowerCase() === "body weight";
}

/**
 * The weight to credit a set with: what was actually logged, or — for a
 * bodyweight exercise logged before/without a profile body weight — the
 * user's current body weight as a stand-in, so tonnage/PR/progress
 * calculations count it instead of silently treating it as zero load.
 *
 * @param userBodyWeightKg - From the profile; `null` when never filled in.
 * @returns Kilograms, or `null` when the load is unknown (no weight logged,
 *   and not a bodyweight exercise or no body weight in the profile).
 */
export function effectiveWeight(
  row: Pick<UserSetLogRow, "weight" | "equipment">,
  userBodyWeightKg: number | null
): number | null {
  if (row.weight != null) return row.weight;
  return isBodyweightRow(row) ? userBodyWeightKg : null;
}

/** Σ weight × reps over the row's sides — both sides of a unilateral row. */
export function volumeOf(
  row: Pick<UserSetLogRow, "equipment"> & SidedRow,
  userBodyWeightKg: number | null = null
): number {
  return sidesOf(row).reduce(
    (sum, side) => sum + (effectiveWeight({ weight: side.weight, equipment: row.equipment }, userBodyWeightKg) ?? 0) * (side.reps ?? 0),
    0
  );
}

/**
 * Days of the sessions with at least one logged set (the workout's date, or
 * its createdAt if undated). A session started then left empty doesn't
 * count, as in the stats' weekly chart: it would stretch a streak.
 */
export function loggedSessionDays(
  sessions: readonly { id: string; date: Date | null; createdAt: Date }[],
  logs: readonly { workoutId: string }[]
): Date[] {
  const logged = new Set(logs.map((l) => l.workoutId));
  return sessions.filter((s) => logged.has(s.id)).map((s) => s.date ?? s.createdAt);
}

/**
 * Consecutive weeks where the session count meets `weeklyGoal`, going back
 * from the current week. The current week counts once reached, and while it
 * isn't it doesn't break the streak: it hasn't failed yet. The streak only
 * resets on a finished week that fell short. Weeks run Monday to Sunday on
 * a Paris wall clock (calendar.ts), not in the server's zone: a session at
 * 00:30 on a Monday belongs to that Monday's week even on a UTC server.
 */
export function computeStreakWeeks(sessionDays: Date[], weeklyGoal: number, today: Date): number {
  const weekCounts = new Map<string, number>();
  for (const day of sessionDays) {
    const key = weekKeyOf(day);
    weekCounts.set(key, (weekCounts.get(key) ?? 0) + 1);
  }
  const met = (week: CivilDate) => (weekCounts.get(civilKey(week)) ?? 0) >= weeklyGoal;
  const thisWeek = startOfWeekCivil(civilDate(today));
  let streak = met(thisWeek) ? 1 : 0;
  let cursor = addDays(thisWeek, -7);
  while (met(cursor)) {
    streak++;
    cursor = addDays(cursor, -7);
  }
  return streak;
}

/** Longest run of consecutive Paris weeks at `weeklyGoal`, the current week included once reached. */
export function bestStreakWeeks(sessionDays: Date[], weeklyGoal: number, today: Date): number {
  const weekCounts = new Map<string, number>();
  for (const day of sessionDays) {
    const key = weekKeyOf(day);
    weekCounts.set(key, (weekCounts.get(key) ?? 0) + 1);
  }
  const metWeeks = [...weekCounts].filter(([, n]) => n >= weeklyGoal).map(([k]) => k);
  if (metWeeks.length === 0) return 0;
  const thisWeek = civilKey(startOfWeekCivil(civilDate(today)));
  const met = new Set(metWeeks.filter((k) => k <= thisWeek));
  let best = 0;
  for (const key of met) {
    const [y, m, d] = key.split("-").map(Number);
    const monday: CivilDate = { y, m, d };
    // Count each run once, from its first week.
    if (met.has(civilKey(addDays(monday, -7)))) continue;
    let run = 1;
    let cursor = addDays(monday, 7);
    while (met.has(civilKey(cursor))) {
      run++;
      cursor = addDays(cursor, 7);
    }
    best = Math.max(best, run);
  }
  return best;
}

/** Paris weeks from the sign-up week to this one (at least 1), and how many had a session. */
export function activeWeeks(sessionDays: Date[], since: Date, today: Date): { active: number; total: number } {
  const first = startOfWeekCivil(civilDate(since));
  const last = civilKey(startOfWeekCivil(civilDate(today)));
  const withSession = new Set(sessionDays.map((d) => weekKeyOf(d)));
  let total = 0;
  let active = 0;
  for (let cursor = first; civilKey(cursor) <= last; cursor = addDays(cursor, 7)) {
    total++;
    if (withSession.has(civilKey(cursor))) active++;
  }
  return { active, total: Math.max(1, total) };
}

/**
 * Estimated one-rep max (Epley formula): weight × (1 + reps / 30). Lets sets
 * of different rep counts be compared on one progression curve.
 *
 * @param weight - Load lifted, in kg.
 * @param reps - Repetitions done with it.
 * @returns The estimated max for a single repetition, in kg.
 * @example
 * epleyOneRepMax(100, 6); // 120
 */
export function epleyOneRepMax(weight: number, reps: number): number {
  return weight * (1 + reps / 30);
}

/**
 * Contiguous rep ranges: every rep count from 1 up falls in exactly one, so
 * no logged set is left out of the records (a 7-rep or 13-rep set counts).
 * Only finished reps count: 8.5 is in 6-8.
 */
export const REP_RANGES = [
  { key: "1", label: "1 rep", min: 1, max: 1 },
  { key: "2-5", label: "2-5 reps", min: 2, max: 5 },
  { key: "6-8", label: "6-8 reps", min: 6, max: 8 },
  { key: "9-14", label: "9-14 reps", min: 9, max: 14 },
  { key: "15+", label: "15+ reps", min: 15, max: Infinity },
] as const;

export type RepRangeKey = (typeof REP_RANGES)[number]["key"];

/** The rep range a set falls into; null only without a finished rep. */
export function repRangeOf(reps: number): RepRangeKey | null {
  const done = Math.floor(reps);
  return REP_RANGES.find((r) => done >= r.min && done <= r.max)?.key ?? null;
}

/** Records of one side ("both" for bilateral sets), from main steps only. */
export type LiftStats = {
  /** Heaviest main step. */
  maxWeight: number;
  /** Best Epley estimate over main steps with reps, null if none had reps. */
  oneRepMax: number | null;
  /** Heaviest main step per rep range. */
  prByRange: Partial<Record<RepRangeKey, number>>;
};

export type SetsSummary = {
  /** Distinct sets — a drop set counts once. */
  sets: number;
  /** Σ weight × reps over every step and every side. */
  volume: number;
  /** Per side; null when no main step was logged that way. */
  bilateral: LiftStats | null;
  left: LiftStats | null;
  right: LiftStats | null;
};

/**
 * Aggregates a batch of rows (typically one session of one exercise).
 * `resolveWeight` turns a logged weight into the load to credit (see
 * effectiveWeight).
 */
export function summarizeSets<T extends SetRowKey & SidedRow>(
  rows: readonly T[],
  resolveWeight: (weight: number | null) => number
): SetsSummary {
  const summary: SetsSummary = { sets: groupSets(rows).length, volume: 0, bilateral: null, left: null, right: null };
  const slot = { both: "bilateral", left: "left", right: "right" } as const;
  for (const row of rows) {
    for (const { side, reps, weight: logged } of sidesOf(row)) {
      const weight = resolveWeight(logged);
      summary.volume += weight * (reps ?? 0);
      if (!isMainStep(row)) continue;
      const stats = (summary[slot[side]] ??= { maxWeight: 0, oneRepMax: null, prByRange: {} });
      stats.maxWeight = Math.max(stats.maxWeight, weight);
      if (reps != null && reps > 0) {
        stats.oneRepMax = Math.max(stats.oneRepMax ?? 0, epleyOneRepMax(weight, reps));
        const range = repRangeOf(reps);
        if (range) stats.prByRange[range] = Math.max(stats.prByRange[range] ?? 0, weight);
      }
    }
  }
  return summary;
}
