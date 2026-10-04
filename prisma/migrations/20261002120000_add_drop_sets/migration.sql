-- Sets logged before this migration could share a setNumber (deleting a set
-- never renumbered the rest, and the next set took count + 1). Renumber only
-- the affected exercises, keeping their order, so the unique index below can
-- be created. Exercises without duplicates keep their numbers untouched.
UPDATE "SetLog"
SET "setNumber" = (
    SELECT "rn" FROM (
        SELECT "id", ROW_NUMBER() OVER (
            PARTITION BY "workoutExerciseId" ORDER BY "setNumber", "createdAt", "id"
        ) AS "rn"
        FROM "SetLog"
    ) AS "r"
    WHERE "r"."id" = "SetLog"."id"
)
WHERE "workoutExerciseId" IN (
    SELECT "workoutExerciseId" FROM "SetLog"
    GROUP BY "workoutExerciseId", "setNumber"
    HAVING COUNT(*) > 1
);

-- AlterTable
ALTER TABLE "SetLog" ADD COLUMN "setType" TEXT NOT NULL DEFAULT 'normal';
ALTER TABLE "SetLog" ADD COLUMN "dropIndex" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE UNIQUE INDEX "SetLog_workoutExerciseId_setNumber_dropIndex_key" ON "SetLog"("workoutExerciseId", "setNumber", "dropIndex");

-- AlterTable
ALTER TABLE "WorkoutExercise" ADD COLUMN "plannedSetType" TEXT NOT NULL DEFAULT 'normal';
ALTER TABLE "WorkoutExercise" ADD COLUMN "dropSteps" INTEGER NOT NULL DEFAULT 3;
ALTER TABLE "WorkoutExercise" ADD COLUMN "dropAmount" REAL NOT NULL DEFAULT 20;
ALTER TABLE "WorkoutExercise" ADD COLUMN "dropUnit" TEXT NOT NULL DEFAULT 'percent';
ALTER TABLE "WorkoutExercise" ADD COLUMN "dropScope" TEXT NOT NULL DEFAULT 'last';
