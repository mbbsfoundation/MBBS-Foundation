import crypto from "crypto";
import { prisma as defaultPrisma } from "@/lib/prisma";
import { RateLimitConfigError, RateLimitExceededError } from "./nominationService";

export const LOOKUP_NOT_FOUND_MESSAGE =
  "No matching confirmed ALS Instructor record was found. Please check the Name, Mobile Number, or Email entered, or enter your existing ALS Instructor ID manually.";

export const MAX_LOOKUP_RESULTS = 10;

const LOOKUP_RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOOKUP_MAX_PER_IP = 20;
const LOOKUP_MAX_PER_QUERY = 8;
const LOOKUP_RETENTION_MS = 24 * 60 * 60 * 1000; // 24 hours
const STRICT_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export class LookupValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LookupValidationError";
  }
}

export interface EligibleAlsInstructorMatch {
  instructorName: string;
  instructorId: string;
  state: string;
  zone: string;
  qualificationYear: number;
}

export interface EligibleAlsLookupResponse {
  found: boolean;
  matches: EligibleAlsInstructorMatch[];
  totalMatches: number;
  hasMore: boolean;
}

export type ParsedLookupQuery =
  | { kind: "email"; normalizedQuery: string; rateLimitKey: string }
  | { kind: "mobile"; normalizedQuery: string; rateLimitKey: string }
  | {
      kind: "name";
      normalizedQuery: string;
      compactQuery: string;
      tokens: string[];
      rateLimitKey: string;
    };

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
  namespace: "ip" | "query",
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
 * Normalizes an instructor name by ignoring "Dr"/"Dr.", punctuation, and extraneous spaces
 * while preserving letters inside names (e.g., "Drishti" or "Narendra").
 */
export function normalizeNameForLookup(raw?: string | null): string {
  if (!raw) return "";
  return raw
    .replace(/(^|[\s,])dr\.(?=\s|[a-zA-Z]|$)/gi, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/(^|\s)dr(?=\s|$)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Normalizes Indian mobile numbers by removing spaces, separators, and +91 / 91 / leading 0
 * prefixes and returning strictly a complete 10-digit mobile number or null.
 */
export function normalizeMobile10Digits(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || /[a-zA-Z]/.test(trimmed)) return null;

  let digits = trimmed.replace(/\D/g, "");
  if (digits.length === 14 && digits.startsWith("0091")) {
    digits = digits.slice(4);
  } else if (digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }

  if (digits.length !== 10 || /^0+$/.test(digits)) {
    return null;
  }
  return digits;
}

export function extractEmailTokens(raw?: string | null): string[] {
  if (!raw) return [];
  const parts = raw
    .split(/[,;\s/<>]+/)
    .map((p) => p.trim().toLowerCase())
    .filter((p) => STRICT_EMAIL_REGEX.test(p));
  return Array.from(new Set(parts));
}

export function extractMobileTokens(raw?: string | null): string[] {
  if (!raw) return [];
  const parts = raw
    .split(/[,;/|\n]+/)
    .map((p) => normalizeMobile10Digits(p))
    .filter((p): p is string => Boolean(p));
  return Array.from(new Set(parts));
}

export function parseInstructorLookupQuery(rawInput: unknown): ParsedLookupQuery {
  if (typeof rawInput !== "string") {
    throw new LookupValidationError(
      "Please enter a Name, 10-digit Mobile Number, or Email address."
    );
  }

  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 120 || trimmed.includes("*") || trimmed.includes("%")) {
    throw new LookupValidationError(
      "Please enter a valid Name (minimum 3 characters), 10-digit Mobile Number, or Email address."
    );
  }

  if (trimmed.includes("@")) {
    const emailNorm = trimmed.toLowerCase();
    if (emailNorm.length > 254 || !STRICT_EMAIL_REGEX.test(emailNorm)) {
      throw new LookupValidationError(
        "Please enter a valid email address, 10-digit mobile number, or instructor name."
      );
    }
    return {
      kind: "email",
      normalizedQuery: emailNorm,
      rateLimitKey: `email:${emailNorm}`,
    };
  }

  if (!/[a-zA-Z]/.test(trimmed)) {
    const mobile10 = normalizeMobile10Digits(trimmed);
    if (!mobile10) {
      throw new LookupValidationError(
        "Please enter a complete 10-digit mobile number (with or without +91), a valid email address, or an instructor name."
      );
    }
    return {
      kind: "mobile",
      normalizedQuery: mobile10,
      rateLimitKey: `mobile:${mobile10}`,
    };
  }

  const normalizedName = normalizeNameForLookup(trimmed);
  if (normalizedName.length < 3) {
    throw new LookupValidationError(
      "Please enter at least 3 characters for name search, a complete 10-digit mobile number, or a valid email address."
    );
  }

  return {
    kind: "name",
    normalizedQuery: normalizedName,
    compactQuery: normalizedName.replace(/\s+/g, ""),
    tokens: normalizedName.split(" ").filter(Boolean),
    rateLimitKey: `name:${normalizedName}`,
  };
}

