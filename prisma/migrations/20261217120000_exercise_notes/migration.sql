-- Personal notes on exercises (machine settings…): one per user and exercise,
-- private to its author. Additive only: a new table, nothing else changes.

-- CreateTable
CREATE TABLE "ExerciseNote" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "exerciseId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    "clientUpdatedAt" DATETIME NOT NULL,
    CONSTRAINT "ExerciseNote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ExerciseNote_exerciseId_fkey" FOREIGN KEY ("exerciseId") REFERENCES "Exercise" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "ExerciseNote_userId_exerciseId_key" ON "ExerciseNote"("userId", "exerciseId");
CREATE INDEX "ExerciseNote_userId_updatedAt_idx" ON "ExerciseNote"("userId", "updatedAt");
