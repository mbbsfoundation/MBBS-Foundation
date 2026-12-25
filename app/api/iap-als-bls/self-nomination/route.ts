import { NextRequest, NextResponse } from "next/server";
import { verifyCsrf } from "@/lib/mbbs-foundation/authConfig";
import {
  isNominationsPortalOpen,
  NO_STORE_RESPONSE_HEADERS,
} from "@/lib/iap-als-bls/portalConfig";
import { verifyInstructorSessionCookie } from "@/lib/iap-als-bls/instructorAuth";
import { validateNominationPayload } from "@/lib/iap-als-bls/nominationValidation";
import {
  submitSelfNomination,
  enforcePersistentRateLimit,
  getTrustedClientIp,
  hashNominationClientIp,
  DuplicateNominationError,
  InvalidTemporaryInstructorIdError,
  RateLimitExceededError,
  RateLimitConfigError,
  verifyAndResolveRegistryLinkageForNomination,
} from "@/lib/iap-als-bls/nominationService";

export const dynamic = "force-dynamic";

const MAX_REQUEST_BODY_BYTES = 32768; // 32 KB cap

const RESTRICTED_SERVER_MANAGED_KEYS = [
  "applicationStatus",
  "verificationStatus",
  "nominationCycle",
  "referenceNumber",
  "temporaryImInstructorId",
  "isTemporaryImPathway",
  "adminRemarks",
  "verifiedBy",
  "verifiedAt",
  "acknowledgementEmailSent",
  "acknowledgementEmailSentAt",
  "acknowledgementEmailError",
  "reviewStatus",
  "reviewerNotes",
  "reviewedBy",
  "reviewedAt",
  "ipHash",
];

/**
 * POST /api/iap-als-bls/self-nomination
 *
 * Public self-nomination submission endpoint with strict server-side portal
 * open/closed gating, same-origin protection, persistent PostgreSQL rate limiting,
 * payload validation, atomic transaction persistence, and decoupled email dispatch.
 */
