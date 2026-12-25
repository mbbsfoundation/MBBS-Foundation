-- Additive table for persistent IAP ALS-BLS portal settings (e.g. Accepting Nominations ON/OFF).
-- Does not alter existing nomination, registry, or website tables.

CREATE TABLE IF NOT EXISTS "IAPAlsBlsPortalSettings" (
  "key" TEXT NOT NULL,
  "acceptingNominations" BOOLEAN NOT NULL DEFAULT true,
  "updatedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "IAPAlsBlsPortalSettings_pkey" PRIMARY KEY ("key")
);

