-- AlterEnum
ALTER TYPE "StudentStatus" ADD VALUE IF NOT EXISTS 'PROVISIONAL';
ALTER TYPE "StudentStatus" ADD VALUE IF NOT EXISTS 'UNCONFIRMED';
ALTER TYPE "StudentStatus" ADD VALUE IF NOT EXISTS 'CONFIRMED';
ALTER TYPE "StudentStatus" ADD VALUE IF NOT EXISTS 'INACTIVE';
ALTER TYPE "StudentStatus" ADD VALUE IF NOT EXISTS 'ARCHIVED';

-- AlterTable: School enrollmentConfig
ALTER TABLE "School" ADD COLUMN "enrollmentConfig" JSONB;

-- AlterTable: StudentProfile lifecycle & follow-up fields
ALTER TABLE "StudentProfile" ADD COLUMN "exitReason" TEXT,
ADD COLUMN "responsiveness" TEXT,
ADD COLUMN "certificateCollected" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "statusNote" TEXT;

-- AlterTable: StudentEnrollment lifecycle & follow-up fields
ALTER TABLE "StudentEnrollment" ADD COLUMN "exitReason" TEXT,
ADD COLUMN "responsiveness" TEXT,
ADD COLUMN "certificateCollected" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "statusNote" TEXT,
ADD COLUMN "confirmedAt" TIMESTAMP(3),
ADD COLUMN "activatedAt" TIMESTAMP(3),
ADD COLUMN "archivedAt" TIMESTAMP(3);
