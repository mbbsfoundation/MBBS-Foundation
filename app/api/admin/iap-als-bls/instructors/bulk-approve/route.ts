import { NextRequest, NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/adminAuth";
import { verifyCsrf } from "@/lib/mbbs-foundation/authConfig";
import { NO_STORE_RESPONSE_HEADERS } from "@/lib/iap-als-bls/portalConfig";
import { prisma } from "@/lib/prisma";
import {
  FAST_TRACK_ZONE_REVIEW_REASON,
  finalizeRegistryRecordInTx,
  previewFastTrackZoneRecords,
  deriveExpectedZoneFromState,
} from "@/lib/iap-als-bls/instructorRegistryService";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/iap-als-bls/instructors/bulk-approve
 * Returns preview of records whose ONLY discrepancy is reported zone vs state-to-zone mapping.
 */
export async function GET(request: NextRequest) {
  if (!verifyAdminRequest(request)) {
    return NextResponse.json(
      { success: false, error: "Unauthorized access." },
      { status: 401, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  try {
    const records = await previewFastTrackZoneRecords();
    return NextResponse.json(
      { success: true, records },
      { headers: NO_STORE_RESPONSE_HEADERS }
    );
  } catch (err) {
    console.error("Fast-track preview failed:", err);
    return NextResponse.json(
      { success: false, error: "Unable to load fast-track preview." },
      { status: 500, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }
}

/**
 * POST /api/admin/iap-als-bls/instructors/bulk-approve
 * Executes selective bulk approval or fast-track zone-only approval inside an atomic DB transaction.
 */
export async function POST(request: NextRequest) {
  if (!verifyAdminRequest(request)) {
    return NextResponse.json(
      { success: false, error: "Unauthorized access." },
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
    const body = (await request.json().catch(() => ({}))) as {
      mode?: "FAST_TRACK_ZONE_APPROVE" | "SELECTIVE_BULK_APPROVE";
      recordIds?: string[];
      note?: string;
    };

    const mode = body.mode;
    const recordIds = Array.isArray(body.recordIds)
      ? Array.from(
          new Set(body.recordIds.filter((x) => typeof x === "string" && x.trim()))
        )
      : [];

    if (
      (mode !== "FAST_TRACK_ZONE_APPROVE" && mode !== "SELECTIVE_BULK_APPROVE") ||
      recordIds.length === 0
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Valid approval mode and at least one selected record ID are required.",
        },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    if (recordIds.length > 250) {
      return NextResponse.json(
        { success: false, error: "Maximum 250 records per bulk operation." },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    const summary = await prisma.$transaction(
      async (tx) => {
        const finalizedExisting: Array<{ id: string; instructorId: string | null }> = [];
        const allocatedNew: Array<{ id: string; instructorId: string | null }> = [];
        const skipped: Array<{ id: string; reason: string }> = [];

        for (const id of recordIds) {
          const row = await tx.iAPAlsBlsInstructorRegistry.findUnique({
            where: { id },
          });
          if (!row) {
            skipped.push({ id, reason: "NOT_FOUND" });
            continue;
          }
          if (row.idLocked) {
            skipped.push({ id, reason: "ALREADY_LOCKED" });
            continue;
          }
          if (row.category === "IP") {
            skipped.push({ id, reason: "DEFERRED_IP_SKIPPED" });
            continue;
          }
          if (
            mode === "FAST_TRACK_ZONE_APPROVE" &&
            row.reviewReason !== FAST_TRACK_ZONE_REVIEW_REASON
          ) {
            skipped.push({ id, reason: "NOT_FAST_TRACK_ZONE_ONLY" });
            continue;
          }

          const derivedZone = deriveExpectedZoneFromState(row.state);
          if (mode === "FAST_TRACK_ZONE_APPROVE" && !derivedZone) {
            skipped.push({ id, reason: "MISSING_STATE_MAPPING" });
            continue;
          }

          try {
            const res = await finalizeRegistryRecordInTx(tx, {
              id: row.id,
              adminPrincipal: "Master Admin",
              confirmedZone: derivedZone || undefined,
              actionType:
                mode === "FAST_TRACK_ZONE_APPROVE"
                  ? "FAST_TRACK_APPROVED"
                  : "BULK_APPROVED",
              note:
                body.note?.trim() ||
                (mode === "FAST_TRACK_ZONE_APPROVE"
                  ? "Fast-track approved via state-to-zone mapping"
                  : "Approved via selective bulk action"),
            });
            if (res.outcome === "FINALIZED_EXISTING") {
              finalizedExisting.push({ id: res.id, instructorId: res.instructorId });
            } else if (res.outcome === "ALLOCATED_NEW") {
              allocatedNew.push({ id: res.id, instructorId: res.instructorId });
            }
          } catch (innerErr: unknown) {
            skipped.push({
              id,
              reason: innerErr instanceof Error ? innerErr.message : "FAILED",
            });
          }
        }

        return { finalizedExisting, allocatedNew, skipped };
      },
      { maxWait: 15000, timeout: 60000 }
    );

    return NextResponse.json(
      { success: true, ...summary },
      { headers: NO_STORE_RESPONSE_HEADERS }
    );
  } catch (err) {
    console.error("Bulk approval error:", err);
    return NextResponse.json(
      { success: false, error: "Bulk approval transaction failed." },
      { status: 500, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }
}

