import { prisma } from "@/lib/db";
import { STATS_DATASET_VERSION, type StatsDataset } from "@/lib/stats";

type WorkoutWithSets = {
  id: string;
  name: string;
  date: Date | null;
  createdAt: Date;
  exercises: {
    id: string;
    exercise: { id: string; name: string; target: string; bodyPart: string; equipment: string; image: string };
    setLogs: {
      clientId: string;
      setNumber: number;
      setType: string;
      dropIndex: number;
      unilateral: boolean;
      reps: number | null;
      weight: number | null;
      repsRight: number | null;
      weightRight: number | null;
      createdAt: Date;
    }[];
  }[];
};

/** Pure: shapes one user's sessions into the JSON snapshot the device stores. */
export function toStatsDataset(
  userId: string,
  user: StatsDataset["user"],
  workouts: readonly WorkoutWithSets[],
  now: Date
): StatsDataset {
  const dataset: StatsDataset = {
    version: STATS_DATASET_VERSION,
    userId,
    generatedAt: now.toISOString(),
    user,
    exercises: {},
    sessions: {},
    workoutExercises: {},
    sets: [],
  };
  for (const w of workouts) {
    dataset.sessions[w.id] = { name: w.name, day: (w.date ?? w.createdAt).toISOString() };
    for (const we of w.exercises) {
      dataset.exercises[we.exercise.id] = we.exercise;
      dataset.workoutExercises[we.id] = { workoutId: w.id, exerciseId: we.exercise.id };
      for (const l of we.setLogs) {
        dataset.sets.push({ ...l, workoutExerciseId: we.id, createdAt: l.createdAt.toISOString() });
      }
    }
  }
  return dataset;
}

/** The snapshot of one user — every query is scoped to `userId`. Null if the user no longer exists. */
export async function buildStatsDataset(userId: string): Promise<StatsDataset | null> {
  const [user, workouts] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { weeklyGoal: true, bodyWeightKg: true, units: true } }),
    prisma.workout.findMany({
      where: { userId, isTemplate: false },
      select: {
        id: true,
        name: true,
        date: true,
        createdAt: true,
        exercises: {
          select: {
            id: true,
            exercise: { select: { id: true, name: true, target: true, bodyPart: true, equipment: true, image: true } },
            setLogs: {
              select: {
                clientId: true,
                setNumber: true,
                setType: true,
                dropIndex: true,
                unilateral: true,
                reps: true,
                weight: true,
                repsRight: true,
                weightRight: true,
                createdAt: true,
              },
            },
          },
        },
      },
    }),
  ]);
  if (!user) return null;
  return toStatsDataset(userId, user, workouts, new Date());
}
