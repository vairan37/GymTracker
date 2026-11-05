-- Rest timer started after each logged set, in seconds. 0 turns it off.

-- AlterTable
ALTER TABLE "User" ADD COLUMN "restSeconds" INTEGER NOT NULL DEFAULT 90;
