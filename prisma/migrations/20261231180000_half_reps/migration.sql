-- Half reps: "reps" and "repsRight" become REAL (8.5). SQLite cannot change a
-- column type, so SetLog is copied as is into a new table. Nothing references
-- SetLog, and whole reps keep their value.
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_SetLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workoutExerciseId" TEXT NOT NULL,
    "setNumber" INTEGER NOT NULL,
    "setType" TEXT NOT NULL DEFAULT 'normal',
    "dropIndex" INTEGER NOT NULL DEFAULT 0,
    "unilateral" BOOLEAN NOT NULL DEFAULT false,
    "reps" REAL,
    "weight" REAL,
    "repsRight" REAL,
    "weightRight" REAL,
    "rpe" REAL,
    "note" TEXT,
    "clientId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME,
    "clientUpdatedAt" DATETIME,
    "durationSec" INTEGER,
    "distanceKm" REAL,
    CONSTRAINT "SetLog_workoutExerciseId_fkey" FOREIGN KEY ("workoutExerciseId") REFERENCES "WorkoutExercise" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_SetLog" ("clientId", "clientUpdatedAt", "createdAt", "distanceKm", "dropIndex", "durationSec", "id", "note", "reps", "repsRight", "rpe", "setNumber", "setType", "unilateral", "updatedAt", "weight", "weightRight", "workoutExerciseId") SELECT "clientId", "clientUpdatedAt", "createdAt", "distanceKm", "dropIndex", "durationSec", "id", "note", "reps", "repsRight", "rpe", "setNumber", "setType", "unilateral", "updatedAt", "weight", "weightRight", "workoutExerciseId" FROM "SetLog";
DROP TABLE "SetLog";
ALTER TABLE "new_SetLog" RENAME TO "SetLog";
CREATE UNIQUE INDEX "SetLog_clientId_key" ON "SetLog"("clientId");
CREATE INDEX "SetLog_workoutExerciseId_idx" ON "SetLog"("workoutExerciseId");
CREATE INDEX "SetLog_updatedAt_idx" ON "SetLog"("updatedAt");
CREATE UNIQUE INDEX "SetLog_workoutExerciseId_setNumber_dropIndex_key" ON "SetLog"("workoutExerciseId", "setNumber", "dropIndex");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
