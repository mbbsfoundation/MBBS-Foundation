import { NextRequest, NextResponse } from "next/server";
import { verifyCsrf } from "@/lib/mbbs-foundation/authConfig";
import { NO_STORE_RESPONSE_HEADERS } from "@/lib/iap-als-bls/portalConfig";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";
import {
  computeHighlightedFields,
  verifyInstructorSessionCookie,
} from "@/lib/iap-als-bls/instructorAuth";
import {
  auditRecordStateZoneConsistency,
  deriveExpectedZoneFromState,
  getDisplayName,
  isEligibleForTemporaryAlsIdPathway,
  toRegistryZone,
} from "@/lib/iap-als-bls/instructorRegistryService";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await verifyInstructorSessionCookie();
  if (!session) {
    return NextResponse.json(
      { success: false, authenticated: false, error: "Unauthorized." },
      { status: 401, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  try {
    const reg = await prisma.iAPAlsBlsInstructorRegistry.findFirst({
      where: {
        registryKey: session.registryKey,
        normalizedEmail: session.normalizedEmail,
      },
      include: {
        changeRequests: {
          orderBy: { createdAt: "desc" },
          take: 15,
        },
        courseLogs: {
          orderBy: [{ courseDate: "desc" }, { createdAt: "desc" }],
          take: 50,
        },
      },
    });

    if (!reg) {
      return NextResponse.json(
        { success: false, authenticated: false, error: "Profile not found." },
        { status: 404, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    const highlightedFields = computeHighlightedFields(reg);

    return NextResponse.json(
      {
        success: true,
        authenticated: true,
        profile: {
          registryKey: reg.registryKey,
          instructorId: reg.instructorId,
          temporaryInstructorId: reg.temporaryInstructorId,
          eligibleForQualificationHistory: isEligibleForTemporaryAlsIdPathway(reg),
          alsQualificationHistory: reg.alsQualificationHistory || null,
          alsQualificationSubmittedAt: reg.alsQualificationSubmittedAt
            ? reg.alsQualificationSubmittedAt.toISOString()
            : null,
          idStatus: reg.idStatus,
          idLocked: reg.idLocked,
          category: reg.category,
          credentialTitle: reg.credentialTitle,
          displayName: getDisplayName(reg),
          certificateName: reg.certificateName || "",
          currentDesignation: reg.currentDesignation || "",
          institution: reg.institution || "",
          district: reg.district || "",
          state: reg.state || "",
          currentZone: reg.currentZone || "",
          derivedStateZone: deriveExpectedZoneFromState(reg.state),
          stateZoneAudit: auditRecordStateZoneConsistency(reg),
          idZone: reg.idZone || "",
          idYear: reg.idYear,
          credentialDate: reg.credentialDate || "",
          datePrecision: reg.datePrecision || "",
          email: reg.normalizedEmail || "",
          mobile: reg.mobile || "",
          reviewRequired: reg.reviewRequired,
          reviewReason: reg.reviewReason,
          activityStatus: reg.activityStatus,
          activityStatusNote: reg.activityStatusNote,
          activityCoursesLast12Months: reg.activityCoursesLast12Months,
          activityCoursesLast24Months: reg.activityCoursesLast24Months,
          revalidationStatus: reg.revalidationStatus,
          alternateEmails: Array.isArray(reg.alternateEmails) ? reg.alternateEmails : [],
          highlightedFields,
          historicalAliases: Array.isArray(reg.historicalAliases)
            ? reg.historicalAliases
            : [],
          courseLogs: reg.courseLogs.map((cl) => ({
            id: cl.id,
            courseDate: cl.courseDate.toISOString().split("T")[0],
            venue: cl.venue,
            courseDirectorName: cl.courseDirectorName,
            courseId: cl.courseId,
            verificationStatus: cl.verificationStatus,
            reviewNote: cl.reviewNote,
            createdAt: cl.createdAt.toISOString(),
          })),
          changeRequests: reg.changeRequests.map((cr) => ({
            id: cr.id,
            requestType: cr.requestType,
            status: cr.status,
            proposedUpdates: cr.proposedUpdates,
            evidenceNote: cr.evidenceNote,
            adminNote: cr.adminNote,
            createdAt: cr.createdAt.toISOString(),
            reviewedAt: cr.reviewedAt ? cr.reviewedAt.toISOString() : null,
          })),
        },
      },
      { headers: NO_STORE_RESPONSE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: "Unable to load profile." },
      { status: 500, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }
}

export async function POST(request: NextRequest) {
  if (!verifyCsrf(request)) {
    return NextResponse.json(
      { success: false, error: "CSRF_FORBIDDEN", message: "Invalid origin." },
      { status: 403, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  const session = await verifyInstructorSessionCookie();
  if (!session) {
    return NextResponse.json(
      { success: false, error: "Unauthorized." },
      { status: 401, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;

    const reg = await prisma.iAPAlsBlsInstructorRegistry.findFirst({
      where: {
        registryKey: session.registryKey,
        normalizedEmail: session.normalizedEmail,
      },
    });

    if (!reg) {
      return NextResponse.json(
        { success: false, error: "Profile not found." },
        { status: 404, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    const requestTypeRaw =
      typeof body.requestType === "string"
        ? body.requestType.trim()
        : "PROFILE_CORRECTION";
    const allowedTypes = new Set([
      "PROFILE_CORRECTION",
      "LOCKED_CREDENTIAL_REQUEST",
      "BLS_YEAR_CONFIRMATION",
      "IM_MONITORING_CONFIRMATION",
    ]);
    if (!allowedTypes.has(requestTypeRaw)) {
      return NextResponse.json(
        { success: false, error: "Invalid request type." },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    const proposedUpdates: Record<string, string | number> = {};
    const addStr = (key: string, maxLen = 240) => {
      const val = body[key];
      if (typeof val === "string" && val.trim()) {
        proposedUpdates[key] = val.trim().slice(0, maxLen);
      }
    };

    addStr("certificateName", 160);
    addStr("mobile", 20);
    addStr("currentDesignation", 180);
    addStr("institution", 240);
    addStr("district", 120);
    addStr("state", 80);

    if (proposedUpdates.state) {
      const z = deriveExpectedZoneFromState(String(proposedUpdates.state));
      if (!z) {
        return NextResponse.json(
          {
            success: false,
            error:
              "Please select a valid State / UT from the official IAP ALS-BLS list to derive your Zone.",
          },
          { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
        );
      }
      proposedUpdates.derivedZone = z;
    }

    const effectiveDerivedZone =
      (typeof proposedUpdates.derivedZone === "string"
        ? toRegistryZone(proposedUpdates.derivedZone)
        : null) || deriveExpectedZoneFromState(reg.state);

    for (const rawZoneField of [body.zone, body.currentZone, body.idZone, body.requestedZone]) {
      if (typeof rawZoneField === "string" && rawZoneField.trim()) {
        const requestedZ = toRegistryZone(rawZoneField);
        if (!requestedZ || (effectiveDerivedZone && requestedZ !== effectiveDerivedZone)) {
          return NextResponse.json(
            {
              success: false,
              error: `Zone is automatically derived from State / UT (${proposedUpdates.state || reg.state || "selected"} -> ${effectiveDerivedZone || "official mapping"}) and cannot conflict.`,
            },
            { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
          );
        }
      }
    }

    const currentYear = new Date().getFullYear();
    if (
      body.blsQualificationYear !== undefined &&
      body.blsQualificationYear !== ""
    ) {
      const y = Number(body.blsQualificationYear);
      if (!Number.isInteger(y) || y < 1980 || y > currentYear) {
        return NextResponse.json(
          {
            success: false,
            error: "Please enter a valid 4-digit BLS instructor qualification year.",
          },
          { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
        );
      }
      proposedUpdates.blsQualificationYear = y;
    }

    if (body.alsCourseYear !== undefined && body.alsCourseYear !== "") {
      const y = Number(body.alsCourseYear);
      if (!Number.isInteger(y) || y < 1980 || y > currentYear) {
        return NextResponse.json(
          {
            success: false,
            error: "Please enter a valid 4-digit ALS Instructor Course year.",
          },
          { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
        );
      }
      proposedUpdates.alsCourseYear = y;
    }
    addStr("alsCourseDate", 40);
    addStr("monitoringDetails", 500);

    // Locked-field change request fields (never applied without admin approval)
    addStr("requestedInstructorId", 40);
    addStr("requestedCategory", 20);
    addStr("requestedZone", 30);
    addStr("requestedEmailChange", 180);
    if (body.requestedIdYear !== undefined && body.requestedIdYear !== "") {
      const y = Number(body.requestedIdYear);
      if (Number.isInteger(y) && y >= 1980 && y <= currentYear) {
        proposedUpdates.requestedIdYear = y;
      }
    }

    const evidenceNote =
      typeof body.evidenceNote === "string"
        ? body.evidenceNote.trim().slice(0, 1500)
        : "";

    if (Object.keys(proposedUpdates).length === 0 && !evidenceNote) {
      return NextResponse.json(
        {
          success: false,
          error: "Please provide at least one field correction or note to submit.",
        },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    const created = await prisma.iAPAlsBlsInstructorChangeRequest.create({
      data: {
        registryId: reg.id,
        registryKey: reg.registryKey,
        submittedByEmail: session.normalizedEmail,
        requestType: requestTypeRaw,
        proposedUpdates: proposedUpdates as Prisma.InputJsonValue,
        evidenceNote: evidenceNote || null,
        status: "PENDING_REVIEW",
      },
    });

    return NextResponse.json(
      {
        success: true,
        request: {
          id: created.id,
          status: created.status,
          requestType: created.requestType,
        },
        message:
          "Your confirmation / correction request has been submitted for administrative review.",
      },
      { status: 201, headers: NO_STORE_RESPONSE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: "Unable to save confirmation request." },
      { status: 500, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }
}

