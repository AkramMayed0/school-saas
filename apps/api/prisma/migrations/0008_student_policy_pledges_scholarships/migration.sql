-- CreateEnum
CREATE TYPE "PledgeStatus" AS ENUM ('OPEN', 'FULFILLED', 'OVERDUE');

-- AlterEnum
ALTER TYPE "StudentStatus" ADD VALUE IF NOT EXISTS 'WITHDRAWN';
ALTER TYPE "StudentStatus" ADD VALUE IF NOT EXISTS 'ON_HOLD';
ALTER TYPE "StudentStatus" ADD VALUE IF NOT EXISTS 'REPEATING';
ALTER TYPE "StudentStatus" ADD VALUE IF NOT EXISTS 'SUPPLEMENTARY';

-- AlterTable
ALTER TABLE "School" ADD COLUMN "studentPolicyConfig" JSONB;

-- AlterTable
ALTER TABLE "StudentProfile" ADD COLUMN "enrollmentNumber" TEXT,
ADD COLUMN "genderTrack" TEXT,
ADD COLUMN "studyMode" TEXT DEFAULT 'REGULAR',
ADD COLUMN "enrollmentType" TEXT DEFAULT 'NEW',
ADD COLUMN "seatBookedPaid" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "scholarshipJson" JSONB;

-- CreateTable
CREATE TABLE "ExitPledge" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "studentProfileId" TEXT NOT NULL,
    "remainingAmount" DECIMAL(10,2) NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "signedByName" TEXT,
    "pledgeNotes" TEXT,
    "status" "PledgeStatus" NOT NULL DEFAULT 'OPEN',
    "alertSentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExitPledge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExitPledge_schoolId_status_dueDate_idx" ON "ExitPledge"("schoolId", "status", "dueDate");

-- CreateIndex
CREATE INDEX "ExitPledge_studentProfileId_idx" ON "ExitPledge"("studentProfileId");

-- AddForeignKey
ALTER TABLE "ExitPledge" ADD CONSTRAINT "ExitPledge_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExitPledge" ADD CONSTRAINT "ExitPledge_studentProfileId_fkey" FOREIGN KEY ("studentProfileId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
