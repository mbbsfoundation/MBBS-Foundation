-- CreateEnum
CREATE TYPE "IAPBoardType" AS ENUM ('EXECUTIVE_BOARD', 'SCIENTIFIC_BOARD');

-- CreateEnum
CREATE TYPE "IAPExecutivePositionCode" AS ENUM ('JOINT_NATIONAL_CONVENER', 'JOINT_ZONAL_COORDINATOR', 'STATE_COORDINATOR', 'SCHOOL_CPR_PROGRAMME_COORDINATOR', 'NURSING_ALS_COORDINATOR');

-- CreateEnum
CREATE TYPE "IAPScientificPositionCode" AS ENUM ('CHAIRPERSON_SCIENTIFIC_BOARD', 'CO_CHAIR_BLS_TASK_FORCE', 'CO_CHAIR_ALS_TASK_FORCE', 'MEMBER_BLS_TASK_FORCE', 'MEMBER_ALS_TASK_FORCE');

-- CreateEnum
CREATE TYPE "IAPLeadershipRoleCode" AS ENUM ('NATIONAL_CONVENER', 'JOINT_NATIONAL_CONVENER', 'ZONAL_COORDINATOR', 'JOINT_ZONAL_COORDINATOR', 'STATE_COORDINATOR', 'OTHER_LEADERSHIP_RESPONSIBILITY', 'NONE');

-- CreateEnum
CREATE TYPE "IAPScientificPathway" AS ENUM ('LEADERSHIP_EXPERIENCE', 'SCIENTIFIC_ACADEMIC_CONTRIBUTION', 'BOTH');

