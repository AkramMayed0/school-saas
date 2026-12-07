-- CreateTable
CREATE TABLE `CustomRole` (
    `id` VARCHAR(191) NOT NULL,
    `schoolId` VARCHAR(191) NOT NULL,
    `key` VARCHAR(191) NULL,
    `nameAr` VARCHAR(191) NOT NULL,
    `nameEn` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `color` VARCHAR(191) NOT NULL DEFAULT '#4F46E5',
    `parentRoleId` VARCHAR(191) NULL,
    `permissions` JSON NOT NULL,
    `isSystem` BOOLEAN NOT NULL DEFAULT false,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `CustomRole_schoolId_idx`(`schoolId`),
    INDEX `CustomRole_parentRoleId_idx`(`parentRoleId`),
    UNIQUE INDEX `CustomRole_schoolId_key_key`(`schoolId`, `key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SchoolMembershipCustomRole` (
    `id` VARCHAR(191) NOT NULL,
    `membershipId` VARCHAR(191) NOT NULL,
    `customRoleId` VARCHAR(191) NOT NULL,

    INDEX `SchoolMembershipCustomRole_membershipId_idx`(`membershipId`),
    INDEX `SchoolMembershipCustomRole_customRoleId_idx`(`customRoleId`),
    UNIQUE INDEX `SchoolMembershipCustomRole_membershipId_customRoleId_key`(`membershipId`, `customRoleId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `CustomRole` ADD CONSTRAINT `CustomRole_schoolId_fkey` FOREIGN KEY (`schoolId`) REFERENCES `School`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CustomRole` ADD CONSTRAINT `CustomRole_parentRoleId_fkey` FOREIGN KEY (`parentRoleId`) REFERENCES `CustomRole`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SchoolMembershipCustomRole` ADD CONSTRAINT `SchoolMembershipCustomRole_membershipId_fkey` FOREIGN KEY (`membershipId`) REFERENCES `SchoolMembership`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SchoolMembershipCustomRole` ADD CONSTRAINT `SchoolMembershipCustomRole_customRoleId_fkey` FOREIGN KEY (`customRoleId`) REFERENCES `CustomRole`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
