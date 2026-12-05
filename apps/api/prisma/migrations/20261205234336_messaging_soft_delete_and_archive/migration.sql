-- AlterTable
ALTER TABLE `conversationparticipant` ADD COLUMN `archivedAt` DATETIME(3) NULL,
    ADD COLUMN `clearedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `directmessage` ADD COLUMN `deletedAt` DATETIME(3) NULL;
