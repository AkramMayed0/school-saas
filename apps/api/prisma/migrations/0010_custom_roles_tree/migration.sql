-- CreateTable
CREATE TABLE "CustomRole" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "key" TEXT,
    "nameAr" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "description" TEXT,
    "color" TEXT NOT NULL DEFAULT '#4F46E5',
    "parentRoleId" TEXT,
    "permissions" JSONB NOT NULL,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomRole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchoolMembershipCustomRole" (
    "id" TEXT NOT NULL,
    "membershipId" TEXT NOT NULL,
    "customRoleId" TEXT NOT NULL,

    CONSTRAINT "SchoolMembershipCustomRole_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CustomRole_schoolId_idx" ON "CustomRole"("schoolId");

-- CreateIndex
CREATE INDEX "CustomRole_parentRoleId_idx" ON "CustomRole"("parentRoleId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomRole_schoolId_key_key" ON "CustomRole"("schoolId", "key");

-- CreateIndex
CREATE INDEX "SchoolMembershipCustomRole_membershipId_idx" ON "SchoolMembershipCustomRole"("membershipId");

-- CreateIndex
CREATE INDEX "SchoolMembershipCustomRole_customRoleId_idx" ON "SchoolMembershipCustomRole"("customRoleId");

-- CreateIndex
CREATE UNIQUE INDEX "SchoolMembershipCustomRole_membershipId_customRoleId_key" ON "SchoolMembershipCustomRole"("membershipId", "customRoleId");

-- AddForeignKey
ALTER TABLE "CustomRole" ADD CONSTRAINT "CustomRole_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomRole" ADD CONSTRAINT "CustomRole_parentRoleId_fkey" FOREIGN KEY ("parentRoleId") REFERENCES "CustomRole"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolMembershipCustomRole" ADD CONSTRAINT "SchoolMembershipCustomRole_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "SchoolMembership"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolMembershipCustomRole" ADD CONSTRAINT "SchoolMembershipCustomRole_customRoleId_fkey" FOREIGN KEY ("customRoleId") REFERENCES "CustomRole"("id") ON DELETE CASCADE ON UPDATE CASCADE;
