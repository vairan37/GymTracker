-- Unilateral sets: reps/weight become the left side, these hold the right.
-- Existing rows stay bilateral.

-- AlterTable
ALTER TABLE "SetLog" ADD COLUMN "unilateral" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "SetLog" ADD COLUMN "repsRight" INTEGER;
ALTER TABLE "SetLog" ADD COLUMN "weightRight" REAL;
