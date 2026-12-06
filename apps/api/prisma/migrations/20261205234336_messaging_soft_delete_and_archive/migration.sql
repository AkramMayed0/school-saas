-- AlterTable
ALTER TABLE `ConversationParticipant` ADD COLUMN `archivedAt` DATETIME(3) NULL,
    ADD COLUMN `clearedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `DirectMessage` ADD COLUMN `deletedAt` DATETIME(3) NULL;
