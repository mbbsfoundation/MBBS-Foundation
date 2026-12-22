import { NextRequest, NextResponse } from "next/server";
import { verifyCsrf } from "@/lib/mbbs-foundation/authConfig";
import { NO_STORE_RESPONSE_HEADERS } from "@/lib/iap-als-bls/portalConfig";
import { clearInstructorSessionCookie } from "@/lib/iap-als-bls/instructorAuth";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!verifyCsrf(request)) {
    return NextResponse.json(
      { success: false, error: "CSRF_FORBIDDEN", message: "Invalid origin." },
      { status: 403, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  const response = NextResponse.json(
    { success: true, message: "Signed out." },
    { status: 200, headers: NO_STORE_RESPONSE_HEADERS }
  );
  clearInstructorSessionCookie(response);
  return response;
}

