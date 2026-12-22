import { NextRequest, NextResponse } from "next/server";
import { verifyCsrf } from "@/lib/mbbs-foundation/authConfig";
import { NO_STORE_RESPONSE_HEADERS } from "@/lib/iap-als-bls/portalConfig";
import {
  clearInstructorSessionCookie,
  consumeInstructorLoginToken,
  setInstructorSessionCookie,
} from "@/lib/iap-als-bls/instructorAuth";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!verifyCsrf(request)) {
    return NextResponse.json(
      { success: false, error: "CSRF_FORBIDDEN", message: "Invalid origin." },
      { status: 403, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as { token?: unknown };
    const token = typeof body.token === "string" ? body.token.trim() : "";
    if (!token) {
      return NextResponse.json(
        {
          success: false,
          error: "INVALID_TOKEN",
          message: "Verification token is required.",
        },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    const res = await consumeInstructorLoginToken(token);
    if (!res.success || !res.sessionJwt) {
      const response = NextResponse.json(
        {
          success: false,
          error: res.error || "INVALID_TOKEN",
          message:
            res.error === "TOKEN_EXPIRED"
              ? "This sign-in link has expired. Please request a new link."
              : res.error === "TOKEN_ALREADY_CONSUMED"
              ? "This sign-in link has already been used. Please request a new link."
              : "Invalid sign-in link. Please request a new link.",
        },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
      clearInstructorSessionCookie(response);
      return response;
    }

    const response = NextResponse.json(
      { success: true, message: "Signed in to Instructor Registry Profile." },
      { status: 200, headers: NO_STORE_RESPONSE_HEADERS }
    );
    setInstructorSessionCookie(response, res.sessionJwt);
    return response;
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "VERIFICATION_FAILED",
        message: "Unable to verify sign-in link.",
      },
      { status: 500, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }
}

