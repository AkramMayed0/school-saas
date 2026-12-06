ALTER TABLE `User`
  ADD COLUMN `isMinistryAdmin` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `ministryTitle` VARCHAR(191) NULL,
  ADD COLUMN `ministryPermissions` JSON NULL;
