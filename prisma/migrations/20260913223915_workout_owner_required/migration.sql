-- RedefineTables
-- Phase 2 of 2: userId is now required, with a real FK + ON DELETE CASCADE.
-- Every existing row was backfilled to an owner before this ran.
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Workout" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "date" DATETIME,
    "isTemplate" BOOLEAN NOT NULL DEFAULT false,
    "sourceId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Workout_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Workout_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Workout" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Workout" ("id", "userId", "name", "date", "isTemplate", "sourceId", "createdAt")
SELECT "id", "userId", "name", "date", "isTemplate", "sourceId", "createdAt" FROM "Workout";
DROP TABLE "Workout";
ALTER TABLE "new_Workout" RENAME TO "Workout";
CREATE INDEX "Workout_userId_idx" ON "Workout"("userId");
PRAGMA foreign_key_check;
PRAGMA foreign_keys=ON;
