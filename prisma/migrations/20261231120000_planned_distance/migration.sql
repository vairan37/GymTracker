-- Exercises logged as a distance (treadmill, rowing…): the planned distance
-- of each set. Additive only: one nullable column. "trackMode" already
-- takes any text, "distance" needs nothing there.

-- AlterTable
ALTER TABLE "WorkoutExercise" ADD COLUMN "plannedDistanceKm" REAL;
