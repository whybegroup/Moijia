-- AlterTable
ALTER TABLE "group_posts" ADD COLUMN "activityKey" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "group_posts_groupId_activityKey_key" ON "group_posts"("groupId", "activityKey");
