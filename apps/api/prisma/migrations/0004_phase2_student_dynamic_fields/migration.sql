-- AlterTable
ALTER TABLE `CustomFieldDefinition`
    ADD COLUMN `helpText` VARCHAR(191) NULL,
    ADD COLUMN `validationRules` JSON NULL;
