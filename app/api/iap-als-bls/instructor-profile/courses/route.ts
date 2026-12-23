import { NextRequest, NextResponse } from "next/server";
import { verifyCsrf } from "@/lib/mbbs-foundation/authConfig";
import { NO_STORE_RESPONSE_HEADERS } from "@/lib/iap-als-bls/portalConfig";
import { prisma } from "@/lib/prisma";
import { verifyInstructorSessionCookie } from "@/lib/iap-als-bls/instructorAuth";
import {
  buildCourseDedupeFingerprint,
  recomputeRegistryActivityInTx,
} from "@/lib/iap-als-bls/instructorRegistryService";

export const dynamic = "force-dynamic";

function parseCourseDate(raw: unknown): { date: Date; iso: string } | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const d = new Date(`${trimmed}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return null;

  const now = new Date();
  const todayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59)
  );
  const cutoff24m = new Date(now);
  cutoff24m.setMonth(cutoff24m.getMonth() - 24);
  cutoff24m.setDate(cutoff24m.getDate() - 1);

  if (d > todayUtc || d < cutoff24m) {
    return null;
  }
  return { date: d, iso: trimmed };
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

    const parsedDate = parseCourseDate(body.courseDate);
    if (!parsedDate) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Please enter a valid Course Date (YYYY-MM-DD) within the preceding 24 months and not in the future.",
        },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    const venue = typeof body.venue === "string" ? body.venue.trim().slice(0, 200) : "";
    const courseDirectorName =
      typeof body.courseDirectorName === "string"
        ? body.courseDirectorName.trim().slice(0, 140)
        : "";
    const courseId =
      typeof body.courseId === "string" && body.courseId.trim()
        ? body.courseId.trim().slice(0, 60)
        : null;

    if (venue.length < 2 || courseDirectorName.length < 2) {
      return NextResponse.json(
        {
          success: false,
          error: "Venue and Name of Course Director are required.",
        },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    const fingerprint = buildCourseDedupeFingerprint({
      courseDateIso: parsedDate.iso,
      venue,
      courseDirectorName,
    });

    const result = await prisma.$transaction(async (tx) => {
      const reg = await tx.iAPAlsBlsInstructorRegistry.findFirst({
        where: {
          registryKey: session.registryKey,
          normalizedEmail: session.normalizedEmail,
        },
        include: {
          courseLogs: true,
        },
      });
      if (!reg) throw new Error("NOT_FOUND");
      if (reg.category !== "ALS") {
        throw new Error("ALS_ONLY_ACTIVITY_LOG");
      }

      if (reg.courseLogs.length >= 60) {
        throw new Error("TOO_MANY_ENTRIES");
      }

      const dup = reg.courseLogs.find((cl) => {
        if (cl.dedupeFingerprint === fingerprint) return true;
        if (
          courseId &&
          cl.courseId &&
          cl.courseId.trim().toUpperCase() === courseId.toUpperCase() &&
          cl.courseDate.toISOString().split("T")[0] === parsedDate.iso
        ) {
          return true;
        }
        return false;
      });
      if (dup) {
        throw new Error("DUPLICATE_COURSE_ENTRY");
      }

      const created = await tx.iAPAlsBlsInstructorCourseLog.create({
        data: {
          registryId: reg.id,
          registryKey: reg.registryKey,
          courseDate: parsedDate.date,
          venue,
          courseDirectorName,
          courseId,
          dedupeFingerprint: fingerprint,
          verificationStatus: "SUBMITTED",
        },
      });

      const updatedReg = await recomputeRegistryActivityInTx(tx, reg.id);
      const updatedLogs = await tx.iAPAlsBlsInstructorCourseLog.findMany({
        where: { registryId: reg.id },
        orderBy: [{ courseDate: "desc" }, { createdAt: "desc" }],
        take: 50,
      });

      return { created, updatedReg, updatedLogs };
    });

    return NextResponse.json(
      {
        success: true,
        courseLog: {
          id: result.created.id,
          courseDate: result.created.courseDate.toISOString().split("T")[0],
          venue: result.created.venue,
          courseDirectorName: result.created.courseDirectorName,
          courseId: result.created.courseId,
          verificationStatus: result.created.verificationStatus,
          reviewNote: result.created.reviewNote,
        },
        activitySummary: {
          activityStatus: result.updatedReg.activityStatus,
          activityStatusNote: result.updatedReg.activityStatusNote,
          activityCoursesLast12Months:
            result.updatedReg.activityCoursesLast12Months,
          activityCoursesLast24Months:
            result.updatedReg.activityCoursesLast24Months,
        },
        courseLogs: result.updatedLogs.map((cl) => ({
          id: cl.id,
          courseDate: cl.courseDate.toISOString().split("T")[0],
          venue: cl.venue,
          courseDirectorName: cl.courseDirectorName,
          courseId: cl.courseId,
          verificationStatus: cl.verificationStatus,
          reviewNote: cl.reviewNote,
          createdAt: cl.createdAt.toISOString(),
        })),
      },
      { status: 201, headers: NO_STORE_RESPONSE_HEADERS }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "DUPLICATE_COURSE_ENTRY") {
      return NextResponse.json(
        {
          success: false,
          error: "This ALS course participation entry has already been added.",
        },
        { status: 409, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }
    if (msg === "ALS_ONLY_ACTIVITY_LOG") {
      return NextResponse.json(
        {
          success: false,
          error:
            "ALS course activity tracking applies only to ALS instructors, not standalone BLS.",
        },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }
    return NextResponse.json(
      { success: false, error: "Unable to save ALS course participation." },
      { status: 500, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }
}

export async function DELETE(request: NextRequest) {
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
    const courseLogId = request.nextUrl.searchParams.get("id")?.trim() || "";
    if (!courseLogId) {
      return NextResponse.json(
        { success: false, error: "Course entry ID is required." },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const reg = await tx.iAPAlsBlsInstructorRegistry.findFirst({
        where: {
          registryKey: session.registryKey,
          normalizedEmail: session.normalizedEmail,
        },
      });
      if (!reg) throw new Error("NOT_FOUND");

      const row = await tx.iAPAlsBlsInstructorCourseLog.findFirst({
        where: { id: courseLogId, registryId: reg.id },
      });
      if (!row) throw new Error("NOT_FOUND");
      if (row.verificationStatus !== "SUBMITTED") {
        throw new Error("CANNOT_DELETE_REVIEWED_ENTRY");
      }

      await tx.iAPAlsBlsInstructorCourseLog.delete({ where: { id: row.id } });
      const updatedReg = await recomputeRegistryActivityInTx(tx, reg.id);
      const updatedLogs = await tx.iAPAlsBlsInstructorCourseLog.findMany({
        where: { registryId: reg.id },
        orderBy: [{ courseDate: "desc" }, { createdAt: "desc" }],
        take: 50,
      });
      return { updatedReg, updatedLogs };
    });

    return NextResponse.json(
      {
        success: true,
        activitySummary: {
          activityStatus: result.updatedReg.activityStatus,
          activityStatusNote: result.updatedReg.activityStatusNote,
          activityCoursesLast12Months:
            result.updatedReg.activityCoursesLast12Months,
          activityCoursesLast24Months:
            result.updatedReg.activityCoursesLast24Months,
        },
        courseLogs: result.updatedLogs.map((cl) => ({
          id: cl.id,
          courseDate: cl.courseDate.toISOString().split("T")[0],
          venue: cl.venue,
          courseDirectorName: cl.courseDirectorName,
          courseId: cl.courseId,
          verificationStatus: cl.verificationStatus,
          reviewNote: cl.reviewNote,
          createdAt: cl.createdAt.toISOString(),
        })),
      },
      { headers: NO_STORE_RESPONSE_HEADERS }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "CANNOT_DELETE_REVIEWED_ENTRY") {
      return NextResponse.json(
        {
          success: false,
          error: "Reviewed course entries cannot be deleted.",
        },
        { status: 400, headers: NO_STORE_RESPONSE_HEADERS }
      );
    }
    return NextResponse.json(
      { success: false, error: "Unable to delete course entry." },
      { status: 500, headers: NO_STORE_RESPONSE_HEADERS }
    );
  }
}

