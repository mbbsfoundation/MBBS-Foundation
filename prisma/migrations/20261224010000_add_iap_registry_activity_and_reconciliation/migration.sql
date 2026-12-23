-- AlterTable
ALTER TABLE "IAPAlsBlsInstructorRegistry"
ADD COLUMN "alternateEmails" JSONB,
ADD COLUMN "activityStatus" TEXT,
ADD COLUMN "activityStatusNote" TEXT,
ADD COLUMN "activityCoursesLast12Months" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "activityCoursesLast24Months" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "activityEvaluatedAt" TIMESTAMP(3),
ADD COLUMN "revalidationStatus" TEXT,
ADD COLUMN "revalidationValidUntil" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "IAPAlsBlsInstructorCourseLog" (
    "id" TEXT NOT NULL,
    "registryId" TEXT NOT NULL,
    "registryKey" TEXT NOT NULL,
    "courseDate" TIMESTAMP(3) NOT NULL,
    "venue" TEXT NOT NULL,
    "courseDirectorName" TEXT NOT NULL,
    "courseId" TEXT,
    "dedupeFingerprint" TEXT NOT NULL,
    "verificationStatus" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "verifiedBy" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IAPAlsBlsInstructorCourseLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "IAPAlsBlsInstructorRegistry_category_activityStatus_idx" ON "IAPAlsBlsInstructorRegistry"("category", "activityStatus");

-- CreateIndex
CREATE UNIQUE INDEX "IAPAlsBlsInstructorCourseLog_registryId_dedupeFingerprint_key" ON "IAPAlsBlsInstructorCourseLog"("registryId", "dedupeFingerprint");

-- CreateIndex
CREATE INDEX "IAPAlsBlsInstructorCourseLog_registryId_courseDate_idx" ON "IAPAlsBlsInstructorCourseLog"("registryId", "courseDate");

-- CreateIndex
CREATE INDEX "IAPAlsBlsInstructorCourseLog_verificationStatus_createdAt_idx" ON "IAPAlsBlsInstructorCourseLog"("verificationStatus", "createdAt");

-- AddForeignKey
ALTER TABLE "IAPAlsBlsInstructorCourseLog" ADD CONSTRAINT "IAPAlsBlsInstructorCourseLog_registryId_fkey" FOREIGN KEY ("registryId") REFERENCES "IAPAlsBlsInstructorRegistry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

