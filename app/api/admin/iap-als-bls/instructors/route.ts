import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/adminAuth";
import { verifyCsrf } from "@/lib/mbbs-foundation/authConfig";
import { NO_STORE_RESPONSE_HEADERS } from "@/lib/iap-als-bls/portalConfig";
import { prisma } from "@/lib/prisma";
import {
  CREDENTIAL_TITLE_BY_CATEGORY,
  DORMANT_PENDING_ACTIVITY_NOTE,
  deriveExpectedZoneFromState,
  finalizeRegistryRecordInTx,
  getAdminInstructorRegistryDashboard,
  toRegistryZone,
  type RegistryCategory,
  type RegistryZone,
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
    const data = await getAdminInstructorRegistryDashboard({
      search: sp.get("search") || undefined,
      category: sp.get("category") || "ALL",
      zone: sp.get("zone") || "ALL",
      statusGroup: sp.get("statusGroup") || "ALL",
      pendingReason: sp.get("pendingReason") || "ALL",
      activityStatus: sp.get("activityStatus") || "ALL",
      page: Number(sp.get("page") || 1),
      pageSize: Number(sp.get("pageSize") || 50),
    });

    return NextResponse.json(
      { success: true, ...data },
      { headers: NO_STORE_RESPONSE_HEADERS }
    );
  } catch (err) {
    console.error("Failed to fetch admin instructor registry:", err);
    return NextResponse.json(
      { success: false, error: "Unable to load instructor registry." },
      { status: 500, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }
}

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
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;

    const certificateName =
      typeof body.certificateName === "string" ? body.certificateName.trim() : "";
    const categoryRaw =
      typeof body.category === "string" ? body.category.trim().toUpperCase() : "";
    const state = typeof body.state === "string" ? body.state.trim() : "";
    const district = typeof body.district === "string" ? body.district.trim() : "";
    const institution =
      typeof body.institution === "string" ? body.institution.trim() : "";
    const currentDesignation =
      typeof body.currentDesignation === "string"
        ? body.currentDesignation.trim()
        : "";
    const rawEmail = typeof body.email === "string" ? body.email.trim() : "";
    const normalizedEmail = rawEmail ? rawEmail.toLowerCase() : null;
    const mobile = typeof body.mobile === "string" ? body.mobile.trim() : "";
    const idYearNum = Number(body.idYear);
    const finalizeImmediately = body.finalizeImmediately === true;
    const approvalNote =
      typeof body.approvalNote === "string" ? body.approvalNote.trim() : "";

    if (!certificateName || certificateName.length < 2) {
      return NextResponse.json(
        { success: false, error: "Instructor certificate name is required." },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    if (!["ALS", "BLS", "IM", "IP", "Instructor"].includes(categoryRaw === "INSTRUCTOR" ? "Instructor" : categoryRaw)) {
      return NextResponse.json(
        { success: false, error: "Invalid instructor category." },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }
    const category = (categoryRaw === "INSTRUCTOR" ? "Instructor" : categoryRaw) as RegistryCategory;

    if (finalizeImmediately && (category === "IP" || category === "Instructor")) {
      return NextResponse.json(
        {
          success: false,
          error: "Unresolved or deferred category cannot be finalized before resolution.",
        },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    const derivedZone = state ? deriveExpectedZoneFromState(state) : null;
    if (!state || !derivedZone) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Valid State/UT from the official IAP ALS-BLS list is required to auto-derive Zone.",
        },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    const suppliedZone =
      typeof body.zone === "string" && body.zone.trim()
        ? toRegistryZone(body.zone)
        : null;
    if (typeof body.zone === "string" && body.zone.trim() && suppliedZone !== derivedZone) {
      return NextResponse.json(
        {
          success: false,
          error: `Zone is automatically derived from State/UT (${state} -> ${derivedZone}) and cannot conflict with official mapping.`,
        },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    const currentYear = new Date().getFullYear();
    const idYear =
      Number.isInteger(idYearNum) && idYearNum >= 1980 && idYearNum <= currentYear
        ? idYearNum
        : null;

    if (finalizeImmediately && !idYear) {
      return NextResponse.json(
        {
          success: false,
          error: "Valid qualification year is required to finalize an ID.",
        },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    const created = await prisma.$transaction(async (tx) => {
      if (normalizedEmail) {
        const dupEmail = await tx.iAPAlsBlsInstructorRegistry.findUnique({
          where: { normalizedEmail },
          select: { registryKey: true },
        });
        if (dupEmail) {
          throw new Error(`DUPLICATE_EMAIL:${dupEmail.registryKey}`);
        }
      }

      const registryKey = `REG-ADM-${Date.now()}-${crypto
        .randomBytes(3)
        .toString("hex")
        .toUpperCase()}`;

      const row = await tx.iAPAlsBlsInstructorRegistry.create({
        data: {
          registryKey,
          category,
          idStatus:
            category === "IM" || category === "IP"
              ? "Proposed tracking"
              : "Proposed credential",
          credentialTitle: CREDENTIAL_TITLE_BY_CATEGORY[category],
          certificateName,
          formName: certificateName,
          currentDesignation: currentDesignation || null,
          institution: institution || null,
          district: district || null,
          state: state || null,
          currentZone: derivedZone,
          idZone: derivedZone,
          idYear,
          normalizedEmail,
          rawEmail: rawEmail || null,
          mobile: mobile || null,
          idLocked: false,
          nominationLookupEligible: false,
          reviewRequired: !finalizeImmediately,
          reviewReason: finalizeImmediately ? null : "Added by admin for verification",
          activityStatus: category === "ALS" ? "DORMANT" : null,
          activityStatusNote: category === "ALS" ? DORMANT_PENDING_ACTIVITY_NOTE : null,
          sourceSnapshotLabel: "ADMIN_MANUAL_ENTRY",
        },
      });

      await tx.iAPAlsBlsRegistryAuditLog.create({
        data: {
          registryId: row.id,
          registryKey: row.registryKey,
          actionType: "RECORD_CREATED",
          newCategory: category,
          newStatus: row.idStatus,
          allocatedZone: derivedZone,
          allocatedYear: idYear,
          note: approvalNote || "Added manually via Admin Registry Console",
          adminPrincipal: "Master Admin",
        },
      });

      if (finalizeImmediately && idYear) {
        await finalizeRegistryRecordInTx(tx, {
          id: row.id,
          adminPrincipal: "Master Admin",
          confirmedCategory: category,
          confirmedZone: derivedZone as RegistryZone,
          confirmedYear: idYear,
          actionType: "ID_ALLOCATED",
          note: approvalNote || "Allocated on creation",
        });
      }

      return tx.iAPAlsBlsInstructorRegistry.findUnique({
        where: { id: row.id },
      });
    });

    return NextResponse.json(
      { success: true, record: created },
      { status: 201, headers: NO_STORE_RESPONSE_HEADERS }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.startsWith("DUPLICATE_EMAIL:")) {
      return NextResponse.json(
        {
          success: false,
          error: `This email already belongs to registry record ${msg.split(":")[1]}.`,
        },
        { status: 409, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }
    console.error("Failed to create registry record:", err);
    return NextResponse.json(
      { success: false, error: "Unable to create instructor record." },
      { status: 500, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }
}

