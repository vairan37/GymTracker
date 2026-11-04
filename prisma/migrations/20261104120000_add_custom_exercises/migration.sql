-- Custom exercises: what the user typed lives in CustomExercise; each one is
-- mirrored by an Exercise row owned by the user (ownerId), so workouts,
-- history and stats keep their single foreign key to Exercise.
-- Catalogue rows keep ownerId NULL.

-- AlterTable
ALTER TABLE "Exercise" ADD COLUMN "ownerId" TEXT REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "Exercise_ownerId_idx" ON "Exercise"("ownerId");

-- CreateTable
CREATE TABLE "CustomExercise" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "exerciseId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "muscleGroup" TEXT NOT NULL,
    "equipment" TEXT NOT NULL,
    "instructions" TEXT NOT NULL,
    "imageUrl" TEXT,
    "imageKind" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CustomExercise_exerciseId_fkey" FOREIGN KEY ("exerciseId") REFERENCES "Exercise" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CustomExercise_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "CustomExercise_exerciseId_key" ON "CustomExercise"("exerciseId");

-- CreateIndex
CREATE INDEX "CustomExercise_ownerId_idx" ON "CustomExercise"("ownerId");
