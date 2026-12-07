-- AlterTable
ALTER TABLE `School` ADD COLUMN `studentPolicyConfig` JSON NULL;

-- AlterTable
ALTER TABLE `StudentProfile` MODIFY `status` ENUM('ACTIVE', 'GRADUATED', 'TRANSFERRED', 'WITHDRAWN', 'ON_HOLD', 'REPEATING', 'SUPPLEMENTARY') NOT NULL DEFAULT 'ACTIVE',
    ADD COLUMN `enrollmentNumber` VARCHAR(191) NULL,
    ADD COLUMN `genderTrack` VARCHAR(191) NULL,
    ADD COLUMN `studyMode` VARCHAR(191) NULL DEFAULT 'REGULAR',
    ADD COLUMN `enrollmentType` VARCHAR(191) NULL DEFAULT 'NEW',
    ADD COLUMN `seatBookedPaid` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `scholarshipJson` JSON NULL;

-- CreateTable
CREATE TABLE `ExitPledge` (
    `id` VARCHAR(191) NOT NULL,
    `schoolId` VARCHAR(191) NOT NULL,
    `studentProfileId` VARCHAR(191) NOT NULL,
    `remainingAmount` DECIMAL(10, 2) NOT NULL,
    `dueDate` DATETIME(3) NOT NULL,
    `signedByName` VARCHAR(191) NULL,
    `pledgeNotes` TEXT NULL,
    `status` ENUM('OPEN', 'FULFILLED', 'OVERDUE') NOT NULL DEFAULT 'OPEN',
    `alertSentAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ExitPledge_schoolId_status_dueDate_idx`(`schoolId`, `status`, `dueDate`),
    INDEX `ExitPledge_studentProfileId_idx`(`studentProfileId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ExitPledge` ADD CONSTRAINT `ExitPledge_schoolId_fkey` FOREIGN KEY (`schoolId`) REFERENCES `School`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ExitPledge` ADD CONSTRAINT `ExitPledge_studentProfileId_fkey` FOREIGN KEY (`studentProfileId`) REFERENCES `StudentProfile`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

