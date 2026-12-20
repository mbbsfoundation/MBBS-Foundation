import { NextRequest, NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/adminAuth";
import { verifyCsrf } from "@/lib/mbbs-foundation/authConfig";
import { NO_STORE_RESPONSE_HEADERS } from "@/lib/iap-als-bls/portalConfig";
import {
  getAdminPrincipalLabel,
  getNominationDetailById,
  retryNominationAcknowledgementEmail,
  EmailRetryBlockedError,
} from "@/lib/iap-als-bls/nominationAdmin";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/iap-als-bls/nominations/[id]/retry-email
 * Authorized administrative retry for pending or failed acknowledgement emails.
 * Prevents duplicate sends once SENT and enforces retry caps.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifyAdminRequest(request)) {
    return NextResponse.json(
      { success: false, error: "Unauthorized access. Admin authentication required." },
      { status: 401, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  if (!verifyCsrf(request)) {
    return NextResponse.json(
      { success: false, error: "CSRF validation failed." },
      { status: 403, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  try {
    const { id } = await context.params;
    if (!id || id.length > 64) {
      return NextResponse.json(
        { success: false, error: "Invalid nomination ID." },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    const adminPrincipal = getAdminPrincipalLabel(request);
    const updated = await retryNominationAcknowledgementEmail({
      nominationId: id,
      adminPrincipal,
    });

    if (!updated) {
      return NextResponse.json(
        { success: false, error: "Nomination record not found." },
        { status: 404, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    const detail = await getNominationDetailById(id);
    return NextResponse.json(
      {
        success: true,
        emailResult: updated,
        ...detail,
      },
      { headers: NO_STORE_RESPONSE_HEADERS }
    );
  } catch (err: unknown) {
    if (err instanceof EmailRetryBlockedError) {
      return NextResponse.json(
        { success: false, error: err.message },
        { status: err.statusCode, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }
    const errObj =
      err && typeof err === "object"
        ? (err as { code?: string; name?: string })
        : {};
    console.error(
      "IAP nomination email retry error:",
      errObj.code || errObj.name || "INTERNAL_ERROR"
    );
    return NextResponse.json(
      { success: false, error: "Failed to retry acknowledgement email." },
      { status: 500, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }
}

