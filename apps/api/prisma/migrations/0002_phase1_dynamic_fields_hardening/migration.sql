-- CreateEnum
CREATE TYPE "CustomFieldEntity" AS ENUM ('STUDENT', 'STAFF', 'PARENT', 'CLASSROOM', 'BUS', 'INVOICE');

-- CreateEnum
CREATE TYPE "CustomFieldType" AS ENUM ('TEXT', 'TEXTAREA', 'NUMBER', 'DATE', 'SELECT', 'MULTI_SELECT', 'BOOLEAN', 'PHONE', 'EMAIL');

-- CreateEnum
CREATE TYPE "CustomFieldVisibility" AS ENUM ('ADMIN_ONLY', 'STAFF', 'PARENT_AND_STUDENT');

-- AlterTable
ALTER TABLE "SchoolMembership" ADD COLUMN "customFields" JSONB;

-- AlterTable
ALTER TABLE "Classroom" ADD COLUMN "customFields" JSONB;

-- AlterTable
ALTER TABLE "StudentProfile" ADD COLUMN "customFields" JSONB,
ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "Bus" ADD COLUMN "customFields" JSONB;

-- AlterTable
ALTER TABLE "FeeInvoice" ADD COLUMN "customFields" JSONB;

-- CreateTable
CREATE TABLE "CustomFieldDefinition" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "entityType" "CustomFieldEntity" NOT NULL,
    "key" TEXT NOT NULL,
    "labelAr" TEXT NOT NULL,
    "labelEn" TEXT,
    "placeholder" TEXT,
    "fieldType" "CustomFieldType" NOT NULL,
    "optionsJson" JSONB,
    "isRequired" BOOLEAN NOT NULL DEFAULT false,
    "showInTable" BOOLEAN NOT NULL DEFAULT false,
    "showInExport" BOOLEAN NOT NULL DEFAULT false,
    "visibility" "CustomFieldVisibility" NOT NULL DEFAULT 'ADMIN_ONLY',
    "section" TEXT NOT NULL DEFAULT 'بيانات إضافية',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomFieldDefinition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchoolFieldOverride" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "entityType" "CustomFieldEntity" NOT NULL,
    "fieldKey" TEXT NOT NULL,
    "isVisible" BOOLEAN NOT NULL DEFAULT true,
    "isRequired" BOOLEAN NOT NULL DEFAULT false,
    "labelAr" TEXT,

    CONSTRAINT "SchoolFieldOverride_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "metadata" JSONB,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CustomFieldDefinition_schoolId_entityType_isActive_idx" ON "CustomFieldDefinition"("schoolId", "entityType", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "CustomFieldDefinition_schoolId_entityType_key_key" ON "CustomFieldDefinition"("schoolId", "entityType", "key");

-- CreateIndex
CREATE INDEX "SchoolFieldOverride_schoolId_entityType_idx" ON "SchoolFieldOverride"("schoolId", "entityType");

-- CreateIndex
CREATE UNIQUE INDEX "SchoolFieldOverride_schoolId_entityType_fieldKey_key" ON "SchoolFieldOverride"("schoolId", "entityType", "fieldKey");

-- CreateIndex
CREATE INDEX "AuditLog_schoolId_createdAt_idx" ON "AuditLog"("schoolId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_schoolId_entityType_entityId_idx" ON "AuditLog"("schoolId", "entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_actorUserId_idx" ON "AuditLog"("actorUserId");

-- AddForeignKey
ALTER TABLE "CustomFieldDefinition" ADD CONSTRAINT "CustomFieldDefinition_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolFieldOverride" ADD CONSTRAINT "SchoolFieldOverride_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;
