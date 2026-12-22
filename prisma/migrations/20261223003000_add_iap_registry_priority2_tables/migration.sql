-- CreateTable
CREATE TABLE "IAPAlsBlsRegistryAuditLog" (
    "id" TEXT NOT NULL,
    "registryId" TEXT NOT NULL,
    "registryKey" TEXT NOT NULL,
    "actionType" TEXT NOT NULL,
    "previousStatus" TEXT,
    "newStatus" TEXT,
    "previousCategory" TEXT,
    "newCategory" TEXT,
    "previousInstructorId" TEXT,
    "allocatedInstructorId" TEXT,
    "allocatedZone" TEXT,
    "allocatedYear" INTEGER,
    "note" TEXT,
    "metadata" JSONB,
    "adminPrincipal" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IAPAlsBlsRegistryAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IAPAlsBlsInstructorVerificationToken" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "normalizedEmail" TEXT NOT NULL,
    "registryKey" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "ipHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IAPAlsBlsInstructorVerificationToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IAPAlsBlsInstructorChangeRequest" (
    "id" TEXT NOT NULL,
    "registryId" TEXT NOT NULL,
    "registryKey" TEXT NOT NULL,
    "submittedByEmail" TEXT NOT NULL,
    "requestType" TEXT NOT NULL,
    "proposedUpdates" JSONB NOT NULL,
    "evidenceNote" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING_REVIEW',
    "adminNote" TEXT,
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IAPAlsBlsInstructorChangeRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "IAPAlsBlsRegistryAuditLog_registryId_createdAt_idx" ON "IAPAlsBlsRegistryAuditLog"("registryId", "createdAt");

-- CreateIndex
CREATE INDEX "IAPAlsBlsRegistryAuditLog_allocatedInstructorId_idx" ON "IAPAlsBlsRegistryAuditLog"("allocatedInstructorId");

-- CreateIndex
CREATE INDEX "IAPAlsBlsRegistryAuditLog_actionType_createdAt_idx" ON "IAPAlsBlsRegistryAuditLog"("actionType", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "IAPAlsBlsInstructorVerificationToken_tokenHash_key" ON "IAPAlsBlsInstructorVerificationToken"("tokenHash");

-- CreateIndex
CREATE INDEX "IAPAlsBlsInstructorVerificationToken_normalizedEmail_createdAt_idx" ON "IAPAlsBlsInstructorVerificationToken"("normalizedEmail", "createdAt");

-- CreateIndex
CREATE INDEX "IAPAlsBlsInstructorVerificationToken_ipHash_createdAt_idx" ON "IAPAlsBlsInstructorVerificationToken"("ipHash", "createdAt");

-- CreateIndex
CREATE INDEX "IAPAlsBlsInstructorChangeRequest_registryId_status_idx" ON "IAPAlsBlsInstructorChangeRequest"("registryId", "status");

-- CreateIndex
CREATE INDEX "IAPAlsBlsInstructorChangeRequest_status_createdAt_idx" ON "IAPAlsBlsInstructorChangeRequest"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "IAPAlsBlsRegistryAuditLog" ADD CONSTRAINT "IAPAlsBlsRegistryAuditLog_registryId_fkey" FOREIGN KEY ("registryId") REFERENCES "IAPAlsBlsInstructorRegistry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IAPAlsBlsInstructorChangeRequest" ADD CONSTRAINT "IAPAlsBlsInstructorChangeRequest_registryId_fkey" FOREIGN KEY ("registryId") REFERENCES "IAPAlsBlsInstructorRegistry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

