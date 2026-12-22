import { NextRequest, NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/adminAuth";
import { NO_STORE_RESPONSE_HEADERS } from "@/lib/iap-als-bls/portalConfig";
import {
  generateRegistryBackupWorkbookBuffer,
  generateRegistryCsvString,
} from "@/lib/iap-als-bls/instructorRegistryService";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!verifyAdminRequest(request)) {
    return NextResponse.json(
      { success: false, error: "Unauthorized access." },
      { status: 401, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  try {
    const sp = request.nextUrl.searchParams;
    const format = (sp.get("format") || "xlsx").toLowerCase();
    const dateStamp = new Date().toISOString().split("T")[0];

    if (format === "csv") {
      const typeParam = sp.get("type");
      const type =
        typeParam === "pending" || typeParam === "audit" ? typeParam : "master";
      const csvText = await generateRegistryCsvString(type);
      const filename = `IAP_Instructor_Registry_${type}_${dateStamp}.csv`;

      return new NextResponse(csvText, {
        status: 200,
        headers: {
          ...NO_STORE_RESPONSE_HEADERS,
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
        },
      });
    }

    const buffer = await generateRegistryBackupWorkbookBuffer();
    const filename = `IAP_Instructor_Registry_Backup_${dateStamp}.xlsx`;

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        ...NO_STORE_RESPONSE_HEADERS,
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    console.error("Failed to generate instructor registry backup:", err);
    return NextResponse.json(
      { success: false, error: "Unable to generate database backup export." },
      { status: 500, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }
}

