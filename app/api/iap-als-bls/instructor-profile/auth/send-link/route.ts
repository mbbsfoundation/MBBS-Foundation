import { NextRequest, NextResponse } from "next/server";
import {
  getCanonicalAppBaseUrl,
  getClientIp,
  verifyCsrf,
} from "@/lib/mbbs-foundation/authConfig";
import { NO_STORE_RESPONSE_HEADERS } from "@/lib/iap-als-bls/portalConfig";
import {
  createInstructorLoginToken,
  sendInstructorVerificationMagicLink,
} from "@/lib/iap-als-bls/instructorAuth";

export const dynamic = "force-dynamic";

const STRICT_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(request: NextRequest) {
  if (!verifyCsrf(request)) {
    return NextResponse.json(
      { success: false, error: "CSRF_FORBIDDEN", message: "Invalid origin." },
      { status: 403, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      email?: unknown;
      returnTo?: unknown;
    };
    const rawEmail = typeof body.email === "string" ? body.email.trim() : "";
    const normalizedEmail = rawEmail.toLowerCase();
    const safeReturnTo = body.returnTo === "nomination" ? "nomination" : null;

    if (
      !normalizedEmail ||
      normalizedEmail.length > 254 ||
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

    const clientIp = getClientIp(request);
    const result = await createInstructorLoginToken({
      email: rawEmail,
      ipAddress: clientIp,
    });

    if (result.status === "RATE_LIMITED") {
      return NextResponse.json(
        {
          success: false,
          error: "RATE_LIMITED",
          message:
            "Too many sign-in link requests. Please wait a few minutes before trying again.",
        },
        {
          status: 429,
          headers: {
            ...NO_STORE_RESPONSE_HEADERS,
            "Retry-After": String(result.retryAfterSeconds || 180),
          },
        }
      );
    }

    if (result.status === "CREATED" && result.rawToken) {
      const baseUrl = getCanonicalAppBaseUrl();
      const loginUrl = `${baseUrl}/iap-als-bls/instructor-profile?token=${encodeURIComponent(
        result.rawToken
      )}${safeReturnTo ? `&returnTo=${safeReturnTo}` : ""}`;

      await sendInstructorVerificationMagicLink({
        toEmail: rawEmail,
        instructorName: result.displayName || "Instructor",
        loginUrl,
      });
    }

    // Neutral response prevents email enumeration
    return NextResponse.json(
      {
        success: true,
        message:
          "If this email address matches a registered IAP ALS–BLS Instructor record, a secure one-time sign-in link (valid for 15 minutes) has been prepared.",
      },
      { status: 200, headers: NO_STORE_RESPONSE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "VERIFICATION_FAILED",
        message: "Unable to process sign-in link request.",
      },
      { status: 500, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }
}

