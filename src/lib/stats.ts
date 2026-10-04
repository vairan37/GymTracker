import { prisma } from "@/lib/db";
import { groupSets, isMainStep, type SetRowKey } from "@/lib/sets";

/**
 * One logged row. A drop set spans several rows (one per step): volume adds
 * every step, while records, progression and 1RM read the main step only
 * (`isMainStep`) — the drop steps are lighter by design.
 */
export type UserSetLogRow = {
  workoutExerciseId: string;
  setNumber: number;
  setType: string;
  dropIndex: number;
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

export function volumeOf(
  row: Pick<UserSetLogRow, "weight" | "reps" | "equipment">,
  userBodyWeightKg: number | null = null
): number {
  return (effectiveWeight(row, userBodyWeightKg) ?? 0) * (row.reps ?? 0);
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

/** The most recently achieved all-time PR (max weight ever, main steps only) across all exercises. */
export function findRecentPr(
  allLogs: UserSetLogRow[],
  userBodyWeightKg: number | null = null
): { exerciseName: string; weight: number; day: Date } | null {
  const logs = allLogs.filter(isMainStep);
  const maxByExercise = new Map<string, number>();
  for (const l of logs) {
    const w = effectiveWeight(l, userBodyWeightKg);
    if (w == null) continue;
    const cur = maxByExercise.get(l.exerciseId) ?? -Infinity;
    if (w > cur) maxByExercise.set(l.exerciseId, w);
  }
  let best: { exerciseName: string; weight: number; day: Date } | null = null;
  for (const l of logs) {
    const w = effectiveWeight(l, userBodyWeightKg);
    if (w == null) continue;
    if (w === maxByExercise.get(l.exerciseId) && (!best || l.day > best.day)) {
      best = { exerciseName: l.exerciseName, weight: w, day: l.day };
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

export type SetsSummary = {
  /** Distinct sets — a drop set counts once. */
  sets: number;
  /** Σ weight × reps over every step, drop steps included. */
  volume: number;
  /** Heaviest main step. */
  maxWeight: number;
  /** Best Epley estimate over main steps with reps, null if none had reps. */
  oneRepMax: number | null;
  /** Heaviest main step per rep range. */
  prByRange: Partial<Record<RepRangeKey, number>>;
};

/**
 * Aggregates a batch of rows (typically one session of one exercise).
 * `weightOf` resolves each row's load (see effectiveWeight).
 */
export function summarizeSets<T extends SetRowKey & { reps: number | null }>(
  rows: readonly T[],
  weightOf: (row: T) => number
): SetsSummary {
  const summary: SetsSummary = { sets: groupSets(rows).length, volume: 0, maxWeight: 0, oneRepMax: null, prByRange: {} };
  for (const row of rows) {
    const weight = weightOf(row);
    summary.volume += weight * (row.reps ?? 0);
    if (!isMainStep(row)) continue;
    summary.maxWeight = Math.max(summary.maxWeight, weight);
    if (row.reps != null && row.reps > 0) {
      summary.oneRepMax = Math.max(summary.oneRepMax ?? 0, epleyOneRepMax(weight, row.reps));
      const range = repRangeOf(row.reps);
      if (range) summary.prByRange[range] = Math.max(summary.prByRange[range] ?? 0, weight);
    }
  }
  return summary;
}
