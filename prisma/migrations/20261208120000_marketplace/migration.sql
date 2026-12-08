-- Marketplace: users publish their custom exercises, others copy them.
-- Additive only: every new column is nullable, so existing rows stay private,
-- unhidden originals. Columns are added in place (no table rebuild), as in
-- 20261104120000_add_custom_exercises.

-- AlterTable: public name on the marketplace (the email is never shown).
ALTER TABLE "User" ADD COLUMN "displayName" TEXT;

-- AlterTable: publication state, hiding by reports, and the copy's source.
ALTER TABLE "CustomExercise" ADD COLUMN "publishedAt" DATETIME;
ALTER TABLE "CustomExercise" ADD COLUMN "hiddenAt" DATETIME;
ALTER TABLE "CustomExercise" ADD COLUMN "sourceId" TEXT REFERENCES "CustomExercise" ("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "ExerciseReport" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "customExerciseId" TEXT NOT NULL,
    "reporterId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExerciseReport_customExerciseId_fkey" FOREIGN KEY ("customExerciseId") REFERENCES "CustomExercise" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ExerciseReport_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "User_displayName_key" ON "User"("displayName");
CREATE INDEX "CustomExercise_publishedAt_idx" ON "CustomExercise"("publishedAt");
CREATE INDEX "CustomExercise_sourceId_idx" ON "CustomExercise"("sourceId");
CREATE UNIQUE INDEX "ExerciseReport_customExerciseId_reporterId_key" ON "ExerciseReport"("customExerciseId", "reporterId");
