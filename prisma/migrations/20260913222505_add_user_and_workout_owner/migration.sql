-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- AlterTable
-- userId is nullable here (phase 1 of 2): existing Workout rows predate the
-- User model. It becomes required once every row is backfilled to an owner
-- (see the follow-up migration that adds the NOT NULL constraint + FK).
ALTER TABLE "Workout" ADD COLUMN "userId" TEXT;

-- CreateIndex
CREATE INDEX "Workout_userId_idx" ON "Workout"("userId");
