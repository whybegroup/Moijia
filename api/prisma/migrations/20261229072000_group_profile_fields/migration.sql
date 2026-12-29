-- AlterTable
ALTER TABLE "groups" ADD COLUMN "location" TEXT;
ALTER TABLE "groups" ADD COLUMN "category" TEXT;
ALTER TABLE "groups" ADD COLUMN "isPublic" BOOLEAN NOT NULL DEFAULT false;
