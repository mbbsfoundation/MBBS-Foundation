-- Additive migration for Temporary IM ID (TMP-IM-XXXXXX) self-nomination pathway.
-- Nomination-only pathway: preserves all existing registry records, permanent/temporary ALS IDs, and nominations.

ALTER TYPE "IAPInstructorVerificationStatus"
  ADD VALUE IF NOT EXISTS 'IM_CREDENTIAL_VERIFICATION_PENDING';

ALTER TABLE "IAPAlsBlsNomination"
  ADD COLUMN IF NOT EXISTS "isTemporaryImPathway" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "temporaryImInstructorId" TEXT,
  ADD COLUMN IF NOT EXISTS "imAlsCourseVenue" TEXT,
  ADD COLUMN IF NOT EXISTS "imAlsCourseDirector" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "IAPAlsBlsNomination_temporaryImInstructorId_key"
  ON "IAPAlsBlsNomination"("temporaryImInstructorId");

CREATE INDEX IF NOT EXISTS "IAPAlsBlsNomination_isTemporaryImPathway_idx"
  ON "IAPAlsBlsNomination"("isTemporaryImPathway");
