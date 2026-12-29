-- AlterTable
ALTER TABLE "events" ADD COLUMN "isPublic" BOOLEAN NOT NULL DEFAULT false;

-- Existing events in public groups follow the new create default.
UPDATE "events"
SET "isPublic" = true
WHERE "groupId" IN (SELECT "id" FROM "groups" WHERE "isPublic" = true);