export async function POST(request: NextRequest) {
  // 1. Server-side submission control (checks persistent DB toggle, falling back to IAP_NOMINATIONS_OPEN)
  if (!(await isNominationsPortalOpen())) {
    return NextResponse.json(
      {
        success: false,
        error: "PORTAL_CLOSED",
        message:
          "The IAP ALS–BLS Group nomination cycle is closed and no longer accepting submissions.",
      },
      { status: 403, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  // 2. Same-origin / CSRF check
  if (!verifyCsrf(request)) {
    return NextResponse.json(
      {
        success: false,
        error: "CSRF_FORBIDDEN",
        message: "Cross-origin or invalid request origin blocked.",
      },
      { status: 403, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  // 3. Reject excessively large payloads before parsing
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredLength = parseInt(contentLengthHeader, 10);
    if (!isNaN(declaredLength) && declaredLength > MAX_REQUEST_BODY_BYTES) {
      return NextResponse.json(
        {
          success: false,
          error: "PAYLOAD_TOO_LARGE",
          message: "Request payload exceeds the maximum allowed size.",
        },
        { status: 413, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "INVALID_REQUEST_BODY",
        message: "Unable to read request body.",
      },
      { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  if (Buffer.byteLength(rawBody, "utf8") > MAX_REQUEST_BODY_BYTES) {
    return NextResponse.json(
      {
        success: false,
        error: "PAYLOAD_TOO_LARGE",
        message: "Request payload exceeds the maximum allowed size.",
      },
      { status: 413, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(rawBody);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json(
        {
          success: false,
          error: "INVALID_PAYLOAD_FORMAT",
          message: "Expected a valid JSON object payload.",
        },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "MALFORMED_JSON",
        message: "Malformed JSON request body.",
      },
      { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  // 4. Anti-spam honeypot check
  if (
    (typeof body._hpWebsite === "string" && body._hpWebsite.trim().length > 0) ||
    (typeof body.website === "string" && body.website.trim().length > 0)
  ) {
    return NextResponse.json(
      {
        success: false,
        error: "INVALID_SUBMISSION",
        message: "Unable to process submission.",
      },
      { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  // 5. Reject client-supplied administrative/system fields
  for (const restrictedKey of RESTRICTED_SERVER_MANAGED_KEYS) {
    if (restrictedKey in body && body[restrictedKey] !== undefined) {
      return NextResponse.json(
        {
          success: false,
          error: "RESTRICTED_FIELDS_REJECTED",
          message: "Restricted server-managed fields cannot be supplied by clients.",
        },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }
  }

  // 6. Multi-instance PostgreSQL-backed rate limiting
  let ipHash: string;
  try {
    const clientIp = getTrustedClientIp(request);
    ipHash = hashNominationClientIp(clientIp);
    await enforcePersistentRateLimit(ipHash);
  } catch (rateErr: unknown) {
    if (rateErr instanceof RateLimitExceededError) {
      return NextResponse.json(
        {
          success: false,
          error: "RATE_LIMITED",
          message: rateErr.message,
        },
        {
          status: 429,
          headers: {
            ...NO_STORE_RESPONSE_HEADERS,
            "Retry-After": String(rateErr.retryAfterSeconds),
          },
        }
      );
    }
    if (rateErr instanceof RateLimitConfigError) {
      console.error("IAP nomination rate-limit secret misconfigured.");
      return NextResponse.json(
        {
          success: false,
          error: "SERVICE_UNAVAILABLE",
          message: "Portal security configuration incomplete.",
        },
        { status: 503, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }
    const errObj =
      rateErr && typeof rateErr === "object"
        ? (rateErr as { code?: string; name?: string })
        : {};
    // Fail closed if rate limiter database check cannot execute
    console.error(
      "IAP nomination rate-limit check failed:",
      errObj.code || errObj.name || "DB_ERROR"
    );
    return NextResponse.json(
      {
        success: false,
        error: "SERVICE_UNAVAILABLE",
        message: "Unable to process submission at this time. Please try again shortly.",
      },
      { status: 503, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  // 7. Strict server-side validation
  const validation = validateNominationPayload(body);
  if (!validation.isValid || !validation.sanitizedData) {
    return NextResponse.json(
      {
        success: false,
        error: "VALIDATION_FAILED",
        message: "Please review and correct the highlighted validation errors.",
        fieldErrors: validation.fieldErrors,
        errors: validation.errors,
      },
      { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  // 7b. Server-side verification of temporary ALS ID (TMP-ALS-XXXXXX), verified email auth binding, & registry linkage.
  // Temporary IM pathway (isTemporaryImPathway=true) does NOT require email-link authentication and receives
  // a server-generated TMP-IM-XXXXXX strictly scoped to this nomination record without altering the registry.
  let registryLinkage: Awaited<
    ReturnType<typeof verifyAndResolveRegistryLinkageForNomination>
  > = null;
  if (!validation.sanitizedData.isTemporaryImPathway) {
    try {
      const needsVerifiedSession = validation.sanitizedData.alsInstructorId
        .trim()
        .toUpperCase()
        .startsWith("TMP-ALS-");
      const verifiedInstructorSession = needsVerifiedSession
        ? await verifyInstructorSessionCookie()
        : null;

      registryLinkage = await verifyAndResolveRegistryLinkageForNomination({
        rawAlsInstructorId: validation.sanitizedData.alsInstructorId,
        nominationNormalizedEmail: validation.sanitizedData.normalizedEmail,
        verifiedInstructorSession: verifiedInstructorSession
          ? {
              registryKey: verifiedInstructorSession.registryKey,
              normalizedEmail: verifiedInstructorSession.normalizedEmail,
            }
          : null,
      });
    } catch (idErr: unknown) {
      if (idErr instanceof InvalidTemporaryInstructorIdError) {
        return NextResponse.json(
          {
            success: false,
            error: "VALIDATION_FAILED",
            message: idErr.message,
            fieldErrors: { alsInstructorId: idErr.message },
            errors: [idErr.message],
          },
          { status: idErr.httpStatus || 400, headers: NO_STORE_RESPONSE_HEADERS }
        );
      }
      throw idErr;
    }
  }

  // 8. Atomic database persistence + non-blocking acknowledgement email
  try {
    const result = await submitSelfNomination(validation.sanitizedData, {
      ipHash,
      registryLinkage,
    });

    return NextResponse.json(
      {
        success: true,
        receipt: {
          referenceNumber: result.referenceNumber,
          nominationCycle: result.nominationCycle,
          submittedAt: result.submittedAt,
          boardsApplied: result.boardsApplied,
          positionsApplied: result.positionsApplied,
          executiveFirstPreferenceLabel: result.executiveFirstPreferenceLabel,
          scientificFirstPreferenceLabel: result.scientificFirstPreferenceLabel,
          acknowledgementEmailSent: result.acknowledgementEmailSent,
          isTemporaryImPathway: result.isTemporaryImPathway,
          temporaryImInstructorId: result.temporaryImInstructorId,
          verificationStatusLabel: result.isTemporaryImPathway
            ? "IM — Credential Verification Pending"
            : null,
        },
      },
      { status: 201, headers: NO_STORE_RESPONSE_HEADERS }
    );
  } catch (err: unknown) {
    if (err instanceof DuplicateNominationError) {
      return NextResponse.json(
        {
          success: false,
          error: "DUPLICATE_APPLICATION",
          message:
            "An expression of interest for this nomination cycle has already been recorded for this email address. If you need assistance or wish to update an application, please contact the IAP ALS–BLS Group nomination secretariat.",
        },
        { status: 409, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    const errObj =
      err && typeof err === "object"
        ? (err as { code?: string; name?: string })
        : {};
    // Never log applicant personal details, narratives, or credentials
    console.error(
      "IAP nomination submission error:",
      errObj.code || errObj.name || "INTERNAL_ERROR"
    );

    return NextResponse.json(
      {
        success: false,
        error: "SUBMISSION_FAILED",
        message:
          "We could not complete your submission due to a temporary server issue. Your entered information has been preserved—please try again.",
      },
      { status: 500, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }
}