-- CreateEnum
CREATE TYPE "IAPNominationStatus" AS ENUM ('SUBMITTED', 'UNDER_REVIEW', 'VERIFIED', 'CLOSED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "IAPInstructorVerificationStatus" AS ENUM ('PENDING_VERIFICATION', 'VERIFIED_VALID', 'FLAGGED_FOR_CLARIFICATION', 'NOT_VERIFIED');

-- CreateEnum
CREATE TYPE "IAPPositionReviewStatus" AS ENUM ('PENDING_REVIEW', 'UNDER_REVIEW', 'SHORTLISTED', 'SELECTED', 'NOT_SELECTED', 'WITHDRAWN');

-- CreateTable
CREATE TABLE "IAPAlsBlsNomination" (
    "id" TEXT NOT NULL,
    "referenceNumber" TEXT NOT NULL,
    "nominationCycle" TEXT NOT NULL DEFAULT '2027-2028',
    "executiveBoardTenure" TEXT,
    "scientificBoardMembershipType" TEXT,
    "fullName" TEXT NOT NULL,
    "dateOfBirth" TIMESTAMP(3) NOT NULL,
    "currentDesignation" TEXT NOT NULL,
    "institutionName" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "stateOrUt" TEXT NOT NULL,
    "zone" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "normalizedEmail" TEXT NOT NULL,
    "mobileWhatsapp" TEXT NOT NULL,
    "iapMembershipNumber" TEXT,
    "alsInstructorId" TEXT NOT NULL,
    "yearBecameAlsInstructor" INTEGER NOT NULL,
    "appliedExecutiveBoard" BOOLEAN NOT NULL DEFAULT false,
    "appliedScientificBoard" BOOLEAN NOT NULL DEFAULT false,
    "executiveFirstPreference" "IAPExecutivePositionCode",
    "scientificFirstPreference" "IAPScientificPositionCode",
    "hasPreviousLeadership" BOOLEAN NOT NULL DEFAULT false,
    "scientificPathway" "IAPScientificPathway",
    "scientificContributionAreas" JSONB,
    "scientificContributionSummary" TEXT,
    "proposedContribution" TEXT NOT NULL,
    "confirmValidInstructor" BOOLEAN NOT NULL DEFAULT false,
    "confirmInformationAccurate" BOOLEAN NOT NULL DEFAULT false,
    "confirmWillingToContribute" BOOLEAN NOT NULL DEFAULT false,
    "consentForScreening" BOOLEAN NOT NULL DEFAULT false,
    "declaredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "applicationStatus" "IAPNominationStatus" NOT NULL DEFAULT 'SUBMITTED',
    "verificationStatus" "IAPInstructorVerificationStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "verifiedBy" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "adminRemarks" TEXT,
    "acknowledgementEmailSent" BOOLEAN NOT NULL DEFAULT false,
    "acknowledgementEmailSentAt" TIMESTAMP(3),
    "acknowledgementEmailError" TEXT,
    "ipHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IAPAlsBlsNomination_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IAPAlsBlsPositionPreference" (
    "id" TEXT NOT NULL,
    "nominationId" TEXT NOT NULL,
    "boardType" "IAPBoardType" NOT NULL,
    "positionCode" TEXT NOT NULL,
    "positionLabel" TEXT NOT NULL,
    "isFirstPreference" BOOLEAN NOT NULL DEFAULT false,
    "applicableZone" TEXT,
    "applicableStateOrUt" TEXT,
    "tenureType" TEXT,
    "reviewStatus" "IAPPositionReviewStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "reviewerNotes" TEXT,
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IAPAlsBlsPositionPreference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IAPAlsBlsLeadershipHistory" (
    "id" TEXT NOT NULL,
    "nominationId" TEXT NOT NULL,
    "roleCode" "IAPLeadershipRoleCode" NOT NULL,
    "roleLabel" TEXT NOT NULL,
    "customRoleTitle" TEXT,
    "tenureText" TEXT NOT NULL,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IAPAlsBlsLeadershipHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IAPAlsBlsCourseContribution" (
    "id" TEXT NOT NULL,
    "nominationId" TEXT NOT NULL,
    "yearsActiveAlsInstructor" INTEGER NOT NULL,
    "alsInstructorCoursesLifetime" INTEGER NOT NULL,
    "alsInstructorCoursesLast2Years" INTEGER NOT NULL,
    "alsDirectorCoursesLifetime" INTEGER NOT NULL,
    "alsDirectorCoursesLast2Years" INTEGER NOT NULL,
    "alsCoordinatorCoursesLifetime" INTEGER NOT NULL,
    "alsCoordinatorCoursesLast2Years" INTEGER NOT NULL,
    "cprBlsAwarenessProgrammesLast2Years" INTEGER NOT NULL,
    "otherOrganizationalContributions" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IAPAlsBlsCourseContribution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IAPAlsBlsRateLimitEvent" (
    "id" TEXT NOT NULL,
    "ipHash" TEXT NOT NULL,
    "outcome" TEXT NOT NULL DEFAULT 'ATTEMPT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IAPAlsBlsRateLimitEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "IAPAlsBlsNomination_referenceNumber_key" ON "IAPAlsBlsNomination"("referenceNumber");

-- CreateIndex
CREATE INDEX "IAPAlsBlsNomination_nominationCycle_applicationStatus_idx" ON "IAPAlsBlsNomination"("nominationCycle", "applicationStatus");

-- CreateIndex
CREATE INDEX "IAPAlsBlsNomination_appliedExecutiveBoard_appliedScientific_idx" ON "IAPAlsBlsNomination"("appliedExecutiveBoard", "appliedScientificBoard");

-- CreateIndex
CREATE INDEX "IAPAlsBlsNomination_stateOrUt_idx" ON "IAPAlsBlsNomination"("stateOrUt");

-- CreateIndex
CREATE INDEX "IAPAlsBlsNomination_zone_idx" ON "IAPAlsBlsNomination"("zone");

-- CreateIndex
CREATE INDEX "IAPAlsBlsNomination_verificationStatus_idx" ON "IAPAlsBlsNomination"("verificationStatus");

-- CreateIndex
CREATE INDEX "IAPAlsBlsNomination_submittedAt_idx" ON "IAPAlsBlsNomination"("submittedAt");

-- CreateIndex
CREATE UNIQUE INDEX "IAPAlsBlsNomination_normalizedEmail_nominationCycle_key" ON "IAPAlsBlsNomination"("normalizedEmail", "nominationCycle");

-- CreateIndex
CREATE INDEX "IAPAlsBlsPositionPreference_boardType_positionCode_reviewSt_idx" ON "IAPAlsBlsPositionPreference"("boardType", "positionCode", "reviewStatus");

-- CreateIndex
CREATE INDEX "IAPAlsBlsPositionPreference_nominationId_isFirstPreference_idx" ON "IAPAlsBlsPositionPreference"("nominationId", "isFirstPreference");

-- CreateIndex
CREATE UNIQUE INDEX "IAPAlsBlsPositionPreference_nominationId_boardType_position_key" ON "IAPAlsBlsPositionPreference"("nominationId", "boardType", "positionCode");

-- CreateIndex
CREATE INDEX "IAPAlsBlsLeadershipHistory_nominationId_roleCode_idx" ON "IAPAlsBlsLeadershipHistory"("nominationId", "roleCode");

-- CreateIndex
CREATE UNIQUE INDEX "IAPAlsBlsCourseContribution_nominationId_key" ON "IAPAlsBlsCourseContribution"("nominationId");

-- CreateIndex
CREATE INDEX "IAPAlsBlsRateLimitEvent_ipHash_createdAt_idx" ON "IAPAlsBlsRateLimitEvent"("ipHash", "createdAt");

-- CreateIndex
CREATE INDEX "IAPAlsBlsRateLimitEvent_createdAt_idx" ON "IAPAlsBlsRateLimitEvent"("createdAt");

-- AddForeignKey
ALTER TABLE "IAPAlsBlsPositionPreference" ADD CONSTRAINT "IAPAlsBlsPositionPreference_nominationId_fkey" FOREIGN KEY ("nominationId") REFERENCES "IAPAlsBlsNomination"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IAPAlsBlsLeadershipHistory" ADD CONSTRAINT "IAPAlsBlsLeadershipHistory_nominationId_fkey" FOREIGN KEY ("nominationId") REFERENCES "IAPAlsBlsNomination"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IAPAlsBlsCourseContribution" ADD CONSTRAINT "IAPAlsBlsCourseContribution_nominationId_fkey" FOREIGN KEY ("nominationId") REFERENCES "IAPAlsBlsNomination"("id") ON DELETE CASCADE ON UPDATE CASCADE;

