import { NextRequest, NextResponse } from "next/server";
import { verifyCsrf } from "@/lib/mbbs-foundation/authConfig";
import { NO_STORE_RESPONSE_HEADERS } from "@/lib/iap-als-bls/portalConfig";
import { verifyInstructorSessionCookie } from "@/lib/iap-als-bls/instructorAuth";
import {
  submitAlsQualificationHistoryAndTemporaryId,
  validateAlsQualificationHistoryInput,
} from "@/lib/iap-als-bls/instructorRegistryService";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const MAX_QUALIFICATION_BODY_BYTES = 16384;

/**
 * POST /api/iap-als-bls/instructor-profile/qualification
 *
 * Captures ALS Instructor Qualification History ONLY for authenticated,
 * confirmed full ALS instructors (category = "ALS") without a verified
 * permanent Instructor ID and not marked Withheld.
 * Generates/preserves a unique temporary ID (TMP-ALS-XXXXXX) marked pending admin verification.
 */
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
      {
        success: false,
        error: "UNAUTHORIZED",
        message: "Please sign in with your registered email link first.",
      },
      { status: 401, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return NextResponse.json(
      { success: false, error: "INVALID_REQUEST", message: "Invalid request." },
      { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  if (Buffer.byteLength(rawBody, "utf8") > MAX_QUALIFICATION_BODY_BYTES) {
    return NextResponse.json(
      {
        success: false,
        error: "PAYLOAD_TOO_LARGE",
        message: "Submission payload exceeds maximum allowed size.",
      },
      { status: 413, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  let parsedBody: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(rawBody);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json(
        {
          success: false,
          error: "INVALID_FORMAT",
          message: "Expected a valid JSON object payload.",
        },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }
    parsedBody = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { success: false, error: "INVALID_JSON", message: "Malformed JSON payload." },
      { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  const validation = validateAlsQualificationHistoryInput(parsedBody);
  if (!validation.ok) {
    return NextResponse.json(
      {
        success: false,
        error: "VALIDATION_FAILED",
        message: validation.message,
        fieldErrors: validation.errors,
      },
      { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }

  try {
    const reg = await prisma.iAPAlsBlsInstructorRegistry.findFirst({
      where: {
        registryKey: session.registryKey,
        normalizedEmail: session.normalizedEmail,
      },
      select: { id: true },
    });

    if (!reg) {
      return NextResponse.json(
        {
          success: false,
          error: "PROFILE_NOT_FOUND",
          message: "Authenticated instructor profile could not be found.",
        },
        { status: 404, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    const updated = await submitAlsQualificationHistoryAndTemporaryId({
      registryId: reg.id,
      payload: validation.data,
    });

    return NextResponse.json(
      {
        success: true,
        temporaryInstructorId: updated.temporaryInstructorId,
        yearBecameFullAls: updated.idYear,
        alsQualificationHistory: updated.alsQualificationHistory,
        submittedAt: updated.alsQualificationSubmittedAt
          ? updated.alsQualificationSubmittedAt.toISOString()
          : null,
        message:
          "ALS Instructor Qualification History saved and temporary ID assigned pending administrative verification.",
      },
      { status: 200, headers: NO_STORE_RESPONSE_HEADERS }
    );
  } catch (err: unknown) {
    const code = err instanceof Error ? err.message : "INTERNAL_ERROR";
    if (code === "ALREADY_HAS_PERMANENT_ID") {
      return NextResponse.json(
        {
          success: false,
          error: code,
          message:
            "This profile already has a verified permanent Instructor ID and does not require a temporary ID.",
        },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }
    if (code === "WITHHELD_RECORD_REQUIRES_ADMIN_REVIEW") {
      return NextResponse.json(
        {
          success: false,
          error: code,
          message:
            "This registry record requires administrative identity review before temporary ID issuance.",
        },
        { status: 403, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }
    if (code === "NON_ALS_CATEGORY_INELIGIBLE") {
      return NextResponse.json(
        {
          success: false,
          error: code,
          message:
            "Temporary ALS Instructor IDs apply only to confirmed full ALS Instructors.",
        },
        { status: 403, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    console.error("IAP qualification submission error:", code);
    return NextResponse.json(
      {
        success: false,
        error: "SUBMISSION_FAILED",
        message: "Unable to save qualification history right now. Please try again.",
      },
      { status: 500, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }
}

