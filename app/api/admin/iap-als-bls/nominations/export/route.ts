import { NextRequest, NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/adminAuth";
import { NO_STORE_RESPONSE_HEADERS } from "@/lib/iap-als-bls/portalConfig";
import {
  getNominationAdminData,
  parseNominationAdminFilters,
  generateApplicantsMasterCsv,
  generatePositionCandidatesCsv,
} from "@/lib/iap-als-bls/nominationAdmin";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/iap-als-bls/nominations/export?type=applicants|positions
 *
 * Protected Excel-compatible UTF-8 CSV export endpoint with CWE-1236
 * spreadsheet formula-injection neutralization and active filter fidelity.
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
    const exportType =
      searchParams.get("type") === "positions" ? "positions" : "applicants";

    const filters = parseNominationAdminFilters(searchParams);
    const data = await getNominationAdminData(filters, { unpaginated: true });

    const csvContent =
      exportType === "positions"
        ? generatePositionCandidatesCsv(data.allPositionCandidates)
        : generateApplicantsMasterCsv(data.applicants);

    const dateStamp = new Date().toISOString().split("T")[0];
    const filename =
      exportType === "positions"
        ? `iap-als-bls-positions-candidates-${dateStamp}.csv`
        : `iap-als-bls-applicants-master-${dateStamp}.csv`;

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        ...NO_STORE_RESPONSE_HEADERS,
      },
    });
  } catch (err: unknown) {
    const errObj =
      err && typeof err === "object"
        ? (err as { code?: string; name?: string })
        : {};
    console.error(
      "IAP nomination CSV export error:",
      errObj.code || errObj.name || "INTERNAL_ERROR"
    );
    return NextResponse.json(
      { success: false, error: "Failed to generate CSV export." },
      { status: 500, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }
}

