/*
  Warnings:

  - You are about to drop the `group_friendships` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropIndex
DROP INDEX "group_friendships_fromGroupId_toGroupId_key";

-- DropIndex
DROP INDEX "group_friendships_toGroupId_status_idx";

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "group_friendships";
PRAGMA foreign_keys=on;

-- CreateTable
CREATE TABLE "group_parent_requests" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "childGroupId" TEXT NOT NULL,
    "parentGroupId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "requestedBy" TEXT NOT NULL,
    "decidedBy" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "group_parent_requests_childGroupId_fkey" FOREIGN KEY ("childGroupId") REFERENCES "groups" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "group_parent_requests_parentGroupId_fkey" FOREIGN KEY ("parentGroupId") REFERENCES "groups" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_groups" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "desc" TEXT NOT NULL,
    "announcement" TEXT,
    "thumbnail" TEXT,
    "avatarSeed" TEXT,
    "inviteCode" TEXT,
    "requireApprovalToJoin" BOOLEAN NOT NULL DEFAULT true,
    "maxStorageBytes" TEXT NOT NULL DEFAULT '1073741824',
    "sizeTier" TEXT NOT NULL DEFAULT 'small',
    "pendingSizeTier" TEXT,
    "pendingSource" TEXT,
    "sizeStartedAt" DATETIME,
    "graceEndsAt" DATETIME,
    "graceNotifiedAt" DATETIME,
    "sizeProductId" TEXT,
    "createdBy" TEXT NOT NULL,
    "updatedBy" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "deletedBy" TEXT,
    "parentId" TEXT,
    CONSTRAINT "groups_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "groups" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_groups" ("announcement", "avatarSeed", "createdAt", "createdBy", "deletedAt", "deletedBy", "desc", "graceEndsAt", "graceNotifiedAt", "id", "inviteCode", "maxStorageBytes", "name", "pendingSizeTier", "pendingSource", "requireApprovalToJoin", "sizeProductId", "sizeStartedAt", "sizeTier", "thumbnail", "updatedAt", "updatedBy") SELECT "announcement", "avatarSeed", "createdAt", "createdBy", "deletedAt", "deletedBy", "desc", "graceEndsAt", "graceNotifiedAt", "id", "inviteCode", "maxStorageBytes", "name", "pendingSizeTier", "pendingSource", "requireApprovalToJoin", "sizeProductId", "sizeStartedAt", "sizeTier", "thumbnail", "updatedAt", "updatedBy" FROM "groups";
DROP TABLE "groups";
ALTER TABLE "new_groups" RENAME TO "groups";
CREATE UNIQUE INDEX "groups_inviteCode_key" ON "groups"("inviteCode");
CREATE INDEX "groups_parentId_idx" ON "groups"("parentId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "group_parent_requests_parentGroupId_status_idx" ON "group_parent_requests"("parentGroupId", "status");

-- CreateIndex
CREATE INDEX "group_parent_requests_childGroupId_status_idx" ON "group_parent_requests"("childGroupId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "group_parent_requests_childGroupId_parentGroupId_key" ON "group_parent_requests"("childGroupId", "parentGroupId");
