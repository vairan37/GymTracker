import type { PrismaClient } from "@/generated/prisma";

/**
 * Everything an account holds, as a file for its owner. EXPORT_VERSION goes
 * up when the shape changes in a way a reader must know about: an import
 * will rely on it.
 */
export const EXPORT_FORMAT = "gymtracker-export";
export const EXPORT_VERSION = 1;

export type AccountExport = NonNullable<Awaited<ReturnType<typeof exportAccount>>>;

/** Reads the account's data; null when the account is gone. Never holds the password's hash. */
export async function exportAccount(prisma: PrismaClient, userId: string, now = new Date()) {
  const profile = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      email: true,
      emailVerified: true,
      displayName: true,
      createdAt: true,
      privacyAcceptedAt: true,
      units: true,
      weeklyGoal: true,
      bodyWeightKg: true,
      heightCm: true,
      weightStepKg: true,
      restSeconds: true,
      secondaryColor: true,
      theme: true,
    },
  });
  if (!profile) return null;

  const [workouts, exerciseNotes, customExercises, featureRequests, reports] = await Promise.all([
    prisma.workout.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        date: true,
        isTemplate: true,
        sortOrder: true,
        sourceId: true,
        createdAt: true,
        exercises: {
          orderBy: { order: "asc" },
          select: {
            id: true,
            exercise: { select: { id: true, name: true } },
            order: true,
            trackMode: true,
            plannedSets: true,
            plannedSetType: true,
            plannedDurationSec: true,
            plannedDistanceKm: true,
            dropSteps: true,
            dropAmount: true,
            dropUnit: true,
            dropScope: true,
            setLogs: {
              orderBy: [{ setNumber: "asc" }, { dropIndex: "asc" }],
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
                rpe: true,
                note: true,
                durationSec: true,
                distanceKm: true,
                createdAt: true,
              },
            },
          },
        },
      },
    }),
    prisma.exerciseNote.findMany({
      where: { userId, text: { not: "" } },
      select: { exercise: { select: { id: true, name: true } }, text: true, clientUpdatedAt: true },
    }),
    prisma.customExercise.findMany({
      where: { ownerId: userId },
      orderBy: { createdAt: "asc" },
      select: {
        exerciseId: true,
        name: true,
        muscleGroup: true,
        equipment: true,
        instructions: true,
        imageUrl: true,
        createdAt: true,
        publishedAt: true,
      },
    }),
    prisma.featureRequest.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      select: { page: true, category: true, title: true, description: true, status: true, createdAt: true },
    }),
    prisma.exerciseReport.findMany({
      where: { reporterId: userId },
      select: { customExercise: { select: { name: true } }, createdAt: true },
    }),
  ]);

  const shape = ({ isTemplate, exercises, ...workout }: (typeof workouts)[number]) => ({
    ...workout,
    exercises: exercises.map(({ setLogs, ...e }) => (isTemplate ? e : { ...e, sets: setLogs })),
  });
  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt: now,
    profile,
    templates: workouts.filter((w) => w.isTemplate).map(shape),
    sessions: workouts.filter((w) => !w.isTemplate).map(shape),
    exerciseNotes,
    customExercises,
    featureRequests,
    reports: reports.map((r) => ({ exercise: r.customExercise.name, createdAt: r.createdAt })),
  };
}
