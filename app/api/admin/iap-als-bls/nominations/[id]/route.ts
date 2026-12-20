import { NextRequest, NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/adminAuth";
import { verifyCsrf } from "@/lib/mbbs-foundation/authConfig";
import { NO_STORE_RESPONSE_HEADERS } from "@/lib/iap-als-bls/portalConfig";
import {
  getNominationDetailById,
  getAdminPrincipalLabel,
  updateNominationVerification,
  updatePositionReviewStatus,
  VALID_VERIFICATION_STATUSES,
  VALID_POSITION_REVIEW_STATUSES,
} from "@/lib/iap-als-bls/nominationAdmin";
import type {
  IAPInstructorVerificationStatus,
  IAPPositionReviewStatus,
} from "@/lib/generated/prisma/client";

export const dynamic = "force-dynamic";

const MAX_ADMIN_NOTE_LENGTH = 2000;

/**
 * GET /api/admin/iap-als-bls/nominations/[id]
 * Returns complete applicant profile and review audit history.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifyAdminRequest(request)) {
    return NextResponse.json(
      { success: false, error: "Unauthorized access. Admin authentication required." },
      { status: 401, headers: NO_STORE_RESPONSE_HEADERS }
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

    const detail = await getNominationDetailById(id);
    if (!detail) {
      return NextResponse.json(
        { success: false, error: "Nomination record not found." },
        { status: 404, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: true, ...detail },
      { headers: NO_STORE_RESPONSE_HEADERS }
    );
  } catch (err: unknown) {
    const errObj =
      err && typeof err === "object"
        ? (err as { code?: string; name?: string })
        : {};
    console.error(
      "IAP nomination detail GET error:",
      errObj.code || errObj.name || "INTERNAL_ERROR"
    );
    return NextResponse.json(
      { success: false, error: "Failed to load applicant profile." },
      { status: 500, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }
}

/**
 * PATCH /api/admin/iap-als-bls/nominations/[id]
 * Independent verification status update OR single position-specific review update.
 * Enforces Admin Auth + CSRF + audit logging. Never sends automatic selection emails.
 */
export async function PATCH(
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

    let body: Record<string, unknown>;
    try {
      const parsed: unknown = await request.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return NextResponse.json(
          { success: false, error: "Invalid JSON payload." },
          { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
        );
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { success: false, error: "Malformed JSON body." },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    const action = typeof body.action === "string" ? body.action.trim() : "";
    const note = typeof body.note === "string" ? body.note : undefined;

    if (note && note.length > MAX_ADMIN_NOTE_LENGTH) {
      return NextResponse.json(
        {
          success: false,
          error: `Administrative note must not exceed ${MAX_ADMIN_NOTE_LENGTH} characters.`,
        },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    const adminPrincipal = getAdminPrincipalLabel(request);

    if (action === "UPDATE_VERIFICATION") {
      const newStatus =
        typeof body.verificationStatus === "string"
          ? body.verificationStatus.trim()
          : "";

      if (
        !VALID_VERIFICATION_STATUSES.includes(
          newStatus as IAPInstructorVerificationStatus
        )
      ) {
        return NextResponse.json(
          { success: false, error: "Invalid credential verification status." },
          { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
        );
      }

      const updated = await updateNominationVerification({
        nominationId: id,
        newStatus: newStatus as IAPInstructorVerificationStatus,
        note,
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
        { success: true, ...detail },
        { headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    if (action === "UPDATE_POSITION_REVIEW") {
      const positionPreferenceId =
        typeof body.positionPreferenceId === "string"
          ? body.positionPreferenceId.trim()
          : "";
      const newStatus =
        typeof body.reviewStatus === "string" ? body.reviewStatus.trim() : "";

      if (!positionPreferenceId || positionPreferenceId.length > 64) {
        return NextResponse.json(
          { success: false, error: "Valid positionPreferenceId is required." },
          { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
        );
      }

      if (
        !VALID_POSITION_REVIEW_STATUSES.includes(
          newStatus as IAPPositionReviewStatus
        )
      ) {
        return NextResponse.json(
          { success: false, error: "Invalid position review status." },
          { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
        );
      }

      const updatedPos = await updatePositionReviewStatus({
        nominationId: id,
        positionPreferenceId,
        newStatus: newStatus as IAPPositionReviewStatus,
        note,
        adminPrincipal,
      });

      if (!updatedPos) {
        return NextResponse.json(
          { success: false, error: "Applied position record not found." },
          { status: 404, headers: NO_STORE_RESPONSE_HEADERS }
        );
      }

      const detail = await getNominationDetailById(id);
      return NextResponse.json(
        { success: true, ...detail },
        { headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: false, error: "Unsupported administrative action." },
      { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
    );
  } catch (err: unknown) {
    const errObj =
      err && typeof err === "object"
        ? (err as { code?: string; name?: string })
        : {};
    console.error(
      "IAP nomination PATCH error:",
      errObj.code || errObj.name || "INTERNAL_ERROR"
    );
    return NextResponse.json(
      { success: false, error: "Failed to update nomination status." },
      { status: 500, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }
}

