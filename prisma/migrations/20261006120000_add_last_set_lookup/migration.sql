-- "Last time this exercise was done" lookup: copy the owner and the newest
-- set's date onto WorkoutExercise so one index covers (user, exercise, date).
-- Set rows are not touched.

-- AlterTable
ALTER TABLE "WorkoutExercise" ADD COLUMN "userId" TEXT;
ALTER TABLE "WorkoutExercise" ADD COLUMN "lastSetAt" DATETIME;

-- Backfill (reads other tables only, so the result does not depend on the
-- order rows are updated in).
UPDATE "WorkoutExercise"
SET "userId" = (SELECT "userId" FROM "Workout" WHERE "Workout"."id" = "WorkoutExercise"."workoutId");

UPDATE "WorkoutExercise"
SET "lastSetAt" = (SELECT MAX("createdAt") FROM "SetLog" WHERE "SetLog"."workoutExerciseId" = "WorkoutExercise"."id");

-- CreateIndex
CREATE INDEX "WorkoutExercise_userId_exerciseId_lastSetAt_idx" ON "WorkoutExercise"("userId", "exerciseId", "lastSetAt");
