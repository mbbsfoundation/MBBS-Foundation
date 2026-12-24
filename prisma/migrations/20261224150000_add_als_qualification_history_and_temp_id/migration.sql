-- Additive migration for ALS Instructor Qualification History & Temporary ALS ID (TMP-ALS-XXXXXX) pathway
-- Safe & non-destructive: preserves all existing registry records, permanent IDs, nominations, and activity logs.

-- 1. Instructor Registry additions
ALTER TABLE "IAPAlsBlsInstructorRegistry"
  ADD COLUMN IF NOT EXISTS "temporaryInstructorId" TEXT,
  ADD COLUMN IF NOT EXISTS "alsQualificationHistory" JSONB,
  ADD COLUMN IF NOT EXISTS "alsQualificationSubmittedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "IAPAlsBlsInstructorRegistry_temporaryInstructorId_key"
  ON "IAPAlsBlsInstructorRegistry"("temporaryInstructorId");

-- 2. Self-Nomination linkage additions (retains association across temporary -> permanent ID upgrade)
ALTER TABLE "IAPAlsBlsNomination"
  ADD COLUMN IF NOT EXISTS "temporaryAlsInstructorId" TEXT,
  ADD COLUMN IF NOT EXISTS "instructorRegistryId" TEXT,
  ADD COLUMN IF NOT EXISTS "instructorRegistryKey" TEXT;

CREATE INDEX IF NOT EXISTS "IAPAlsBlsNomination_instructorRegistryId_idx"
  ON "IAPAlsBlsNomination"("instructorRegistryId");

CREATE INDEX IF NOT EXISTS "IAPAlsBlsNomination_temporaryAlsInstructorId_idx"
  ON "IAPAlsBlsNomination"("temporaryAlsInstructorId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'IAPAlsBlsNomination_instructorRegistryId_fkey'
  ) THEN
    ALTER TABLE "IAPAlsBlsNomination"
      ADD CONSTRAINT "IAPAlsBlsNomination_instructorRegistryId_fkey"
      FOREIGN KEY ("instructorRegistryId")
      REFERENCES "IAPAlsBlsInstructorRegistry"("id")
      ON DELETE SET NULL
      ON UPDATE CASCADE;
  END IF;
END $$;
