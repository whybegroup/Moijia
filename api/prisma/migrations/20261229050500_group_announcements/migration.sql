-- CreateTable
CREATE TABLE "group_announcements" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "groupId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "group_announcements_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "groups" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "group_announcement_entries" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "announcementId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "updatedBy" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "group_announcement_entries_announcementId_fkey" FOREIGN KEY ("announcementId") REFERENCES "group_announcements" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "group_announcements_groupId_position_key" ON "group_announcements"("groupId", "position");

-- CreateIndex
CREATE INDEX "group_announcement_entries_announcementId_createdAt_idx" ON "group_announcement_entries"("announcementId", "createdAt");


-- Carry over each group's existing announcement
INSERT INTO "group_announcements" ("id", "groupId", "position", "createdBy", "createdAt")
SELECT lower(hex(randomblob(16))), "id", 1, "updatedBy", "updatedAt"
FROM "groups"
WHERE "announcement" IS NOT NULL AND trim("announcement") <> '';

INSERT INTO "group_announcement_entries" ("id", "announcementId", "body", "createdBy", "updatedBy", "createdAt", "updatedAt")
SELECT lower(hex(randomblob(16))), a."id", trim(g."announcement"), a."createdBy", a."createdBy", a."createdAt", a."createdAt"
FROM "group_announcements" a JOIN "groups" g ON g."id" = a."groupId";
