-- CreateTable
CREATE TABLE "IAPAlsBlsInstructorRegistry" (
    "id" TEXT NOT NULL,
    "registryKey" TEXT NOT NULL,
    "instructorId" TEXT,
    "idStatus" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "credentialTitle" TEXT,
    "certificateName" TEXT,
    "legacyName" TEXT,
    "formName" TEXT,
    "currentDesignation" TEXT,
    "institution" TEXT,
    "state" TEXT,
    "district" TEXT,
    "currentZone" TEXT,
    "idZone" TEXT,
    "idYear" INTEGER,
    "credentialDate" TEXT,
    "datePrecision" TEXT,
    "yearBasis" TEXT,
    "reportedDate" TEXT,
    "reportedZone" TEXT,
    "reportedCategory" TEXT,
    "normalizedEmail" TEXT,
    "rawEmail" TEXT,
    "mobile" TEXT,
    "addressPrivate" TEXT,
    "officeBearerRole" TEXT,
    "centreDetails" TEXT,
    "photoUrl" TEXT,
    "verificationKey" TEXT,
    "credentialRelease" TEXT,
    "publicSearchStatus" TEXT,
    "reviewRequired" BOOLEAN NOT NULL DEFAULT false,
    "reviewReason" TEXT,
    "matchMethod" TEXT,
    "legacyId" TEXT,
    "sourceResponseRows" TEXT,
    "lastResponseAt" TEXT,
    "legacySource" TEXT,
    "reviewDecision" TEXT,
    "reviewCorrection" TEXT,
    "idLocked" BOOLEAN NOT NULL DEFAULT false,
    "approvalBasis" TEXT,
    "idFinalizedOn" TEXT,
    "nominationLookupEligible" BOOLEAN NOT NULL DEFAULT false,
    "profileUpdateRequired" BOOLEAN NOT NULL DEFAULT false,
    "profileUpdateFields" TEXT,
    "userConfirmedAt" TIMESTAMP(3),
    "userConfirmedFields" JSONB,
    "historicalAliases" JSONB,
    "sourceSnapshotLabel" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IAPAlsBlsInstructorRegistry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "IAPAlsBlsInstructorRegistry_registryKey_key" ON "IAPAlsBlsInstructorRegistry"("registryKey");

-- CreateIndex
CREATE UNIQUE INDEX "IAPAlsBlsInstructorRegistry_instructorId_key" ON "IAPAlsBlsInstructorRegistry"("instructorId");

-- CreateIndex
CREATE UNIQUE INDEX "IAPAlsBlsInstructorRegistry_normalizedEmail_key" ON "IAPAlsBlsInstructorRegistry"("normalizedEmail");

-- CreateIndex
CREATE UNIQUE INDEX "IAPAlsBlsInstructorRegistry_verificationKey_key" ON "IAPAlsBlsInstructorRegistry"("verificationKey");

-- CreateIndex
CREATE INDEX "IAPAlsBlsInstructorRegistry_normalizedEmail_category_idLocked_nom_idx" ON "IAPAlsBlsInstructorRegistry"("normalizedEmail", "category", "idLocked", "nominationLookupEligible");

-- CreateIndex
CREATE INDEX "IAPAlsBlsInstructorRegistry_category_idLocked_idx" ON "IAPAlsBlsInstructorRegistry"("category", "idLocked");

