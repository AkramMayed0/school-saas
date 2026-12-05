-- AlterTable
ALTER TABLE `SchoolMembership` ADD COLUMN `customFields` JSON NULL;

-- AlterTable
ALTER TABLE `Classroom` ADD COLUMN `customFields` JSON NULL;

-- AlterTable
ALTER TABLE `StudentProfile`
    ADD COLUMN `customFields` JSON NULL,
    ADD COLUMN `version` INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE `Bus` ADD COLUMN `customFields` JSON NULL;

-- AlterTable
ALTER TABLE `FeeInvoice` ADD COLUMN `customFields` JSON NULL;

-- CreateTable
CREATE TABLE `CustomFieldDefinition` (
    `id` VARCHAR(191) NOT NULL,
    `schoolId` VARCHAR(191) NOT NULL,
    `entityType` ENUM('STUDENT', 'STAFF', 'PARENT', 'CLASSROOM', 'BUS', 'INVOICE') NOT NULL,
    `key` VARCHAR(191) NOT NULL,
    `labelAr` VARCHAR(191) NOT NULL,
    `labelEn` VARCHAR(191) NULL,
    `placeholder` VARCHAR(191) NULL,
    `fieldType` ENUM('TEXT', 'TEXTAREA', 'NUMBER', 'DATE', 'SELECT', 'MULTI_SELECT', 'BOOLEAN', 'PHONE', 'EMAIL') NOT NULL,
    `optionsJson` JSON NULL,
    `isRequired` BOOLEAN NOT NULL DEFAULT false,
    `showInTable` BOOLEAN NOT NULL DEFAULT false,
    `showInExport` BOOLEAN NOT NULL DEFAULT false,
    `visibility` ENUM('ADMIN_ONLY', 'STAFF', 'PARENT_AND_STUDENT') NOT NULL DEFAULT 'ADMIN_ONLY',
    `section` VARCHAR(191) NOT NULL DEFAULT 'بيانات إضافية',
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `CustomFieldDefinition_schoolId_entityType_isActive_idx`(`schoolId`, `entityType`, `isActive`),
    UNIQUE INDEX `CustomFieldDefinition_schoolId_entityType_key_key`(`schoolId`, `entityType`, `key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SchoolFieldOverride` (
    `id` VARCHAR(191) NOT NULL,
    `schoolId` VARCHAR(191) NOT NULL,
    `entityType` ENUM('STUDENT', 'STAFF', 'PARENT', 'CLASSROOM', 'BUS', 'INVOICE') NOT NULL,
    `fieldKey` VARCHAR(191) NOT NULL,
    `isVisible` BOOLEAN NOT NULL DEFAULT true,
    `isRequired` BOOLEAN NOT NULL DEFAULT false,
    `labelAr` VARCHAR(191) NULL,

    INDEX `SchoolFieldOverride_schoolId_entityType_idx`(`schoolId`, `entityType`),
    UNIQUE INDEX `SchoolFieldOverride_schoolId_entityType_fieldKey_key`(`schoolId`, `entityType`, `fieldKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AuditLog` (
    `id` VARCHAR(191) NOT NULL,
    `schoolId` VARCHAR(191) NOT NULL,
    `actorUserId` VARCHAR(191) NOT NULL,
    `action` VARCHAR(191) NOT NULL,
    `entityType` VARCHAR(191) NOT NULL,
    `entityId` VARCHAR(191) NULL,
    `metadata` JSON NULL,
    `ipAddress` VARCHAR(191) NULL,
    `userAgent` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AuditLog_schoolId_createdAt_idx`(`schoolId`, `createdAt`),
    INDEX `AuditLog_schoolId_entityType_entityId_idx`(`schoolId`, `entityType`, `entityId`),
    INDEX `AuditLog_actorUserId_idx`(`actorUserId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `CustomFieldDefinition` ADD CONSTRAINT `CustomFieldDefinition_schoolId_fkey` FOREIGN KEY (`schoolId`) REFERENCES `School`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SchoolFieldOverride` ADD CONSTRAINT `SchoolFieldOverride_schoolId_fkey` FOREIGN KEY (`schoolId`) REFERENCES `School`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