/**
 * Enforces multi-instance persistent PostgreSQL rate limiting for instructor ID lookups
 * keyed strictly by HMAC-SHA256 hashes of client IP and normalized query.
 * Never logs or persists raw search queries, emails, mobile numbers, or IPs.
 */
export async function enforceInstructorLookupRateLimit(params: {
  clientIp: string | null;
  rateLimitKey?: string;
  normalizedEmail?: string;
}): Promise<void> {
  const now = Date.now();
  const windowStart = new Date(now - LOOKUP_RATE_WINDOW_MS);
  const cleanupBefore = new Date(now - LOOKUP_RETENTION_MS);

  const keyRaw =
    params.rateLimitKey ||
    (params.normalizedEmail ? `email:${params.normalizedEmail}` : "unknown");
  const ipKey = hashLookupRateLimitKey("ip", params.clientIp || "unknown");
  const queryKey = hashLookupRateLimitKey("query", keyRaw);

  await defaultPrisma.iAPAlsBlsRateLimitEvent.deleteMany({
    where: { createdAt: { lt: cleanupBefore } },
  });

  const [recentIpCount, recentQueryCount] = await Promise.all([
    defaultPrisma.iAPAlsBlsRateLimitEvent.count({
      where: { ipHash: ipKey, createdAt: { gte: windowStart } },
    }),
    defaultPrisma.iAPAlsBlsRateLimitEvent.count({
      where: { ipHash: queryKey, createdAt: { gte: windowStart } },
    }),
  ]);

  if (recentIpCount >= LOOKUP_MAX_PER_IP || recentQueryCount >= LOOKUP_MAX_PER_QUERY) {
    throw new RateLimitExceededError(Math.ceil(LOOKUP_RATE_WINDOW_MS / 1000));
  }

  await defaultPrisma.iAPAlsBlsRateLimitEvent.createMany({
    data: [
      { ipHash: ipKey, outcome: "LOOKUP_IP" },
      { ipHash: queryKey, outcome: "LOOKUP_QUERY" },
    ],
  });
}

function formatZoneLabel(zoneRaw?: string | null): string {
  const clean = (zoneRaw || "").trim();
  if (!clean) return "";
  return /\bzone$/i.test(clean) ? clean : `${clean} Zone`;
}

function getDisplayInstructorName(row: {
  certificateName: string | null;
  formName: string | null;
  legacyName: string | null;
}): string {
  return (
    row.certificateName?.trim() ||
    row.formName?.trim() ||
    row.legacyName?.trim() ||
    "Confirmed ALS Instructor"
  );
}

function scoreNameMatch(
  parsed: Extract<ParsedLookupQuery, { kind: "name" }>,
  candidateNames: Array<string | null>
): number | null {
  let bestRank: number | null = null;

  for (const rawCand of candidateNames) {
    const normCand = normalizeNameForLookup(rawCand);
    if (!normCand) continue;

    let rank: number | null = null;
    if (normCand === parsed.normalizedQuery) {
      rank = 0; // Exact normalized full-name match
    } else if (normCand.replace(/\s+/g, "") === parsed.compactQuery) {
      rank = 1; // Exact match ignoring internal spaces
    } else {
      const candWords = normCand.split(" ").filter(Boolean);
      if (
        normCand.startsWith(parsed.normalizedQuery) ||
        candWords.some((w) => w.startsWith(parsed.normalizedQuery))
      ) {
        rank = 2; // Prefix / word-start match
      } else if (
        normCand.includes(parsed.normalizedQuery) ||
        (parsed.tokens.length >= 2 &&
          parsed.tokens.every((tok) => normCand.includes(tok)))
      ) {
        rank = 3; // Partial substring or multi-token match
      }
    }

    if (rank !== null && (bestRank === null || rank < bestRank)) {
      bestRank = rank;
    }
  }

  return bestRank;
}

