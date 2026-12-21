import crypto from "crypto";
import { prisma as defaultPrisma } from "@/lib/prisma";
import { RateLimitConfigError, RateLimitExceededError } from "./nominationService";

export const LOOKUP_NOT_FOUND_MESSAGE =
  "No finalized ALS Instructor ID was found for this email. Please check your registered email address or contact your zonal coordinator. You may enter your existing ALS Instructor ID manually.";

const LOOKUP_RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOOKUP_MAX_PER_IP = 15;
const LOOKUP_MAX_PER_EMAIL = 6;
const LOOKUP_RETENTION_MS = 24 * 60 * 60 * 1000; // 24 hours

function getRateLimitSalt(): string {
  const configuredSalt = (process.env.IAP_RATE_LIMIT_SALT || "").trim();
  if (process.env.NODE_ENV === "production") {
    if (!configuredSalt || configuredSalt.length < 16) {
      throw new RateLimitConfigError(
        "IAP_RATE_LIMIT_SALT must be configured (minimum 16 characters) in production."
      );
    }
  }
  return configuredSalt || "iap-als-bls-dev-only-rate-limit-salt";
}

export function hashLookupRateLimitKey(
  namespace: "ip" | "email",
  value: string
): string {
  const salt = getRateLimitSalt();
  return crypto
    .createHmac("sha256", salt)
    .update(`lookup:${namespace}:${value.trim().toLowerCase()}`)
    .digest("hex")
    .slice(0, 64);
}

/**
 * Enforces multi-instance persistent PostgreSQL rate limiting for instructor ID lookups
 * keyed strictly by HMAC-SHA256 hashes of client IP and normalized target email.
 * Never logs or persists raw email addresses or IPs.
 */
export async function enforceInstructorLookupRateLimit(params: {
  clientIp: string | null;
  normalizedEmail: string;
}): Promise<void> {
  const now = Date.now();
  const windowStart = new Date(now - LOOKUP_RATE_WINDOW_MS);
  const cleanupBefore = new Date(now - LOOKUP_RETENTION_MS);

  const ipKey = hashLookupRateLimitKey("ip", params.clientIp || "unknown");
  const emailKey = hashLookupRateLimitKey("email", params.normalizedEmail);

  await defaultPrisma.iAPAlsBlsRateLimitEvent.deleteMany({
    where: { createdAt: { lt: cleanupBefore } },
  });

  const [recentIpCount, recentEmailCount] = await Promise.all([
    defaultPrisma.iAPAlsBlsRateLimitEvent.count({
      where: { ipHash: ipKey, createdAt: { gte: windowStart } },
    }),
    defaultPrisma.iAPAlsBlsRateLimitEvent.count({
      where: { ipHash: emailKey, createdAt: { gte: windowStart } },
    }),
  ]);

  if (recentIpCount >= LOOKUP_MAX_PER_IP || recentEmailCount >= LOOKUP_MAX_PER_EMAIL) {
    throw new RateLimitExceededError(Math.ceil(LOOKUP_RATE_WINDOW_MS / 1000));
  }

  await defaultPrisma.iAPAlsBlsRateLimitEvent.createMany({
    data: [
      { ipHash: ipKey, outcome: "LOOKUP_IP" },
      { ipHash: emailKey, outcome: "LOOKUP_EMAIL" },
    ],
  });
}

export interface EligibleAlsLookupResult {
  found: boolean;
  instructorId?: string;
  qualificationYear?: number;
}

/**
 * Queries strictly the canonical IAPAlsBlsInstructorRegistry for finalized,
 * lookup-eligible ALS credentials. Never returns IM tracking codes, BLS, IP,
 * pending ALS records, names, emails, or personal data.
 */
export async function lookupEligibleAlsInstructorByEmail(
  normalizedEmail: string
): Promise<EligibleAlsLookupResult> {
  const cleanEmail = normalizedEmail.trim().toLowerCase();
  if (!cleanEmail) {
    return { found: false };
  }

  const record = await defaultPrisma.iAPAlsBlsInstructorRegistry.findFirst({
    where: {
      normalizedEmail: cleanEmail,
      category: "ALS",
      idLocked: true,
      nominationLookupEligible: true,
      instructorId: { not: null },
      idYear: { not: null },
    },
    select: {
      instructorId: true,
      idYear: true,
      category: true,
      idLocked: true,
      nominationLookupEligible: true,
    },
  });

  if (
    !record ||
    record.category !== "ALS" ||
    !record.idLocked ||
    !record.nominationLookupEligible ||
    !record.instructorId ||
    typeof record.idYear !== "number"
  ) {
    return { found: false };
  }

  const instructorId = record.instructorId.trim();
  const qualificationYear = record.idYear;
  const currentYear = new Date().getFullYear();

  // Defense in depth: reject IM tracking, BLS, IP prefixes or out-of-range years
  if (
    !instructorId ||
    /^(IM|BLS|IP)[-_]/i.test(instructorId) ||
    qualificationYear < 1980 ||
    qualificationYear > currentYear
  ) {
    return { found: false };
  }

  return {
    found: true,
    instructorId,
    qualificationYear,
  };
}

