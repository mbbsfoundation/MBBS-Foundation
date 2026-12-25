import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { verifyAdminRequest } from "@/lib/adminAuth";
import { verifyCsrf } from "@/lib/mbbs-foundation/authConfig";
import {
  NO_STORE_RESPONSE_HEADERS,
  setNominationsPortalOpen,
} from "@/lib/iap-als-bls/portalConfig";
import {
  getAdminPrincipalLabel,
  getNominationAdminSummary,
  getNominationAdminData,
  parseNominationAdminFilters,
} from "@/lib/iap-als-bls/nominationAdmin";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/iap-als-bls/nominations
 *
 * Protected administrative endpoint returning summary metrics, position-wise breakdowns,
 * unique applicants, and Executive/Scientific Board comparison rows.
 */
export async function GET(request: NextRequest) {
  if (!verifyAdminRequest(request)) {
    return NextResponse.json(
      { success: false, error: "Unauthorized access. Admin authentication required." },
      { status: 401, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const summaryOnly = searchParams.get("summaryOnly") === "true";

    if (summaryOnly) {
      const summary = await getNominationAdminSummary();
      return NextResponse.json(
        { success: true, summary },
        { headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    const filters = parseNominationAdminFilters(searchParams);
    const data = await getNominationAdminData(filters);

    return NextResponse.json(
      {
        success: true,
        ...data,
      },
      { headers: NO_STORE_RESPONSE_HEADERS }
    );
  } catch (err: unknown) {
    const errObj =
      err && typeof err === "object"
        ? (err as { code?: string; name?: string })
        : {};
    console.error(
      "IAP nominations admin GET error:",
      errObj.code || errObj.name || "INTERNAL_ERROR"
    );
    return NextResponse.json(
      { success: false, error: "Failed to load nominations administration data." },
      { status: 500, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }
}

/**
 * PATCH /api/admin/iap-als-bls/nominations
 *
 * Protected administrator-only endpoint toggling "Accepting Nominations" ON/OFF
 * persistently in PostgreSQL without redeployment or environment changes.
 */
export async function PATCH(request: NextRequest) {
  if (!verifyAdminRequest(request)) {
    return NextResponse.json(
      { success: false, error: "Unauthorized access. Admin authentication required." },
      { status: 401, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  if (!verifyCsrf(request)) {
    return NextResponse.json(
      { success: false, error: "CSRF origin validation failed." },
      { status: 403, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  try {
    const body = (await request.json().catch(() => null)) as {
      acceptingNominations?: unknown;
    } | null;

    if (!body || typeof body.acceptingNominations !== "boolean") {
      return NextResponse.json(
        {
          success: false,
          error: "Boolean acceptingNominations flag is required.",
        },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    const updated = await setNominationsPortalOpen(
      body.acceptingNominations,
      getAdminPrincipalLabel(request)
    );

    try {
      revalidatePath("/");
      revalidatePath("/iap-als-bls/self-nomination");
    } catch {
      // Ignore outside request context if applicable
    }

    return NextResponse.json(
      {
        success: true,
        portalOpen: updated.acceptingNominations,
        updatedBy: updated.updatedBy,
        updatedAt: updated.updatedAt.toISOString(),
      },
      { headers: NO_STORE_RESPONSE_HEADERS }
    );
  } catch (err: unknown) {
    const errObj =
      err && typeof err === "object"
        ? (err as { code?: string; name?: string })
        : {};
    console.error(
      "IAP nominations portal toggle PATCH error:",
      errObj.code || errObj.name || "INTERNAL_ERROR"
    );
    return NextResponse.json(
      {
        success: false,
        error: "Unable to update Accepting Nominations status.",
      },
      { status: 500, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }
}

