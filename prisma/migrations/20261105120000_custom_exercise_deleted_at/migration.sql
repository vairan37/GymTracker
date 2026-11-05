-- A deleted custom exercise that is still used by a workout is hidden rather
-- than removed, so past sessions, history and stats keep it. Set means hidden
-- from the library, the pickers and the duplicate-name check.

-- AlterTable
ALTER TABLE "Exercise" ADD COLUMN "deletedAt" DATETIME;
