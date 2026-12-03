-- Order of the templates on the "Séances" page, set from its edit mode.
-- 0 for everything existing: ties fall back to newest first, as before.

-- AlterTable
ALTER TABLE "Workout" ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0;
