import crypto from "crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { Resend } from "resend";
import { prisma as defaultPrisma } from "../prisma";
import {
  normalizeIapSenderAddress,
  DEFAULT_NOMINATION_SENDER,
} from "./nominationEmail";
import { CREDENTIAL_TITLE_BY_CATEGORY } from "./instructorRegistryService";

export const INSTRUCTOR_SESSION_COOKIE = "iap_instructor_session";
const TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const MAX_EMAIL_PER_WINDOW = 3;
const MAX_IP_PER_WINDOW = 10;

const TOKEN_ISSUER = "iap-als-bls-registry";
const TOKEN_AUDIENCE = "iap-instructor-profile";

export interface InstructorSessionPayload {
  registryKey: string;
  normalizedEmail: string;
  purpose: "instructor_profile_session";
}

function getInstructorAuthSecret(): Uint8Array {
  const secret =
    process.env.MBBS_LEARNER_AUTH_SECRET ||
    process.env.SANJEEVANI_AUTH_SECRET ||
    process.env.SESSION_SECRET;

  if (!secret || secret.trim().length < 32) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("INSTRUCTOR_AUTH_SECRET_UNCONFIGURED");
    }
    return new TextEncoder().encode("iap-dev-instructor-auth-secret-32-chars-min");
  }

  return new TextEncoder().encode(secret.trim());
}

export function hashInstructorToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function advisoryLockBigInt(str: string, ns: number): bigint {
  return crypto
    .createHash("sha256")
    .update(`iap-instr-auth:${ns}:${str}`)
    .digest()
    .readBigInt64BE(0);
}

export function hashIpForAuth(ip: string | null | undefined): string | null {
  if (!ip) return null;
  const secret =
    process.env.IAP_RATE_LIMIT_SALT ||
    process.env.MBBS_LEARNER_AUTH_SECRET ||
    "iap-dev-salt-fallback-min-32-chars";
  return crypto.createHmac("sha256", secret).update(ip).digest("hex");
}

