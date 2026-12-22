import { NextRequest, NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/adminAuth";
import { NO_STORE_RESPONSE_HEADERS } from "@/lib/iap-als-bls/portalConfig";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!verifyAdminRequest(request)) {
    return NextResponse.json(
      { success: false, error: "Unauthorized access." },
      { status: 401, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  try {
    const statusFilter = request.nextUrl.searchParams.get("status") || "PENDING_REVIEW";
    const requests = await prisma.iAPAlsBlsInstructorChangeRequest.findMany({
      where:
        statusFilter === "ALL"
          ? undefined
          : { status: statusFilter },
      include: {
        registry: {
          select: {
            id: true,
            registryKey: true,
            instructorId: true,
            category: true,
            idStatus: true,
            idLocked: true,
            certificateName: true,
            formName: true,
            legacyName: true,
            state: true,
            currentZone: true,
            idYear: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 150,
    });

    return NextResponse.json(
      { success: true, requests },
      { headers: NO_STORE_RESPONSE_HEADERS }
    );
  } catch (err) {
    console.error("Failed to fetch instructor correction requests:", err);
    return NextResponse.json(
      { success: false, error: "Unable to load correction requests." },
      { status: 500, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }
}

