-- CreateEnum
CREATE TYPE "IAPEmailAcknowledgementStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'DISABLED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "IAPInstructorVerificationStatus" ADD VALUE 'CLARIFICATION_REQUIRED';
ALTER TYPE "IAPInstructorVerificationStatus" ADD VALUE 'NOT_ELIGIBLE';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "IAPPositionReviewStatus" ADD VALUE 'RECOMMENDED';
ALTER TYPE "IAPPositionReviewStatus" ADD VALUE 'WAITLISTED';
ALTER TYPE "IAPPositionReviewStatus" ADD VALUE 'NOT_RECOMMENDED';

-- AlterTable
ALTER TABLE "IAPAlsBlsNomination" ADD COLUMN     "acknowledgementEmailAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "acknowledgementEmailStatus" "IAPEmailAcknowledgementStatus" NOT NULL DEFAULT 'PENDING';

-- CreateTable
CREATE TABLE "IAPAlsBlsReviewAuditLog" (
    "id" TEXT NOT NULL,
    "nominationId" TEXT NOT NULL,
    "positionPreferenceId" TEXT,
    "auditType" TEXT NOT NULL,
    "targetLabel" TEXT,
    "oldStatus" TEXT,
    "newStatus" TEXT,
    "note" TEXT,
    "adminPrincipal" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IAPAlsBlsReviewAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "IAPAlsBlsReviewAuditLog_nominationId_createdAt_idx" ON "IAPAlsBlsReviewAuditLog"("nominationId", "createdAt");

-- CreateIndex
CREATE INDEX "IAPAlsBlsReviewAuditLog_positionPreferenceId_createdAt_idx" ON "IAPAlsBlsReviewAuditLog"("positionPreferenceId", "createdAt");

-- AddForeignKey
ALTER TABLE "IAPAlsBlsReviewAuditLog" ADD CONSTRAINT "IAPAlsBlsReviewAuditLog_nominationId_fkey" FOREIGN KEY ("nominationId") REFERENCES "IAPAlsBlsNomination"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IAPAlsBlsReviewAuditLog" ADD CONSTRAINT "IAPAlsBlsReviewAuditLog_positionPreferenceId_fkey" FOREIGN KEY ("positionPreferenceId") REFERENCES "IAPAlsBlsPositionPreference"("id") ON DELETE SET NULL ON UPDATE CASCADE;

