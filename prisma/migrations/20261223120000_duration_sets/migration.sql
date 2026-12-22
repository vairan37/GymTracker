-- Exercises logged as a duration (cardio, planks) instead of reps × weight.
-- Additive only: four new columns, existing rows keep "reps" and nulls.
-- Hand-written ADD COLUMNs (Prisma would rebuild WorkoutExercise for the
-- NOT NULL column; SQLite accepts it with a default).

-- AlterTable
ALTER TABLE "WorkoutExercise" ADD COLUMN "trackMode" TEXT NOT NULL DEFAULT 'reps';
ALTER TABLE "WorkoutExercise" ADD COLUMN "plannedDurationSec" INTEGER;

-- AlterTable
ALTER TABLE "SetLog" ADD COLUMN "durationSec" INTEGER;
ALTER TABLE "SetLog" ADD COLUMN "distanceKm" REAL;