export async function createInstructorLoginToken(params: {
  email: string;
  ipAddress?: string | null;
}): Promise<{
  status: "CREATED" | "NOT_FOUND" | "RATE_LIMITED";
  rawToken?: string;
  normalizedEmail?: string;
  registryKey?: string;
  displayName?: string;
  retryAfterSeconds?: number;
}> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const ipHash = hashIpForAuth(params.ipAddress);

  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashInstructorToken(rawToken);
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);

  return defaultPrisma.$transaction(async (tx) => {
    const locks = [advisoryLockBigInt(normalizedEmail, 1)];
    if (ipHash) locks.push(advisoryLockBigInt(ipHash, 2));
    locks.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    for (const k of locks) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${k});`;
    }

    const windowStart = new Date(Date.now() - RATE_LIMIT_WINDOW_MS);
    const emailCount = await tx.iAPAlsBlsInstructorVerificationToken.count({
      where: { normalizedEmail, createdAt: { gte: windowStart } },
    });
    if (emailCount >= MAX_EMAIL_PER_WINDOW) {
      return { status: "RATE_LIMITED" as const, retryAfterSeconds: 180 };
    }
    if (ipHash) {
      const ipCount = await tx.iAPAlsBlsInstructorVerificationToken.count({
        where: { ipHash, createdAt: { gte: windowStart } },
      });
      if (ipCount >= MAX_IP_PER_WINDOW) {
        return { status: "RATE_LIMITED" as const, retryAfterSeconds: 180 };
      }
    }

    const reg = await tx.iAPAlsBlsInstructorRegistry.findUnique({
      where: { normalizedEmail },
      select: {
        registryKey: true,
        certificateName: true,
        formName: true,
        legacyName: true,
      },
    });

    if (!reg) {
      return { status: "NOT_FOUND" as const };
    }

    // Invalidate prior unconsumed tokens
    await tx.iAPAlsBlsInstructorVerificationToken.updateMany({
      where: { normalizedEmail, consumedAt: null },
      data: { consumedAt: new Date() },
    });

    await tx.iAPAlsBlsInstructorVerificationToken.create({
      data: {
        tokenHash,
        normalizedEmail,
        registryKey: reg.registryKey,
        expiresAt,
        ipHash,
      },
    });

    return {
      status: "CREATED" as const,
      rawToken,
      normalizedEmail,
      registryKey: reg.registryKey,
      displayName:
        reg.certificateName || reg.formName || reg.legacyName || "Instructor",
    };
  });
}

export async function consumeInstructorLoginToken(rawToken: string): Promise<{
  success: boolean;
  sessionJwt?: string;
  normalizedEmail?: string;
  registryKey?: string;
  error?: "INVALID_TOKEN" | "TOKEN_EXPIRED" | "TOKEN_ALREADY_CONSUMED";
}> {
  const clean = rawToken.trim();
  if (!clean) return { success: false, error: "INVALID_TOKEN" };

  const tokenHash = hashInstructorToken(clean);
  const record =
    await defaultPrisma.iAPAlsBlsInstructorVerificationToken.findUnique({
      where: { tokenHash },
    });

  if (!record) return { success: false, error: "INVALID_TOKEN" };
  if (record.consumedAt) return { success: false, error: "TOKEN_ALREADY_CONSUMED" };
  if (record.expiresAt.getTime() < Date.now()) {
    return { success: false, error: "TOKEN_EXPIRED" };
  }

  const upd =
    await defaultPrisma.iAPAlsBlsInstructorVerificationToken.updateMany({
      where: { id: record.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });

  if (upd.count !== 1) {
    return { success: false, error: "TOKEN_ALREADY_CONSUMED" };
  }

  const reg = await defaultPrisma.iAPAlsBlsInstructorRegistry.findUnique({
    where: { registryKey: record.registryKey },
    select: { registryKey: true, normalizedEmail: true },
  });
  if (!reg || reg.normalizedEmail !== record.normalizedEmail) {
    return { success: false, error: "INVALID_TOKEN" };
  }

  const sessionJwt = await new SignJWT({
    registryKey: reg.registryKey,
    normalizedEmail: reg.normalizedEmail,
    purpose: "instructor_profile_session",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(TOKEN_ISSUER)
    .setAudience(TOKEN_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(getInstructorAuthSecret());

  return {
    success: true,
    sessionJwt,
    normalizedEmail: reg.normalizedEmail,
    registryKey: reg.registryKey,
  };
}

export async function verifyInstructorSessionCookie(): Promise<InstructorSessionPayload | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(INSTRUCTOR_SESSION_COOKIE)?.value;
    if (!token) return null;

    const verified = await jwtVerify(token, getInstructorAuthSecret(), {
      issuer: TOKEN_ISSUER,
      audience: TOKEN_AUDIENCE,
    });
    const payload = verified.payload as Partial<InstructorSessionPayload>;
    if (
      payload.purpose !== "instructor_profile_session" ||
      typeof payload.registryKey !== "string" ||
      typeof payload.normalizedEmail !== "string"
    ) {
      return null;
    }

    return {
      registryKey: payload.registryKey,
      normalizedEmail: payload.normalizedEmail,
      purpose: "instructor_profile_session",
    };
  } catch {
    return null;
  }
}

export function setInstructorSessionCookie(
  response: NextResponse,
  token: string
): void {
  response.cookies.set(INSTRUCTOR_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearInstructorSessionCookie(response: NextResponse): void {
  response.cookies.set(INSTRUCTOR_SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function sendInstructorVerificationMagicLink(params: {
  toEmail: string;
  instructorName: string;
  loginUrl: string;
}): Promise<{ dispatched: boolean; mode: "resend" | "mock" | "disabled" }> {
  const mode = (process.env.IAP_NOMINATION_EMAIL_MODE || "").trim().toLowerCase();
  if (mode === "mock") {
    return { dispatched: true, mode: "mock" };
  }

  if (process.env.IAP_ALLOW_REAL_NOMINATION_EMAIL !== "true") {
    return { dispatched: false, mode: "disabled" };
  }

  const apiKey = (process.env.RESEND_API_KEY || "").trim();
  const fromEmail = normalizeIapSenderAddress(
    process.env.IAP_ALS_BLS_FROM_EMAIL || DEFAULT_NOMINATION_SENDER
  );
  if (!apiKey || apiKey.toLowerCase().includes("placeholder") || !fromEmail) {
    return { dispatched: false, mode: "disabled" };
  }

  const resend = new Resend(apiKey);
  const esc = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const res = await resend.emails.send({
    from: fromEmail,
    to: [params.toEmail],
    subject: "Sign-In Link — IAP ALS–BLS Instructor Registry Profile",
    text: `Dear ${params.instructorName},\n\nUse the secure one-time link below to review and confirm your IAP ALS–BLS Instructor Registry details (expires in 15 minutes):\n\n${params.loginUrl}\n\nWarm regards,\nIAP ALS–BLS Group`,
    html: `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a;">
      <p style="font-size:12px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#0f766e;">IAP ALS–BLS Group</p>
      <h2 style="margin:8px 0 12px;color:#0f2942;">Instructor Registry Confirmation Link</h2>
      <p>Dear ${esc(params.instructorName)},</p>
      <p>Click the button below to review and confirm your IAP ALS–BLS Instructor Registry record. This link expires in 15 minutes and can be used once.</p>
      <p style="margin:24px 0;"><a href="${esc(params.loginUrl)}" style="background:#0f2942;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:700;">Open My Instructor Profile</a></p>
      <p style="font-size:12px;color:#64748b;">If you did not request this link, you may safely ignore this message.</p>
    </div>`,
  });

  if (res.error) {
    return { dispatched: false, mode: "disabled" };
  }
  return { dispatched: true, mode: "resend" };
}

export function computeHighlightedFields(reg: {
  category: string;
  idLocked: boolean;
  certificateName: string | null;
  mobile: string | null;
  currentDesignation: string | null;
  institution: string | null;
  district: string | null;
  state: string | null;
  idYear: number | null;
  reviewReason: string | null;
  profileUpdateFields: string | null;
}): string[] {
  const highlights = new Set<string>();
  if (!reg.certificateName) highlights.add("certificateName");
  if (!reg.mobile) highlights.add("mobile");
  if (!reg.currentDesignation) highlights.add("currentDesignation");
  if (!reg.institution) highlights.add("institution");
  if (!reg.district) highlights.add("district");
  if (!reg.state) highlights.add("state");

  if (reg.category === "BLS" && !reg.idLocked) {
    highlights.add("blsQualificationYear");
  }
  if (reg.category === "IM") {
    highlights.add("alsCourseYear");
    if (!reg.state) highlights.add("state");
  }
  if (reg.reviewReason?.toLowerCase().includes("certificate name")) {
    highlights.add("certificateName");
  }
  if (reg.reviewReason?.toLowerCase().includes("state")) {
    highlights.add("state");
  }
  if (reg.reviewReason?.toLowerCase().includes("year")) {
    if (reg.category === "BLS") highlights.add("blsQualificationYear");
    else if (reg.category === "IM") highlights.add("alsCourseYear");
    else highlights.add("idYear");
  }
  return Array.from(highlights);
}

/**
 * Standalone General Instructor Lookup (finalized ALS, BLS, and IM IDs ONLY).
 * Never returns IP, Proposed, Withheld, names, emails, or phones.
 */
export async function lookupGeneralFinalizedInstructorByEmail(
  normalizedEmail: string
): Promise<{
  found: boolean;
  instructorId?: string;
  category?: string;
  credentialTitle?: string | null;
  qualificationYear?: number | null;
}> {
  const cleanEmail = normalizedEmail.trim().toLowerCase();
  if (!cleanEmail) return { found: false };

  const record = await defaultPrisma.iAPAlsBlsInstructorRegistry.findFirst({
    where: {
      normalizedEmail: cleanEmail,
      idLocked: true,
      category: { in: ["ALS", "BLS", "IM"] },
      instructorId: { not: null },
    },
    select: {
      instructorId: true,
      category: true,
      credentialTitle: true,
      idYear: true,
      idLocked: true,
    },
  });

  if (
    !record ||
    !record.idLocked ||
    !record.instructorId ||
    !["ALS", "BLS", "IM"].includes(record.category)
  ) {
    return { found: false };
  }

  return {
    found: true,
    instructorId: record.instructorId.trim(),
    category: record.category,
    credentialTitle:
      record.credentialTitle ||
      CREDENTIAL_TITLE_BY_CATEGORY[
        record.category as "ALS" | "BLS" | "IM"
      ] ||
      record.category,
    qualificationYear: record.idYear,
  };
}
