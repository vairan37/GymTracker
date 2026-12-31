-- Account deletion. Additive: one new table, linked to nothing.

-- CreateTable
CREATE TABLE "DeletedAccount" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "deletedAt" DATETIME NOT NULL,
    "filesDeletedAt" DATETIME
);

-- CreateIndex
CREATE INDEX "DeletedAccount_deletedAt_idx" ON "DeletedAccount"("deletedAt");
