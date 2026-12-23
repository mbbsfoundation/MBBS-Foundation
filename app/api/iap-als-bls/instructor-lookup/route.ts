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
  LOOKUP_NOT_FOUND_MESSAGE,
  lookupEligibleAlsInstructors,
  LookupValidationError,
  parseInstructorLookupQuery,
} from "@/lib/iap-als-bls/instructorLookup";

export const dynamic = "force-dynamic";

const MAX_LOOKUP_BODY_BYTES = 2048;

/**
 * POST /api/iap-als-bls/instructor-lookup
 *
 * Eligible confirmed ALS Instructor lookup by Name, complete 10-digit Mobile Number, or Email.
 * Maintains strict eligibility rules and never returns emails, mobile numbers, addresses,
 * IM tracking codes, BLS, IP, or unapproved ALS records.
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
        error: "INVALID_QUERY",
        message: "Please enter a Name, 10-digit Mobile Number, or Email address.",
      },
      { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  const bodyObj = parsedBody as Record<string, unknown>;
  const rawQuery = bodyObj.query !== undefined ? bodyObj.query : bodyObj.email;

  let parsedQuery;
  try {
    parsedQuery = parseInstructorLookupQuery(rawQuery);
  } catch (valErr: unknown) {
    if (valErr instanceof LookupValidationError) {
      return NextResponse.json(
        {
          success: false,
          error: "INVALID_QUERY",
          message: valErr.message,
        },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: "INVALID_QUERY",
        message: "Please provide a valid search query.",
      },
      { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  try {
    const clientIp = getTrustedClientIp(request);
    await enforceInstructorLookupRateLimit({
      clientIp,
      rateLimitKey: parsedQuery.rateLimitKey,
    });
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
    const result = await lookupEligibleAlsInstructors(parsedQuery);
    if (!result.found || result.matches.length === 0) {
      return NextResponse.json(
        {
          success: true,
          found: false,
          matches: [],
          totalMatches: 0,
          hasMore: false,
          message: LOOKUP_NOT_FOUND_MESSAGE,
        },
        { status: 200, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        found: true,
        matches: result.matches,
        totalMatches: result.totalMatches,
        hasMore: result.hasMore,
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
