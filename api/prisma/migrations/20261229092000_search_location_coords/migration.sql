-- AlterTable
ALTER TABLE "groups" ADD COLUMN "locationName" TEXT;
ALTER TABLE "groups" ADD COLUMN "locationAddress" TEXT;
ALTER TABLE "groups" ADD COLUMN "latitude" REAL;
ALTER TABLE "groups" ADD COLUMN "longitude" REAL;

-- AlterTable
ALTER TABLE "events" ADD COLUMN "latitude" REAL;
ALTER TABLE "events" ADD COLUMN "longitude" REAL;

-- CreateIndex
CREATE INDEX "groups_isPublic_idx" ON "groups"("isPublic");

-- CreateIndex
CREATE INDEX "events_groupId_idx" ON "events"("groupId");

-- CreateIndex
CREATE INDEX "events_isPublic_idx" ON "events"("isPublic");

-- CreateIndex
CREATE INDEX "group_members_userId_idx" ON "group_members"("userId");

-- CreateIndex
CREATE INDEX "polls_groupId_idx" ON "polls"("groupId");
