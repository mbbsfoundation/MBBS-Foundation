import { NextRequest, NextResponse } from "next/server";
import { verifyCsrf } from "@/lib/mbbs-foundation/authConfig";
import { NO_STORE_RESPONSE_HEADERS } from "@/lib/iap-als-bls/portalConfig";
import {
  getTrustedClientIp,
  RateLimitConfigError,
  RateLimitExceededError,
} from "@/lib/iap-als-bls/nominationService";
import { enforceInstructorLookupRateLimit } from "@/lib/iap-als-bls/instructorLookup";
import { lookupGeneralFinalizedInstructorByEmail } from "@/lib/iap-als-bls/instructorAuth";

export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 2048;
const STRICT_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const GENERAL_NOT_FOUND_MESSAGE =
  "No finalized ALS, BLS, or IM Instructor ID was found for this email address. Please verify your registered email or contact your zonal coordinator.";

/**
 * POST /api/iap-als-bls/general-instructor-lookup
 *
 * Standalone exact-email lookup returning ONLY minimal credential details for
 * finalized (idLocked=true) ALS, BLS, and IM instructors.
 * Never returns IP records, pending/withheld records, names, emails, or mobile numbers.
 */
export async function POST(request: NextRequest) {
  if (!verifyCsrf(request)) {
    return NextResponse.json(
      { success: false, error: "CSRF_FORBIDDEN", message: "Invalid origin." },
      { status: 403, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return NextResponse.json(
      { success: false, error: "INVALID_REQUEST", message: "Invalid request." },
      { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  if (Buffer.byteLength(rawBody, "utf8") > MAX_BODY_BYTES) {
    return NextResponse.json(
      { success: false, error: "PAYLOAD_TOO_LARGE", message: "Request too large." },
      { status: 413, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { success: false, error: "INVALID_JSON", message: "Invalid request format." },
      { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  const rawEmail =
    parsedBody && typeof parsedBody === "object" && !Array.isArray(parsedBody)
      ? (parsedBody as Record<string, unknown>).email
      : null;

  if (typeof rawEmail !== "string") {
    return NextResponse.json(
      {
        success: false,
        error: "INVALID_EMAIL",
        message: "Please enter a valid registered email address.",
      },
      { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  const normalizedEmail = rawEmail.trim().toLowerCase();
  if (
    !normalizedEmail ||
    normalizedEmail.length > 254 ||
    normalizedEmail.includes("*") ||
    normalizedEmail.includes("%") ||
    !STRICT_EMAIL_REGEX.test(normalizedEmail)
  ) {
    return NextResponse.json(
      {
        success: false,
        error: "INVALID_EMAIL",
        message: "Please enter a valid registered email address.",
      },
      { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  try {
    const clientIp = getTrustedClientIp(request);
    await enforceInstructorLookupRateLimit({ clientIp, normalizedEmail });
  } catch (rateErr: unknown) {
    if (rateErr instanceof RateLimitExceededError) {
      return NextResponse.json(
        {
          success: false,
          error: "RATE_LIMITED",
          message:
            "Too many lookup requests. Please wait a few minutes before trying again.",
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
      return NextResponse.json(
        {
          success: false,
          error: "LOOKUP_UNAVAILABLE",
          message: "Instructor lookup is temporarily unavailable.",
        },
        { status: 503, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: false,
        error: "LOOKUP_UNAVAILABLE",
        message: "Unable to process lookup request.",
      },
      { status: 500, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  try {
    const result = await lookupGeneralFinalizedInstructorByEmail(normalizedEmail);
    if (!result.found || !result.instructorId) {
      return NextResponse.json(
        {
          success: true,
          found: false,
          message: GENERAL_NOT_FOUND_MESSAGE,
        },
        { status: 200, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        found: true,
        instructorId: result.instructorId,
        category: result.category,
        credentialTitle: result.credentialTitle,
        qualificationYear: result.qualificationYear,
      },
      { status: 200, headers: NO_STORE_RESPONSE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "LOOKUP_UNAVAILABLE",
        message: "Unable to complete lookup right now.",
      },
      { status: 500, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }
}

