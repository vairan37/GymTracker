-- Password change from the settings. Additive.
--
-- "sessionVersion" goes up with each change: a session carrying another
-- number is signed out. Sessions from before carry none, read as 0.
-- A plain ADD COLUMN on purpose: Prisma's own version recreates "User", and
-- dropping the old table would cascade to every workout.
ALTER TABLE "User" ADD COLUMN "sessionVersion" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "PasswordAttempt" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PasswordAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "PasswordAttempt_userId_createdAt_idx" ON "PasswordAttempt"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "PasswordAttempt_createdAt_idx" ON "PasswordAttempt"("createdAt");
