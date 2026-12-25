import crypto from "crypto";
import { prisma as defaultPrisma } from "@/lib/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";
import {
  EXECUTIVE_BOARD_POSITIONS,
  SCIENTIFIC_BOARD_POSITIONS,
  NOMINATION_CYCLE_CONFIG,
  type ExecutivePositionCode,
  type ScientificPositionCode,
} from "./nominationConfig";
import type { SanitizedNominationData } from "./nominationValidation";
import { getActiveNominationCycle } from "./portalConfig";
import { sendNominationAcknowledgementEmail } from "./nominationEmail";

export const MAX_RATE_LIMIT_REQUESTS_PER_WINDOW = 25;
export const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const RATE_LIMIT_RETENTION_MS = 24 * 60 * 60 * 1000; // 24 hours

export class RateLimitConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RateLimitConfigError";
  }
}

export class DuplicateNominationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DuplicateNominationError";
  }
}

export class RateLimitExceededError extends Error {
  retryAfterSeconds: number;
  constructor(retryAfterSeconds: number) {
    super("Too many submission attempts. Please wait a few minutes before trying again.");
    this.name = "RateLimitExceededError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/**
 * Resolves trusted client IP preferring platform-verified edge headers
 * before falling back to x-forwarded-for.
 */
export function getTrustedClientIp(request: Request): string | null {
  const vercelIp = request.headers.get("x-vercel-forwarded-for");
  if (vercelIp && vercelIp.trim()) {
    return vercelIp.split(",")[0].trim();
  }

  const cfIp = request.headers.get("cf-connecting-ip");
  if (cfIp && cfIp.trim()) {
    return cfIp.trim();
  }

  const realIp = request.headers.get("x-real-ip");
  if (realIp && realIp.trim()) {
    return realIp.trim();
  }

  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor && forwardedFor.trim()) {
    return forwardedFor.split(",")[0].trim();
  }

  return null;
}

/**
 * Computes HMAC-SHA256 hash of client IP.
 * Requires dedicated IAP_RATE_LIMIT_SALT in production (no static fallback).
 */
export function hashNominationClientIp(ip: string | null | undefined): string {
  const configuredSalt = (process.env.IAP_RATE_LIMIT_SALT || "").trim();

  if (process.env.NODE_ENV === "production") {
    if (!configuredSalt || configuredSalt.length < 16) {
      throw new RateLimitConfigError(
        "IAP_RATE_LIMIT_SALT must be configured (minimum 16 characters) in production."
      );
    }
  }

  const salt = configuredSalt || "iap-als-bls-dev-only-rate-limit-salt";
  const normalizedIp = (ip || "unknown").trim();
  return crypto
    .createHmac("sha256", salt)
    .update(normalizedIp)
    .digest("hex")
    .slice(0, 32);
}

/**
 * Generates a collision-resistant server-side nomination reference identifier.
 * Format: IAP-ALSBLS-2027-XXXXXXXX
 */
export function generateNominationReferenceNumber(): string {
  const suffix = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `IAP-ALSBLS-2027-${suffix}`;
}

/**
 * PostgreSQL-backed sliding-window rate limiter safe across multi-instance deployments,
 * with automatic cleanup of expired (>24h) rate-limit records.
 */
export async function enforcePersistentRateLimit(
  ipHash: string,
  db: typeof defaultPrisma = defaultPrisma,
  maxRequests: number = MAX_RATE_LIMIT_REQUESTS_PER_WINDOW
): Promise<void> {
  const now = Date.now();
  const windowStart = new Date(now - RATE_LIMIT_WINDOW_MS);
  const retentionCutoff = new Date(now - RATE_LIMIT_RETENTION_MS);

  // Best-effort cleanup of stale rate-limit records (>24h old)
  await db.iAPAlsBlsRateLimitEvent
    .deleteMany({
      where: {
        createdAt: { lt: retentionCutoff },
      },
    })
    .catch(() => {});

  const recentCount = await db.iAPAlsBlsRateLimitEvent.count({
    where: {
      ipHash,
      createdAt: { gte: windowStart },
    },
  });

  if (recentCount >= maxRequests) {
    throw new RateLimitExceededError(Math.ceil(RATE_LIMIT_WINDOW_MS / 1000));
  }

  await db.iAPAlsBlsRateLimitEvent.create({
    data: {
      ipHash,
      outcome: "ATTEMPT",
    },
  });
}

function getExecutivePositionLabel(code: ExecutivePositionCode): string {
  return (
    EXECUTIVE_BOARD_POSITIONS.find((p) => p.code === code)?.label || code
  );
}

function getScientificPositionLabel(code: ScientificPositionCode): string {
  return (
    SCIENTIFIC_BOARD_POSITIONS.find((p) => p.code === code)?.label || code
  );
}

export interface SubmissionResult {
  nominationId: string;
  referenceNumber: string;
  nominationCycle: string;
  submittedAt: string;
  boardsApplied: string[];
  positionsApplied: string[];
  executiveFirstPreferenceLabel: string | null;
  scientificFirstPreferenceLabel: string | null;
  acknowledgementEmailSent: boolean;
  isTemporaryImPathway: boolean;
  temporaryImInstructorId: string | null;
}

function isPrismaUniqueViolation(err: unknown, fieldHint?: string): boolean {
  if (!err || typeof err !== "object") return false;
  const prismaErr = err as {
    code?: string;
    message?: string;
    meta?: { target?: unknown };
  };
  if (prismaErr.code !== "P2002") return false;
  if (!fieldHint) return true;
  const target = Array.isArray(prismaErr.meta?.target)
    ? prismaErr.meta.target.join(",")
    : String(prismaErr.meta?.target || prismaErr.message || "");
  return target.toLowerCase().includes(fieldHint.toLowerCase());
}

export interface RegistryNominationLinkage {
  instructorRegistryId: string;
  instructorRegistryKey: string;
  temporaryAlsInstructorId: string | null;
  resolvedAlsInstructorId: string;
  resolvedQualificationYear?: number | null;
}

export class InvalidTemporaryInstructorIdError extends Error {
  httpStatus: number;
  constructor(message: string, httpStatus: number = 400) {
    super(message);
    this.name = "InvalidTemporaryInstructorIdError";
    this.httpStatus = httpStatus;
  }
}

const TMP_ALS_ID_FORMAT = /^TMP-ALS-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/;
const TMP_IM_ID_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

async function generateUniqueTemporaryImIdInTx(
  tx: Prisma.TransactionClient
): Promise<string> {
  for (let attempt = 0; attempt < 15; attempt++) {
    let suffix = "";
    for (let i = 0; i < 6; i++) {
      suffix += TMP_IM_ID_ALPHABET[crypto.randomInt(0, TMP_IM_ID_ALPHABET.length)];
    }
    const candidate = `TMP-IM-${suffix}`;
    const existing = await tx.iAPAlsBlsNomination.findFirst({
      where: {
        OR: [{ temporaryImInstructorId: candidate }, { alsInstructorId: candidate }],
      },
      select: { id: true },
    });
    if (!existing) {
      return candidate;
    }
  }
  throw new Error("UNABLE_TO_ALLOCATE_TEMPORARY_IM_ID");
}

/**
 * Server-side validation & registry linkage for submitted ALS Instructor IDs:
 * - Rejects any arbitrary/fabricated or withheld/non-ALS TMP-ALS-* IDs.
 * - Enforces that temporary ALS IDs can ONLY be submitted by the instructor to whom
 *   the ID was issued, verified through active registered email-link session authentication
 *   AND matching nomination email.
 * - Preserves manual permanent/legacy IDs and attaches registry linkage if present.
 */
export async function verifyAndResolveRegistryLinkageForNomination(
  params: {
    rawAlsInstructorId: string;
    nominationNormalizedEmail: string;
    verifiedInstructorSession: {
      registryKey: string;
      normalizedEmail: string;
    } | null;
  },
  db: typeof defaultPrisma = defaultPrisma
): Promise<RegistryNominationLinkage | null> {
  const trimmed = params.rawAlsInstructorId.trim();
  const upper = trimmed.toUpperCase();

  if (upper.startsWith("TMP-IM-")) {
    throw new InvalidTemporaryInstructorIdError(
      "Temporary IM IDs are generated automatically on submission via the Continue with Temporary IM ID pathway and cannot be entered manually.",
      400
    );
  }

  if (upper.startsWith("TMP-ALS-")) {
    if (!params.verifiedInstructorSession) {
      throw new InvalidTemporaryInstructorIdError(
        "A temporary ALS Instructor ID can only be used after verifying your registered email via Instructor Profile Confirmation. Please click 'Unable to find your Instructor ID? Update your Instructor Profile' to sign in and return.",
        401
      );
    }

    if (!TMP_ALS_ID_FORMAT.test(upper)) {
      throw new InvalidTemporaryInstructorIdError(
        "The entered temporary ALS Instructor ID format is invalid. Please generate your temporary ID via Update your Instructor Profile or enter a verified ALS Instructor ID.",
        400
      );
    }

    const reg = await db.iAPAlsBlsInstructorRegistry.findUnique({
      where: { temporaryInstructorId: upper },
      select: {
        id: true,
        registryKey: true,
        normalizedEmail: true,
        category: true,
        idLocked: true,
        instructorId: true,
        idYear: true,
        idStatus: true,
        temporaryInstructorId: true,
        alsQualificationHistory: true,
      },
    });

    if (
      !reg ||
      reg.category !== "ALS" ||
      reg.idStatus === "Withheld" ||
      !reg.alsQualificationHistory
    ) {
      throw new InvalidTemporaryInstructorIdError(
        "This temporary ALS Instructor ID could not be verified in the official Instructor Registry. Please update your Instructor Profile first or enter a valid permanent ALS Instructor ID.",
        400
      );
    }

    if (
      reg.registryKey !== params.verifiedInstructorSession.registryKey ||
      !reg.normalizedEmail ||
      reg.normalizedEmail !== params.verifiedInstructorSession.normalizedEmail
    ) {
      throw new InvalidTemporaryInstructorIdError(
        "This temporary ALS Instructor ID belongs to a different instructor account and cannot be used from your current session.",
        403
      );
    }

    if (reg.normalizedEmail !== params.nominationNormalizedEmail) {
      throw new InvalidTemporaryInstructorIdError(
        "Nominations using a temporary ALS Instructor ID must be submitted with the verified registered email address to which that temporary ID was issued.",
        403
      );
    }

    return {
      instructorRegistryId: reg.id,
      instructorRegistryKey: reg.registryKey,
      temporaryAlsInstructorId: reg.temporaryInstructorId || upper,
      resolvedAlsInstructorId:
        reg.idLocked && reg.instructorId ? reg.instructorId : upper,
      resolvedQualificationYear: reg.idYear,
    };
  }

  const matchedPerm = await db.iAPAlsBlsInstructorRegistry.findUnique({
    where: { instructorId: trimmed },
    select: {
      id: true,
      registryKey: true,
      temporaryInstructorId: true,
      instructorId: true,
    },
  });

  if (!matchedPerm) {
    return null;
  }

  return {
    instructorRegistryId: matchedPerm.id,
    instructorRegistryKey: matchedPerm.registryKey,
    temporaryAlsInstructorId: matchedPerm.temporaryInstructorId || null,
    resolvedAlsInstructorId: matchedPerm.instructorId || trimmed,
    resolvedQualificationYear: null,
  };
}

/**
 * Atomically persists a validated nomination within a single PostgreSQL transaction,
 * then triggers a single non-blocking acknowledgement email.
 */
export async function submitSelfNomination(
  data: SanitizedNominationData,
  options?: {
    ipHash?: string;
    db?: typeof defaultPrisma;
    registryLinkage?: RegistryNominationLinkage | null;
    beforeTransactionCommitTestHook?: (tx: Prisma.TransactionClient) => Promise<void>;
  }
): Promise<SubmissionResult> {
  const db = options?.db || defaultPrisma;
  const nominationCycle = getActiveNominationCycle();

  const boardsApplied: string[] = [];
  if (data.appliedExecutiveBoard) {
    boardsApplied.push(
      `Executive Board (${NOMINATION_CYCLE_CONFIG.executiveBoardTenure})`
    );
  }
  if (data.appliedScientificBoard) {
    boardsApplied.push("Scientific Board");
  }

  const positionsApplied: string[] = [];
  if (data.appliedExecutiveBoard) {
    for (const code of data.executivePositions) {
      const label = getExecutivePositionLabel(code);
      const isFirst = data.executiveFirstPreference === code;
      positionsApplied.push(isFirst ? `${label} (1st Preference)` : label);
    }
  }
  if (data.appliedScientificBoard) {
    for (const code of data.scientificPositions) {
      const label = getScientificPositionLabel(code);
      const isFirst = data.scientificFirstPreference === code;
      positionsApplied.push(isFirst ? `${label} (1st Preference)` : label);
    }
  }

  let createdRecord: {
    id: string;
    referenceNumber: string;
    submittedAt: Date;
    temporaryImInstructorId: string | null;
  } | null = null;

  // Retry loop solely for extremely rare referenceNumber / temporaryImInstructorId collisions (up to 5 attempts).
  // Email+cycle duplicate collisions fail immediately with DuplicateNominationError.
  for (let attempt = 0; attempt < 5; attempt++) {
    const candidateRef = generateNominationReferenceNumber();

    try {
      createdRecord = await db.$transaction(async (tx) => {
        // Pre-check inside transaction for clean messaging (DB unique index remains final concurrent guard)
        const existing = await tx.iAPAlsBlsNomination.findUnique({
          where: {
            normalizedEmail_nominationCycle: {
              normalizedEmail: data.normalizedEmail,
              nominationCycle,
            },
          },
          select: { id: true },
        });

        if (existing) {
          throw new DuplicateNominationError(
            "An expression of interest for this nomination cycle has already been recorded for this email address."
          );
        }

        const assignedTempImId = data.isTemporaryImPathway
          ? await generateUniqueTemporaryImIdInTx(tx)
          : null;

        const nomination = await tx.iAPAlsBlsNomination.create({
          data: {
            referenceNumber: candidateRef,
            nominationCycle,
            executiveBoardTenure: data.appliedExecutiveBoard
              ? NOMINATION_CYCLE_CONFIG.executiveBoardTenureCode
              : null,
            scientificBoardMembershipType: data.appliedScientificBoard
              ? NOMINATION_CYCLE_CONFIG.scientificBoardMembershipCode
              : null,

            fullName: data.fullName,
            dateOfBirth: new Date(data.dateOfBirth),
            currentDesignation: data.currentDesignation,
            institutionName: data.institutionName,
            city: data.city,
            stateOrUt: data.stateOrUt,
            zone: data.zone,
            email: data.email,
            normalizedEmail: data.normalizedEmail,
            mobileWhatsapp: data.mobileWhatsapp,
            iapMembershipNumber: data.iapMembershipNumber,
            alsInstructorId:
              assignedTempImId ||
              options?.registryLinkage?.resolvedAlsInstructorId ||
              data.alsInstructorId,
            yearBecameAlsInstructor:
              data.isTemporaryImPathway
                ? data.yearBecameAlsInstructor
                : options?.registryLinkage?.resolvedQualificationYear ||
                  data.yearBecameAlsInstructor,
            temporaryAlsInstructorId: data.isTemporaryImPathway
              ? null
              : options?.registryLinkage?.temporaryAlsInstructorId || null,
            instructorRegistryId: data.isTemporaryImPathway
              ? null
              : options?.registryLinkage?.instructorRegistryId || null,
            instructorRegistryKey: data.isTemporaryImPathway
              ? null
              : options?.registryLinkage?.instructorRegistryKey || null,
            isTemporaryImPathway: data.isTemporaryImPathway,
            temporaryImInstructorId: assignedTempImId,
            imAlsCourseVenue: data.isTemporaryImPathway
              ? data.imAlsCourseVenue
              : null,
            imAlsCourseDirector: data.isTemporaryImPathway
              ? data.imAlsCourseDirector
              : null,

            appliedExecutiveBoard: data.appliedExecutiveBoard,
            appliedScientificBoard: data.appliedScientificBoard,
            executiveFirstPreference: data.executiveFirstPreference,
            scientificFirstPreference: data.scientificFirstPreference,

            hasPreviousLeadership: data.hasPreviousLeadership,

            scientificPathway: data.scientificPathway,
            scientificContributionAreas:
              data.scientificContributionAreas.length > 0
                ? data.scientificContributionAreas
                : undefined,
            scientificContributionSummary: data.scientificContributionSummary,

            proposedContribution: data.proposedContribution,

            confirmValidInstructor: true,
            confirmInformationAccurate: true,
            confirmWillingToContribute: true,
            consentForScreening: true,
            declaredAt: new Date(),

            // Strictly server-derived statuses (never client-supplied)
            applicationStatus: "SUBMITTED",
            verificationStatus: data.isTemporaryImPathway
              ? "IM_CREDENTIAL_VERIFICATION_PENDING"
              : "PENDING_VERIFICATION",
            acknowledgementEmailStatus: "PENDING",
            acknowledgementEmailAttempts: 0,
            acknowledgementEmailSent: false,
            ipHash: options?.ipHash || null,
          },
          select: {
            id: true,
            referenceNumber: true,
            submittedAt: true,
            temporaryImInstructorId: true,
          },
        });

        // Create Position Preferences
        const positionRows: Array<{
          nominationId: string;
          boardType: "EXECUTIVE_BOARD" | "SCIENTIFIC_BOARD";
          positionCode: string;
          positionLabel: string;
          isFirstPreference: boolean;
          applicableZone: string | null;
          applicableStateOrUt: string | null;
          tenureType: string;
          reviewStatus: "PENDING_REVIEW";
        }> = [];

        if (data.appliedExecutiveBoard) {
          for (const posCode of data.executivePositions) {
            positionRows.push({
              nominationId: nomination.id,
              boardType: "EXECUTIVE_BOARD",
              positionCode: posCode,
              positionLabel: getExecutivePositionLabel(posCode),
              isFirstPreference: data.executiveFirstPreference === posCode,
              applicableZone:
                posCode === "JOINT_ZONAL_COORDINATOR" ? data.zone : null,
              applicableStateOrUt:
                posCode === "STATE_COORDINATOR" ? data.stateOrUt : null,
              tenureType: NOMINATION_CYCLE_CONFIG.executiveBoardTenureCode,
              reviewStatus: "PENDING_REVIEW",
            });
          }
        }

        if (data.appliedScientificBoard) {
          for (const posCode of data.scientificPositions) {
            positionRows.push({
              nominationId: nomination.id,
              boardType: "SCIENTIFIC_BOARD",
              positionCode: posCode,
              positionLabel: getScientificPositionLabel(posCode),
              isFirstPreference: data.scientificFirstPreference === posCode,
              applicableZone: null,
              applicableStateOrUt: null,
              tenureType: NOMINATION_CYCLE_CONFIG.scientificBoardMembershipCode,
              reviewStatus: "PENDING_REVIEW",
            });
          }
        }

        if (positionRows.length > 0) {
          await tx.iAPAlsBlsPositionPreference.createMany({
            data: positionRows,
          });
        }

        // Create Leadership History
        if (data.leadershipEntries.length > 0) {
          await tx.iAPAlsBlsLeadershipHistory.createMany({
            data: data.leadershipEntries.map((entry, index) => ({
              nominationId: nomination.id,
              roleCode: entry.roleCode,
              roleLabel: entry.roleLabel,
              customRoleTitle: entry.customRoleTitle,
              tenureText: entry.tenureText,
              displayOrder: index,
            })),
          });
        }

        // Create Course Contribution (only when Executive Board is applied for)
        if (data.courseContribution) {
          await tx.iAPAlsBlsCourseContribution.create({
            data: {
              nominationId: nomination.id,
              yearsActiveAlsInstructor:
                data.courseContribution.yearsActiveAlsInstructor,
              alsInstructorCoursesLifetime:
                data.courseContribution.alsInstructorCoursesLifetime,
              alsInstructorCoursesLast2Years:
                data.courseContribution.alsInstructorCoursesLast2Years,
              alsDirectorCoursesLifetime:
                data.courseContribution.alsDirectorCoursesLifetime,
              alsDirectorCoursesLast2Years:
                data.courseContribution.alsDirectorCoursesLast2Years,
              alsCoordinatorCoursesLifetime:
                data.courseContribution.alsCoordinatorCoursesLifetime,
              alsCoordinatorCoursesLast2Years:
                data.courseContribution.alsCoordinatorCoursesLast2Years,
              cprBlsProviderCoursesLifetime:
                data.courseContribution.cprBlsProviderCoursesLifetime,
              cprBlsProviderCoursesLast2Years:
                data.courseContribution.cprBlsProviderCoursesLast2Years,
              cprBlsMassAwarenessCoursesLifetime:
                data.courseContribution.cprBlsMassAwarenessCoursesLifetime,
              cprBlsMassAwarenessCoursesLast2Years:
                data.courseContribution.cprBlsMassAwarenessCoursesLast2Years,
              cprBlsAwarenessProgrammesLast2Years: null,
              otherOrganizationalContributions:
                data.courseContribution.otherOrganizationalContributions,
            },
          });
        }

        if (options?.beforeTransactionCommitTestHook) {
          await options.beforeTransactionCommitTestHook(tx);
        }

        return nomination;
      });

      break;
    } catch (err: unknown) {
      if (err instanceof DuplicateNominationError) {
        throw err;
      }

      if (
        isPrismaUniqueViolation(err, "normalizedEmail") ||
        isPrismaUniqueViolation(err, "nominationCycle")
      ) {
        throw new DuplicateNominationError(
          "An expression of interest for this nomination cycle has already been recorded for this email address."
        );
      }

      if (
        (isPrismaUniqueViolation(err, "referenceNumber") ||
          isPrismaUniqueViolation(err, "temporaryImInstructorId")) &&
        attempt < 4
      ) {
        continue;
      }

      throw err;
    }
  }

  if (!createdRecord) {
    throw new Error("FAILED_TO_CREATE_NOMINATION_RECORD");
  }

  // Single non-blocking acknowledgement email attempt AFTER database transaction succeeds.
  // Never deletes or rolls back the persisted nomination on email failure.
  let emailSent = false;
  try {
    // Guard against uncontrolled repeated sending via DB check
    const currentStatus = await db.iAPAlsBlsNomination.findUnique({
      where: { id: createdRecord.id },
      select: {
        acknowledgementEmailSent: true,
        acknowledgementEmailStatus: true,
      },
    });

    if (
      currentStatus &&
      !currentStatus.acknowledgementEmailSent &&
      currentStatus.acknowledgementEmailStatus !== "SENT"
    ) {
      const emailResult = await sendNominationAcknowledgementEmail({
        toEmail: data.email,
        applicantName: data.fullName,
        referenceNumber: createdRecord.referenceNumber,
        boardsAppliedText: boardsApplied.join(", "),
        positionsAppliedText: positionsApplied.join("; "),
      });

      emailSent = emailResult.success;

      if (emailResult.success) {
        await db.iAPAlsBlsNomination.update({
          where: { id: createdRecord.id },
          data: {
            acknowledgementEmailStatus: "SENT",
            acknowledgementEmailAttempts: { increment: 1 },
            acknowledgementEmailSent: true,
            acknowledgementEmailSentAt: new Date(),
            acknowledgementEmailError: null,
          },
        });
      } else if (emailResult.provider === "unconfigured") {
        await db.iAPAlsBlsNomination.update({
          where: { id: createdRecord.id },
          data: {
            acknowledgementEmailStatus: "DISABLED",
            acknowledgementEmailSent: false,
            acknowledgementEmailError:
              emailResult.errorCode || "EMAIL_DISPATCH_DISABLED",
          },
        });
      } else {
        await db.iAPAlsBlsNomination.update({
          where: { id: createdRecord.id },
          data: {
            acknowledgementEmailStatus: "FAILED",
            acknowledgementEmailAttempts: { increment: 1 },
            acknowledgementEmailSent: false,
            acknowledgementEmailError:
              emailResult.errorCode || "EMAIL_DISPATCH_FAILED",
          },
        });
      }
    }
  } catch {
    // Preserve nomination cleanly even if email status update fails (stays PENDING for retry)
  }

  return {
    nominationId: createdRecord.id,
    referenceNumber: createdRecord.referenceNumber,
    nominationCycle,
    submittedAt: createdRecord.submittedAt.toISOString(),
    boardsApplied,
    positionsApplied,
    executiveFirstPreferenceLabel: data.executiveFirstPreference
      ? getExecutivePositionLabel(data.executiveFirstPreference)
      : null,
    scientificFirstPreferenceLabel: data.scientificFirstPreference
      ? getScientificPositionLabel(data.scientificFirstPreference)
      : null,
    acknowledgementEmailSent: emailSent,
    isTemporaryImPathway: data.isTemporaryImPathway,
    temporaryImInstructorId: createdRecord.temporaryImInstructorId,
  };
}
