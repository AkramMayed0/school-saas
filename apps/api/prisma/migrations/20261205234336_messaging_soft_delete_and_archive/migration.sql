-- AlterTable
ALTER TABLE "ConversationParticipant" ADD COLUMN "archivedAt" TIMESTAMP(3),
ADD COLUMN "clearedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "DirectMessage" ADD COLUMN "deletedAt" TIMESTAMP(3);
