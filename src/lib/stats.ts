import { prisma } from "@/lib/db";

export type UserSetLogRow = {
  exerciseId: string;
  exerciseName: string;
  target: string;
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
          exercise: { select: { id: true, name: true, target: true } },
          workout: { select: { id: true, name: true, date: true, createdAt: true } },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return logs.map((l) => ({
    exerciseId: l.workoutExercise.exercise.id,
    exerciseName: l.workoutExercise.exercise.name,
    target: l.workoutExercise.exercise.target,
    weight: l.weight,
    reps: l.reps,
    createdAt: l.createdAt,
    workoutId: l.workoutExercise.workout.id,
    workoutName: l.workoutExercise.workout.name,
    day: l.workoutExercise.workout.date ?? l.workoutExercise.workout.createdAt,
  }));
}

export function volumeOf(row: Pick<UserSetLogRow, "weight" | "reps">): number {
  return (row.weight ?? 0) * (row.reps ?? 0);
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

/** The most recently achieved all-time PR (max weight ever) across all exercises. */
export function findRecentPr(logs: UserSetLogRow[]): { exerciseName: string; weight: number; day: Date } | null {
  const maxByExercise = new Map<string, number>();
  for (const l of logs) {
    if (l.weight == null) continue;
    const cur = maxByExercise.get(l.exerciseId) ?? -Infinity;
    if (l.weight > cur) maxByExercise.set(l.exerciseId, l.weight);
  }
  let best: { exerciseName: string; weight: number; day: Date } | null = null;
  for (const l of logs) {
    if (l.weight == null) continue;
    if (l.weight === maxByExercise.get(l.exerciseId) && (!best || l.day > best.day)) {
      best = { exerciseName: l.exerciseName, weight: l.weight, day: l.day };
    }
  }
  return best;
}