/**
 * Queries strictly the canonical IAPAlsBlsInstructorRegistry for eligible, confirmed
 * ALS credentials matching Name, 10-digit Mobile, or Email.
 * Maintains all existing eligibility rules and never exposes emails, mobile numbers, or private details.
 */
export async function lookupEligibleAlsInstructors(
  parsed: ParsedLookupQuery
): Promise<EligibleAlsLookupResponse> {
  const currentYear = new Date().getFullYear();

  const candidates = await defaultPrisma.iAPAlsBlsInstructorRegistry.findMany({
    where: {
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
      certificateName: true,
      formName: true,
      legacyName: true,
      state: true,
      idZone: true,
      currentZone: true,
      normalizedEmail: true,
      rawEmail: true,
      mobile: true,
    },
  });

  const ranked: Array<{ rank: number; match: EligibleAlsInstructorMatch }> = [];

  for (const row of candidates) {
    if (
      row.category !== "ALS" ||
      !row.idLocked ||
      !row.nominationLookupEligible ||
      !row.instructorId ||
      typeof row.idYear !== "number"
    ) {
      continue;
    }

    const instructorId = row.instructorId.trim();
    if (
      !instructorId ||
      /^(IM|BLS|IP)[-_]/i.test(instructorId) ||
      row.idYear < 1980 ||
      row.idYear > currentYear
    ) {
      continue;
    }

    let matchRank: number | null = null;

    if (parsed.kind === "email") {
      const emails = new Set<string>([
        ...extractEmailTokens(row.normalizedEmail),
        ...extractEmailTokens(row.rawEmail),
      ]);
      if (emails.has(parsed.normalizedQuery)) {
        matchRank = 0;
      }
    } else if (parsed.kind === "mobile") {
      const mobiles = new Set<string>(extractMobileTokens(row.mobile));
      if (mobiles.has(parsed.normalizedQuery)) {
        matchRank = 0;
      }
    } else {
      matchRank = scoreNameMatch(parsed, [
        row.certificateName,
        row.formName,
        row.legacyName,
      ]);
    }

    if (matchRank === null) continue;

    ranked.push({
      rank: matchRank,
      match: {
        instructorName: getDisplayInstructorName(row),
        instructorId,
        state: (row.state || "").trim(),
        zone: formatZoneLabel(row.idZone || row.currentZone),
        qualificationYear: row.idYear,
      },
    });
  }

  ranked.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    const nameCmp = a.match.instructorName.localeCompare(b.match.instructorName);
    if (nameCmp !== 0) return nameCmp;
    return a.match.instructorId.localeCompare(b.match.instructorId);
  });

  const totalMatches = ranked.length;
  const matches = ranked.slice(0, MAX_LOOKUP_RESULTS).map((r) => r.match);

  return {
    found: totalMatches > 0,
    matches,
    totalMatches,
    hasMore: totalMatches > MAX_LOOKUP_RESULTS,
  };
}

/**
 * Legacy helper retained for compatibility with email-only callers;
 * delegates strictly to lookupEligibleAlsInstructors.
 */
export async function lookupEligibleAlsInstructorByEmail(
  normalizedEmail: string
): Promise<{ found: boolean; instructorId?: string; qualificationYear?: number }> {
  try {
    const parsed = parseInstructorLookupQuery(normalizedEmail);
    if (parsed.kind !== "email") return { found: false };
    const res = await lookupEligibleAlsInstructors(parsed);
    const first = res.matches[0];
    if (!first) return { found: false };
    return {
      found: true,
      instructorId: first.instructorId,
      qualificationYear: first.qualificationYear,
    };
  } catch {
    return { found: false };
  }
}
