import { NextRequest, NextResponse } from "next/server";
import { verifyCsrf } from "@/lib/mbbs-foundation/authConfig";
import { NO_STORE_RESPONSE_HEADERS } from "@/lib/iap-als-bls/portalConfig";
import {
  getTrustedClientIp,
  RateLimitConfigError,
  RateLimitExceededError,
} from "@/lib/iap-als-bls/nominationService";
import {
  enforceInstructorLookupRateLimit,
  lookupEligibleAlsInstructorByEmail,
  LOOKUP_NOT_FOUND_MESSAGE,
} from "@/lib/iap-als-bls/instructorLookup";

export const dynamic = "force-dynamic";

const MAX_LOOKUP_BODY_BYTES = 2048;
const STRICT_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * POST /api/iap-als-bls/instructor-lookup
 *
 * Exact normalized-email lookup returning ONLY an approved, locked ALS Instructor ID
 * and qualification year for eligible registry records.
 * Never returns names, emails, phones, status histories, IM tracking IDs, or profile data.
 */
export async function POST(request: NextRequest) {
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

  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const len = parseInt(contentLengthHeader, 10);
    if (!isNaN(len) && len > MAX_LOOKUP_BODY_BYTES) {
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
        error: "INVALID_REQUEST",
        message: "Unable to process lookup request.",
      },
      { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  if (Buffer.byteLength(rawBody, "utf8") > MAX_LOOKUP_BODY_BYTES) {
    return NextResponse.json(
      {
        success: false,
        error: "PAYLOAD_TOO_LARGE",
        message: "Request payload exceeds the maximum allowed size.",
      },
      { status: 413, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "INVALID_JSON",
        message: "Invalid request format.",
      },
      { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  if (!parsedBody || typeof parsedBody !== "object" || Array.isArray(parsedBody)) {
    return NextResponse.json(
      {
        success: false,
        error: "INVALID_REQUEST",
        message: "Please provide a valid registered email address.",
      },
      { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  const rawEmail = (parsedBody as Record<string, unknown>).email;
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
            "Too many lookup requests. Please wait a few minutes or enter your ALS Instructor ID manually.",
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
          message:
            "Lookup is temporarily unavailable. Please enter your ALS Instructor ID manually.",
        },
        { status: 503, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: false,
        error: "LOOKUP_UNAVAILABLE",
        message:
          "Unable to complete lookup right now. Please enter your ALS Instructor ID manually.",
      },
      { status: 500, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  try {
    const result = await lookupEligibleAlsInstructorByEmail(normalizedEmail);
    if (!result.found || !result.instructorId || !result.qualificationYear) {
      return NextResponse.json(
        {
          success: true,
          found: false,
          message: LOOKUP_NOT_FOUND_MESSAGE,
        },
        { status: 200, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        found: true,
        instructorId: result.instructorId,
        qualificationYear: result.qualificationYear,
      },
      { status: 200, headers: NO_STORE_RESPONSE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "LOOKUP_UNAVAILABLE",
        message:
          "Unable to complete lookup right now. Please enter your ALS Instructor ID manually.",
      },
      { status: 500, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }
}

