-- AlterTable
ALTER TABLE "User" ADD COLUMN "isMinistryAdmin" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "ministryTitle" TEXT,
ADD COLUMN "ministryPermissions" JSONB;
