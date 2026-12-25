import { NextRequest, NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/adminAuth";
import { verifyCsrf } from "@/lib/mbbs-foundation/authConfig";
import { NO_STORE_RESPONSE_HEADERS } from "@/lib/iap-als-bls/portalConfig";
import { prisma } from "@/lib/prisma";
import {
  CREDENTIAL_TITLE_BY_CATEGORY,
  auditRecordStateZoneConsistency,
  correctLockedRegistryIdInTx,
  deriveExpectedZoneFromState,
  extractHistoricalIds,
  extractZoneFromInstructorId,
  finalizeRegistryRecordInTx,
  promoteImToAls,
  recomputeRegistryActivityInTx,
  reviewInstructorChangeRequest,
  toRegistryZone,
  type RegistryCategory,
  type RegistryZone,
} from "@/lib/iap-als-bls/instructorRegistryService";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifyAdminRequest(request)) {
    return NextResponse.json(
      { success: false, error: "Unauthorized access." },
      { status: 401, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  try {
    const { id } = await context.params;
    const record = await prisma.iAPAlsBlsInstructorRegistry.findUnique({
      where: { id },
      include: {
        auditLogs: { orderBy: { createdAt: "desc" } },
        changeRequests: { orderBy: { createdAt: "desc" } },
        courseLogs: { orderBy: [{ courseDate: "desc" }, { createdAt: "desc" }] },
      },
    });
    if (!record) {
      return NextResponse.json(
        { success: false, error: "Instructor record not found." },
        { status: 404, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    const historicalIds = extractHistoricalIds(record.historicalAliases);
    const allRelatedIds = Array.from(
      new Set(
        [
          ...(record.instructorId ? [record.instructorId] : []),
          ...historicalIds,
        ].filter(Boolean)
      )
    );

    const linkedNominations = await prisma.iAPAlsBlsNomination.findMany({
      where: {
        OR: [
          { instructorRegistryId: record.id },
          ...(record.temporaryInstructorId
            ? [
                { temporaryAlsInstructorId: record.temporaryInstructorId },
                { alsInstructorId: record.temporaryInstructorId },
              ]
            : []),
          ...(allRelatedIds.length > 0
            ? [{ alsInstructorId: { in: allRelatedIds } }]
            : []),
        ],
      },
      select: {
        id: true,
        referenceNumber: true,
        nominationCycle: true,
        fullName: true,
        alsInstructorId: true,
        temporaryAlsInstructorId: true,
        applicationStatus: true,
        verificationStatus: true,
        submittedAt: true,
      },
      orderBy: { submittedAt: "desc" },
    });

    const stateZoneAudit = auditRecordStateZoneConsistency(record);

    return NextResponse.json(
      { success: true, record: { ...record, linkedNominations, stateZoneAudit } },
      { headers: NO_STORE_RESPONSE_HEADERS }
    );
  } catch (err) {
    console.error("Failed to fetch instructor detail:", err);
    return NextResponse.json(
      { success: false, error: "Unable to load instructor detail." },
      { status: 500, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const action = typeof body.action === "string" ? body.action : "";

    if (action === "EDIT_RECORD") {
      const updated = await prisma.$transaction(async (tx) => {
        const existing = await tx.iAPAlsBlsInstructorRegistry.findUnique({
          where: { id },
        });
        if (!existing) throw new Error("NOT_FOUND");

        const optStr = (v: unknown): string | null | undefined => {
          if (v === undefined) return undefined;
          if (typeof v !== "string") return undefined;
          const t = v.trim();
          return t === "" ? null : t;
        };

        const nextState = optStr(body.state);
        const existingState = nextState !== undefined ? nextState : existing.state;
        const derivedZone = existingState
          ? deriveExpectedZoneFromState(existingState)
          : null;
        if (existingState && !derivedZone) {
          throw new Error("UNRECOGNIZED_STATE_MAPPING");
        }

        const requestedCurrentZone =
          typeof body.currentZone === "string" && body.currentZone.trim()
            ? toRegistryZone(body.currentZone)
            : undefined;
        const requestedIdZone =
          typeof body.idZone === "string" && body.idZone.trim()
            ? toRegistryZone(body.idZone)
            : undefined;
        if (
          derivedZone &&
          ((requestedCurrentZone && requestedCurrentZone !== derivedZone) ||
            (requestedIdZone && requestedIdZone !== derivedZone))
        ) {
          throw new Error("STATE_ZONE_MISMATCH");
        }

        const idCodeZone = extractZoneFromInstructorId(existing.instructorId);
        const canSyncLockedIdZone =
          existing.idLocked && (!idCodeZone || idCodeZone === derivedZone);

        const nextEmailRaw = optStr(body.email);
        const nextNormalizedEmail =
          nextEmailRaw !== undefined
            ? nextEmailRaw
              ? nextEmailRaw.toLowerCase()
              : null
            : undefined;

        if (
          nextNormalizedEmail &&
          nextNormalizedEmail !== existing.normalizedEmail
        ) {
          const dup = await tx.iAPAlsBlsInstructorRegistry.findUnique({
            where: { normalizedEmail: nextNormalizedEmail },
            select: { registryKey: true },
          });
          if (dup) throw new Error(`DUPLICATE_EMAIL:${dup.registryKey}`);
        }

        // Preserve locked IDs, categories & years when idLocked === true!
        const nextYear =
          !existing.idLocked &&
          body.idYear !== undefined &&
          body.idYear !== ""
            ? Number(body.idYear)
            : undefined;

        const nextCategoryRaw =
          !existing.idLocked && typeof body.category === "string"
            ? body.category.trim()
            : "";
        const nextCategoryNormalized =
          nextCategoryRaw.toUpperCase() === "INSTRUCTOR"
            ? "Instructor"
            : nextCategoryRaw.toUpperCase();
        const nextCategory =
          !existing.idLocked &&
          ["ALS", "BLS", "IM", "IP", "Instructor"].includes(nextCategoryNormalized)
            ? (nextCategoryNormalized as RegistryCategory)
            : undefined;

        const patch = {
          certificateName: optStr(body.certificateName),
          currentDesignation: optStr(body.currentDesignation),
          institution: optStr(body.institution),
          district: optStr(body.district),
          state: nextState,
          category: nextCategory,
          credentialTitle: nextCategory
            ? CREDENTIAL_TITLE_BY_CATEGORY[nextCategory]
            : undefined,
          currentZone: derivedZone || requestedCurrentZone || undefined,
          mobile: optStr(body.mobile),
          rawEmail: nextEmailRaw,
          normalizedEmail: nextNormalizedEmail,
          idZone: !existing.idLocked
            ? derivedZone || requestedIdZone || undefined
            : canSyncLockedIdZone && derivedZone
            ? derivedZone
            : undefined,
          idYear:
            nextYear !== undefined && Number.isInteger(nextYear)
              ? nextYear
              : undefined,
          reviewReason: optStr(body.reviewReason),
          reviewCorrection: optStr(body.reviewCorrection),
          nominationLookupEligible:
            existing.category === "ALS" && existing.idLocked
              ? Boolean(
                  nextNormalizedEmail !== undefined
                    ? nextNormalizedEmail
                    : existing.normalizedEmail
                )
              : undefined,
        };

        await tx.iAPAlsBlsInstructorRegistry.update({
          where: { id },
          data: patch,
        });

        const row = nextCategory
          ? await recomputeRegistryActivityInTx(tx, id)
          : await tx.iAPAlsBlsInstructorRegistry.findUniqueOrThrow({ where: { id } });

        await tx.iAPAlsBlsRegistryAuditLog.create({
          data: {
            registryId: existing.id,
            registryKey: existing.registryKey,
            actionType: "RECORD_EDITED",
            note:
              (typeof body.note === "string" && body.note.trim()) ||
              "Admin edited instructor registry profile",
            adminPrincipal: "Master Admin",
          },
        });

        return row;
      });

      return NextResponse.json(
        { success: true, record: updated },
        { headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    if (action === "APPROVE_FINALIZE") {
      const result = await prisma.$transaction(async (tx) => {
        const confirmedZone =
          typeof body.confirmedZone === "string"
            ? toRegistryZone(body.confirmedZone) || undefined
            : undefined;
        const confirmedYearRaw = Number(body.confirmedYear);
        const confirmedYear =
          Number.isInteger(confirmedYearRaw) && confirmedYearRaw >= 1980
            ? confirmedYearRaw
            : undefined;
        const confirmedCatRaw =
          typeof body.confirmedCategory === "string"
            ? body.confirmedCategory.trim().toUpperCase()
            : undefined;
        const confirmedCategory =
          confirmedCatRaw && ["ALS", "BLS", "IM"].includes(confirmedCatRaw)
            ? (confirmedCatRaw as RegistryCategory)
            : undefined;

        return finalizeRegistryRecordInTx(tx, {
          id,
          adminPrincipal: "Master Admin",
          confirmedZone: confirmedZone as RegistryZone | undefined,
          confirmedYear,
          confirmedCategory,
          actionType: "ID_FINALIZED",
          note: typeof body.note === "string" ? body.note : undefined,
        });
      });

      return NextResponse.json(
        { success: true, result },
        { headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    if (action === "PROMOTE_IM_TO_ALS") {
      const alsYear = Number(body.alsQualificationYear);
      const currentYear = new Date().getFullYear();
      if (!Number.isInteger(alsYear) || alsYear < 1980 || alsYear > currentYear) {
        return NextResponse.json(
          { success: false, error: "Valid ALS qualification year is required." },
          { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
        );
      }
      const monitoringNote =
        typeof body.monitoringVerificationNote === "string"
          ? body.monitoringVerificationNote.trim()
          : "";
      if (!monitoringNote) {
        return NextResponse.json(
          {
            success: false,
            error: "Monitoring completion verification note is required.",
          },
          { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
        );
      }

      const promoted = await promoteImToAls({
        id,
        alsQualificationYear: alsYear,
        alsEffectiveDate:
          typeof body.alsEffectiveDate === "string"
            ? body.alsEffectiveDate
            : undefined,
        state: typeof body.state === "string" ? body.state : undefined,
        zone:
          typeof body.zone === "string"
            ? toRegistryZone(body.zone) || undefined
            : undefined,
        monitoringVerificationNote: monitoringNote,
        adminPrincipal: "Master Admin",
      });

      return NextResponse.json(
        { success: true, record: promoted },
        { headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    if (action === "SET_WITHHELD_OR_PENDING") {
      const targetStatus =
        body.targetStatus === "Withheld"
          ? "Withheld"
          : body.targetStatus === "Proposed credential" ||
            body.targetStatus === "Proposed tracking"
          ? body.targetStatus
          : null;
      if (!targetStatus) {
        return NextResponse.json(
          { success: false, error: "Invalid target status." },
          { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
        );
      }

      const updated = await prisma.$transaction(async (tx) => {
        const existing = await tx.iAPAlsBlsInstructorRegistry.findUnique({
          where: { id },
        });
        if (!existing) throw new Error("NOT_FOUND");
        if (existing.idLocked) {
          throw new Error("CANNOT_UNLOCK_LOCKED_ID");
        }

        const row = await tx.iAPAlsBlsInstructorRegistry.update({
          where: { id },
          data: {
            idStatus: targetStatus,
            reviewRequired: true,
            reviewReason:
              typeof body.reason === "string" && body.reason.trim()
                ? body.reason.trim()
                : existing.reviewReason,
          },
        });

        await tx.iAPAlsBlsRegistryAuditLog.create({
          data: {
            registryId: existing.id,
            registryKey: existing.registryKey,
            actionType: "STATUS_CHANGED",
            previousStatus: existing.idStatus,
            newStatus: targetStatus,
            note:
              typeof body.reason === "string" ? body.reason.trim() : undefined,
            adminPrincipal: "Master Admin",
          },
        });

        return row;
      });

      return NextResponse.json(
        { success: true, record: updated },
        { headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    if (action === "VERIFY_COURSE_LOG") {
      const courseLogId =
        typeof body.courseLogId === "string" ? body.courseLogId.trim() : "";
      const decision =
        body.decision === "VERIFIED" || body.decision === "REJECTED"
          ? body.decision
          : null;
      if (!courseLogId || !decision) {
        return NextResponse.json(
          { success: false, error: "courseLogId and VERIFIED/REJECTED decision are required." },
          { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
        );
      }

      const updated = await prisma.$transaction(async (tx) => {
        const logRow = await tx.iAPAlsBlsInstructorCourseLog.findFirst({
          where: { id: courseLogId, registryId: id },
        });
        if (!logRow) throw new Error("NOT_FOUND");

        await tx.iAPAlsBlsInstructorCourseLog.update({
          where: { id: logRow.id },
          data: {
            verificationStatus: decision,
            verifiedBy: "Master Admin",
            verifiedAt: new Date(),
            reviewNote:
              typeof body.reviewNote === "string" && body.reviewNote.trim()
                ? body.reviewNote.trim()
                : null,
          },
        });

        const refreshed = await recomputeRegistryActivityInTx(tx, id);

        await tx.iAPAlsBlsRegistryAuditLog.create({
          data: {
            registryId: refreshed.id,
            registryKey: refreshed.registryKey,
            actionType:
              decision === "VERIFIED"
                ? "COURSE_LOG_VERIFIED"
                : "COURSE_LOG_REJECTED",
            note:
              (typeof body.reviewNote === "string" && body.reviewNote.trim()) ||
              `Marked ALS instructor course (${logRow.courseDate.toISOString().split("T")[0]}) as ${decision}`,
            metadata: {
              courseLogId: logRow.id,
              decision,
              activityStatusAfter: refreshed.activityStatus,
            },
            adminPrincipal: "Master Admin",
          },
        });

        return tx.iAPAlsBlsInstructorRegistry.findUnique({
          where: { id },
          include: {
            auditLogs: { orderBy: { createdAt: "desc" } },
            changeRequests: { orderBy: { createdAt: "desc" } },
            courseLogs: { orderBy: [{ courseDate: "desc" }, { createdAt: "desc" }] },
          },
        });
      });

      return NextResponse.json(
        { success: true, record: updated },
        { headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    if (action === "REVIEW_CHANGE_REQUEST") {
      const requestId =
        typeof body.requestId === "string" ? body.requestId.trim() : "";
      const decision =
        body.decision === "APPROVE" || body.decision === "REJECT"
          ? body.decision
          : null;
      if (!requestId || !decision) {
        return NextResponse.json(
          { success: false, error: "requestId and decision are required." },
          { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
        );
      }

      const reviewed = await reviewInstructorChangeRequest({
        requestId,
        decision,
        adminNote:
          typeof body.adminNote === "string" ? body.adminNote : undefined,
        adminPrincipal: "Master Admin",
        confirmLockedAllocation: body.confirmLockedAllocation === true,
        lockedCategory:
          typeof body.lockedCategory === "string" &&
          ["ALS", "BLS", "IM"].includes(body.lockedCategory)
            ? (body.lockedCategory as RegistryCategory)
            : undefined,
        lockedZone:
          typeof body.lockedZone === "string"
            ? toRegistryZone(body.lockedZone) || undefined
            : undefined,
        lockedYear:
          typeof body.lockedYear === "number" ? body.lockedYear : undefined,
      });

      return NextResponse.json(
        { success: true, request: reviewed },
        { headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    if (action === "CORRECT_LOCKED_ID") {
      const nextState =
        typeof body.state === "string" && body.state.trim()
          ? body.state.trim()
          : undefined;
      const yearNum =
        typeof body.year === "number"
          ? body.year
          : typeof body.year === "string" && /^\d{4}$/.test(body.year.trim())
          ? Number(body.year.trim())
          : undefined;
      const nextCat =
        typeof body.category === "string" &&
        ["ALS", "BLS", "IM"].includes(body.category)
          ? (body.category as RegistryCategory)
          : undefined;
      const reason = typeof body.reason === "string" ? body.reason : "";

      const result = await prisma.$transaction((tx) =>
        correctLockedRegistryIdInTx(tx, {
          id,
          state: nextState,
          year: yearNum,
          category: nextCat,
          reason,
          adminPrincipal: "Master Admin",
        })
      );

      return NextResponse.json(
        { success: true, correction: result },
        { headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: false, error: "Unsupported registry action." },
      { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "NOT_FOUND") {
      return NextResponse.json(
        { success: false, error: "Record not found." },
        { status: 404, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }
    if (
      msg === "CANNOT_UNLOCK_LOCKED_ID" ||
      msg === "IP_DEFERRED_CANNOT_FINALIZE" ||
      msg === "MISSING_VALID_ZONE_OR_YEAR" ||
      msg === "ONLY_IM_ELIGIBLE_FOR_PROMOTION" ||
      msg === "MISSING_VALID_ZONE_FOR_PROMOTION" ||
      msg === "REQUEST_ALREADY_REVIEWED" ||
      msg === "UNRECOGNIZED_STATE_MAPPING" ||
      msg === "STATE_ZONE_MISMATCH" ||
      msg === "ONLY_LOCKED_ID_CAN_BE_CORRECTED" ||
      msg === "CORRECTION_REASON_REQUIRED" ||
      msg === "VALID_STATE_REQUIRED_FOR_ZONE_DERIVATION" ||
      msg === "INVALID_CATEGORY_FOR_ID_ALLOCATION" ||
      msg === "LOCKED_ID_ALREADY_MATCHES_TARGET" ||
      msg.startsWith("DUPLICATE_EMAIL:")
    ) {
      return NextResponse.json(
        { success: false, error: msg },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }
    console.error("Failed admin registry update:", err);
    return NextResponse.json(
      { success: false, error: "Unable to process registry update." },
      { status: 500, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }
}

