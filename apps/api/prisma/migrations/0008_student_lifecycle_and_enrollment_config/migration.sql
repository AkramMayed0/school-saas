-- AlterTable: School enrollmentConfig
ALTER TABLE `School` ADD COLUMN `enrollmentConfig` JSON NULL;

-- AlterTable: StudentProfile lifecycle & follow-up fields
ALTER TABLE `StudentProfile`
  MODIFY COLUMN `status` ENUM('PROVISIONAL', 'UNCONFIRMED', 'CONFIRMED', 'ACTIVE', 'INACTIVE', 'GRADUATED', 'TRANSFERRED', 'ARCHIVED') NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN `exitReason` VARCHAR(191) NULL,
  ADD COLUMN `responsiveness` VARCHAR(191) NULL,
  ADD COLUMN `certificateCollected` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `statusNote` TEXT NULL;

-- AlterTable: StudentEnrollment lifecycle & follow-up fields
ALTER TABLE `StudentEnrollment`
  MODIFY COLUMN `status` ENUM('PROVISIONAL', 'UNCONFIRMED', 'CONFIRMED', 'ACTIVE', 'INACTIVE', 'GRADUATED', 'TRANSFERRED', 'ARCHIVED') NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN `exitReason` VARCHAR(191) NULL,
  ADD COLUMN `responsiveness` VARCHAR(191) NULL,
  ADD COLUMN `certificateCollected` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `statusNote` TEXT NULL,
  ADD COLUMN `confirmedAt` DATETIME(3) NULL,
  ADD COLUMN `activatedAt` DATETIME(3) NULL,
  ADD COLUMN `archivedAt` DATETIME(3) NULL;
