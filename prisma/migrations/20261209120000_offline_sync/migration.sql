-- Offline sync: pull cursor (updatedAt, server time), "last write wins"
-- stamp (clientUpdatedAt, device time) and tombstones for deletions.
-- Existing rows get updatedAt from their creation, so a full resync
-- returns them and an incremental pull sees them as old.

-- AlterTable
ALTER TABLE "Workout" ADD COLUMN "clientUpdatedAt" DATETIME;
ALTER TABLE "Workout" ADD COLUMN "updatedAt" DATETIME;

-- AlterTable
ALTER TABLE "WorkoutExercise" ADD COLUMN "clientUpdatedAt" DATETIME;
ALTER TABLE "WorkoutExercise" ADD COLUMN "updatedAt" DATETIME;

-- AlterTable
ALTER TABLE "SetLog" ADD COLUMN "clientUpdatedAt" DATETIME;
ALTER TABLE "SetLog" ADD COLUMN "updatedAt" DATETIME;

-- CreateTable
CREATE TABLE "Tombstone" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "deletedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Tombstone_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Tombstone_userId_deletedAt_idx" ON "Tombstone"("userId", "deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Tombstone_entity_entityId_key" ON "Tombstone"("entity", "entityId");

-- CreateIndex
CREATE INDEX "Workout_userId_updatedAt_idx" ON "Workout"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "WorkoutExercise_userId_updatedAt_idx" ON "WorkoutExercise"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "SetLog_updatedAt_idx" ON "SetLog"("updatedAt");

-- Backfill
UPDATE "Workout" SET "updatedAt" = "createdAt";
UPDATE "SetLog" SET "updatedAt" = "createdAt";
UPDATE "WorkoutExercise"
SET "updatedAt" = (SELECT "createdAt" FROM "Workout" WHERE "Workout"."id" = "WorkoutExercise"."workoutId");
