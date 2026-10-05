import { prisma } from "@/lib/db";
import { groupSets, isMainStep, sidesOf, type SetRowKey, type Side, type SidedRow } from "@/lib/sets";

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
};

export async function getUserSetLogs(userId: string): Promise<UserSetLogRow[]> {
  const logs = await prisma.setLog.findMany({
    where: { workoutExercise: { workout: { userId } } },
    include: {
      workoutExercise: {
        include: {
          exercise: { select: { id: true, name: true, target: true, equipment: true } },
          workout: { select: { id: true, name: true, date: true, createdAt: true } },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return logs.map((l) => ({
    workoutExerciseId: l.workoutExerciseId,
    setNumber: l.setNumber,
    setType: l.setType,
    dropIndex: l.dropIndex,
    unilateral: l.unilateral,
    repsRight: l.repsRight,
    weightRight: l.weightRight,
    exerciseId: l.workoutExercise.exercise.id,
    exerciseName: l.workoutExercise.exercise.name,
    target: l.workoutExercise.exercise.target,
    equipment: l.workoutExercise.exercise.equipment,
    weight: l.weight,
    reps: l.reps,
    createdAt: l.createdAt,
    workoutId: l.workoutExercise.workout.id,
    workoutName: l.workoutExercise.workout.name,
    day: l.workoutExercise.workout.date ?? l.workoutExercise.workout.createdAt,
  }));
}

export function isBodyweightRow(row: Pick<UserSetLogRow, "equipment">): boolean {
  return row.equipment?.toLowerCase() === "body weight";
}

/**
 * The weight to credit a set with: what was actually logged, or — for a
 * bodyweight exercise logged before/without a profile body weight — the
 * user's current body weight as a stand-in, so tonnage/PR/progress
 * calculations count it instead of silently treating it as zero load.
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

export function isoDate(d: Date): string {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

export function startOfWeek(d: Date): Date {
  const dow = (d.getDay() + 6) % 7; // Monday = 0
  const monday = new Date(d);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(d.getDate() - dow);
  return monday;
}

/**
 * Consecutive weeks (starting this week, going backward) where the session
 * count meets `weeklyGoal`. Breaks as soon as one week falls short — no
 * partial credit for a week still in progress.
 */
export function computeStreakWeeks(sessionDays: Date[], weeklyGoal: number, today: Date): number {
  const weekCounts = new Map<string, number>();
  for (const day of sessionDays) {
    const key = isoDate(startOfWeek(day));
    weekCounts.set(key, (weekCounts.get(key) ?? 0) + 1);
  }
  let streak = 0;
  const cursor = startOfWeek(today);
  while ((weekCounts.get(isoDate(cursor)) ?? 0) >= weeklyGoal) {
    streak++;
    cursor.setDate(cursor.getDate() - 7);
  }
  return streak;
}

/**
 * The most recently achieved all-time PR (max weight ever, main steps only)
 * across all exercises. Each side of unilateral sets has its own record, so
 * a one-arm set never beats or is beaten by a two-arm one.
 */
export function findRecentPr(
  allLogs: UserSetLogRow[],
  userBodyWeightKg: number | null = null
): { exerciseName: string; weight: number; day: Date; side: Side } | null {
  const entries = allLogs.filter(isMainStep).flatMap((l) =>
    sidesOf(l).flatMap(({ side, weight }) => {
      const w = effectiveWeight({ weight, equipment: l.equipment }, userBodyWeightKg);
      return w == null ? [] : [{ key: `${l.exerciseId}:${side}`, exerciseName: l.exerciseName, weight: w, day: l.day, side }];
    })
  );
  const maxByKey = new Map<string, number>();
  for (const e of entries) maxByKey.set(e.key, Math.max(maxByKey.get(e.key) ?? -Infinity, e.weight));
  let best: { exerciseName: string; weight: number; day: Date; side: Side } | null = null;
  for (const e of entries) {
    if (e.weight === maxByKey.get(e.key) && (!best || e.day > best.day)) {
      best = { exerciseName: e.exerciseName, weight: e.weight, day: e.day, side: e.side };
    }
  }
  return best;
}

/** Estimated one-rep max (Epley): weight × (1 + reps / 30). */
export function epleyOneRepMax(weight: number, reps: number): number {
  return weight * (1 + reps / 30);
}

export const REP_RANGES = [
  { key: "1-3", label: "1-3 reps", min: 1, max: 3 },
  { key: "4-6", label: "4-6 reps", min: 4, max: 6 },
  { key: "8-12", label: "8-12 reps", min: 8, max: 12 },
  { key: "15+", label: "15+ reps", min: 15, max: Infinity },
] as const;

export type RepRangeKey = (typeof REP_RANGES)[number]["key"];

/** The rep range a set falls into, or null for reps outside every range (e.g. 7, 13-14). */
export function repRangeOf(reps: number): RepRangeKey | null {
  return REP_RANGES.find((r) => reps >= r.min && reps <= r.max)?.key ?? null;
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
