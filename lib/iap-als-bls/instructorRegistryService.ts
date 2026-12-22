import crypto from "crypto";
import * as XLSX from "xlsx";
import { prisma as defaultPrisma } from "../prisma";
import type { Prisma } from "../generated/prisma/client";
import { STATES_AND_ZONES } from "../indiaLocationMap";

export type RegistryZone = "North" | "Central" | "South" | "East" | "West";
export type RegistryCategory = "ALS" | "BLS" | "IM" | "IP";

export const REGISTRY_ZONES: RegistryZone[] = [
  "North",
  "Central",
  "South",
  "East",
  "West",
];

export const REGISTRY_CATEGORIES: RegistryCategory[] = [
  "ALS",
  "BLS",
  "IM",
  "IP",
];

export const FAST_TRACK_ZONE_REVIEW_REASON =
  "Reported zone differs from state mapping; confirm proposed zone";

export const CREDENTIAL_TITLE_BY_CATEGORY: Record<RegistryCategory, string> = {
  ALS: "IAP ALS Instructor",
  BLS: "IAP BLS Instructor",
  IM: "Instructor under Monitoring (IM)",
  IP: "Instructor Pending (IP)",
};

export const ZONE_LETTER_MAP: Record<RegistryZone, string> = {
  North: "N",
  Central: "C",
  South: "S",
  East: "E",
  West: "W",
};

export function toRegistryZone(zoneOrState?: string | null): RegistryZone | null {
  const clean = (zoneOrState ?? "").trim();
  if (!clean) return null;
  const normalized = clean.replace(/\s+Zone$/i, "").trim().toLowerCase();
  if (normalized === "north" || normalized === "nz") return "North";
  if (normalized === "central" || normalized === "cz") return "Central";
  if (normalized === "south" || normalized === "sz") return "South";
  if (normalized === "east" || normalized === "ez") return "East";
  if (normalized === "west" || normalized === "wz") return "West";

  const normalizedLower = clean.toLowerCase();
  const stateMatch = STATES_AND_ZONES.find(
    (s) => s.name.toLowerCase() === normalizedLower
  );
  if (stateMatch) {
    return toRegistryZone(stateMatch.zone);
  }
  return null;
}

export function deriveExpectedZoneFromState(stateName?: string | null): RegistryZone | null {
  const clean = (stateName ?? "").trim();
  if (!clean) return null;
  const exact = STATES_AND_ZONES.find(
    (s) => s.name.toLowerCase() === clean.toLowerCase()
  );
  if (exact) {
    return toRegistryZone(exact.zone);
  }
  return null;
}

export function getDisplayName(row: {
  certificateName?: string | null;
  formName?: string | null;
  legacyName?: string | null;
}): string {
  return (
    row.certificateName?.trim() ||
    row.formName?.trim() ||
    row.legacyName?.trim() ||
    "(Name missing)"
  );
}

export type PendingIssueBucket =
  | "zone_only"
  | "zone"
  | "state"
  | "year"
  | "category"
  | "duplicate"
  | "monitoring"
  | "profile";

export function classifyPendingBuckets(row: {
  category: string;
  idStatus: string;
  idLocked: boolean;
  state: string | null;
  currentZone: string | null;
  idZone: string | null;
  idYear: number | null;
  reviewReason: string | null;
  certificateName: string | null;
  mobile: string | null;
}): PendingIssueBucket[] {
  if (row.idLocked) return [];

  const buckets = new Set<PendingIssueBucket>();
  const reason = (row.reviewReason ?? "").trim();
  const reasonLower = reason.toLowerCase();

  if (reason === FAST_TRACK_ZONE_REVIEW_REASON) {
    buckets.add("zone_only");
    buckets.add("zone");
  }
  if (
    reasonLower.includes("zone") ||
    (row.state &&
      deriveExpectedZoneFromState(row.state) &&
      toRegistryZone(row.currentZone) !== deriveExpectedZoneFromState(row.state))
  ) {
    buckets.add("zone");
  }
  if (!row.state || reasonLower.includes("state") || reasonLower.includes("location")) {
    buckets.add("state");
  }
  if (
    row.idYear === null ||
    reasonLower.includes("year") ||
    reasonLower.includes("date")
  ) {
    buckets.add("year");
  }
  if (
    reasonLower.includes("progression") ||
    reasonLower.includes("category") ||
    reasonLower.includes("stream")
  ) {
    buckets.add("category");
  }
  if (reasonLower.includes("duplicate") || reasonLower.includes("similar-name")) {
    buckets.add("duplicate");
  }
  if (
    row.category === "IM" ||
    row.category === "IP" ||
    reasonLower.includes("monitoring") ||
    reasonLower.includes("tracking")
  ) {
    buckets.add("monitoring");
  }
  if (
    reasonLower.includes("certificate name") ||
    !row.certificateName ||
    !row.mobile
  ) {
    buckets.add("profile");
  }

  return Array.from(buckets);
}

function prefixLockBigInt(prefix: string): bigint {
  const hash = crypto.createHash("sha256").update(`iap-id-alloc:${prefix}`).digest();
  return hash.readBigInt64BE(0);
}

function parseSequenceFromId(idStr: string | null | undefined, prefix: string): number {
  if (!idStr) return 0;
  const trimmed = idStr.trim().toUpperCase();
  if (!trimmed.startsWith(prefix.toUpperCase())) return 0;
  const tail = trimmed.slice(prefix.length);
  if (!/^\d+$/.test(tail)) return 0;
  const n = Number(tail);
  return Number.isInteger(n) && n > 0 ? n : 0;
}

function extractHistoricalIds(aliasesJson: unknown): string[] {
  if (!Array.isArray(aliasesJson)) return [];
  const ids: string[] = [];
  for (const item of aliasesJson) {
    if (typeof item === "string") {
      ids.push(item);
    } else if (item && typeof item === "object" && "instructorId" in item) {
      const val = (item as { instructorId?: unknown }).instructorId;
      if (typeof val === "string" && val.trim()) ids.push(val.trim());
    }
  }
  return ids;
}

export function isValidProposedIdForTarget(params: {
  proposedId: string | null | undefined;
  category: RegistryCategory;
  zone: RegistryZone;
  year: number;
}): boolean {
  const raw = (params.proposedId ?? "").trim().toUpperCase();
  if (!raw) return false;
  const letter = ZONE_LETTER_MAP[params.zone];
  const expectedPrefix = `${params.category}-${letter}-${params.year}-`;
  if (!raw.startsWith(expectedPrefix)) return false;
  return /^\d{2,}$/.test(raw.slice(expectedPrefix.length));
}

/**
 * Allocates the next unique ID for (category, zone, year) inside an active transaction,
 * using a PostgreSQL advisory lock and scanning both active records and historical audit trails
 * so issued/retired IDs are NEVER reused.
 */
export async function allocateNextInstructorIdInTx(
  tx: Prisma.TransactionClient,
  params: {
    category: RegistryCategory;
    zone: RegistryZone;
    year: number;
  }
): Promise<string> {
  const letter = ZONE_LETTER_MAP[params.zone];
  const prefix = `${params.category}-${letter}-${params.year}-`;

  const lockKey = prefixLockBigInt(prefix);
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${lockKey});`;

  const [activeMatches, allWithAliases, auditMatches] = await Promise.all([
    tx.iAPAlsBlsInstructorRegistry.findMany({
      where: {
        instructorId: { startsWith: prefix },
      },
      select: { instructorId: true },
    }),
    tx.iAPAlsBlsInstructorRegistry.findMany({
      where: {
        NOT: { historicalAliases: { equals: null as unknown as Prisma.InputJsonValue } },
      },
      select: { historicalAliases: true },
    }),
    tx.iAPAlsBlsRegistryAuditLog.findMany({
      where: {
        OR: [
          { allocatedInstructorId: { startsWith: prefix } },
          { previousInstructorId: { startsWith: prefix } },
        ],
      },
      select: { allocatedInstructorId: true, previousInstructorId: true },
    }),
  ]);

  let maxSeq = 0;
  for (const r of activeMatches) {
    maxSeq = Math.max(maxSeq, parseSequenceFromId(r.instructorId, prefix));
  }
  for (const r of allWithAliases) {
    for (const hId of extractHistoricalIds(r.historicalAliases)) {
      maxSeq = Math.max(maxSeq, parseSequenceFromId(hId, prefix));
    }
  }
  for (const a of auditMatches) {
    maxSeq = Math.max(
      maxSeq,
      parseSequenceFromId(a.allocatedInstructorId, prefix),
      parseSequenceFromId(a.previousInstructorId, prefix)
    );
  }

  let candidateSeq = maxSeq + 1;
  while (true) {
    const candidateId = `${prefix}${String(candidateSeq).padStart(2, "0")}`;
    const existing = await tx.iAPAlsBlsInstructorRegistry.findUnique({
      where: { instructorId: candidateId },
      select: { id: true },
    });
    if (!existing) {
      return candidateId;
    }
    candidateSeq++;
  }
}

export function appendHistoricalAlias(
  existingJson: unknown,
  entry: {
    instructorId: string;
    category: string;
    status: string;
    retiredAt: string;
    reason: string;
  }
): Prisma.JsonValue {
  const prev = Array.isArray(existingJson) ? [...existingJson] : [];
  const alreadyPresent = prev.some(
    (item) =>
      typeof item === "object" &&
      item !== null &&
      (item as { instructorId?: string }).instructorId === entry.instructorId &&
      (item as { reason?: string }).reason === entry.reason
  );
  if (!alreadyPresent) {
    prev.push(entry);
  }
  return prev as Prisma.JsonValue;
}

export interface AdminRegistryFilterParams {
  search?: string;
  category?: string;
  zone?: string;
  statusGroup?: string; // ALL | finalized | pending | withheld | deferred
  pendingReason?: string; // ALL | zone_only | zone | state | year | category | duplicate | monitoring | profile
  page?: number;
  pageSize?: number;
}

export async function getAdminInstructorRegistryDashboard(
  filters: AdminRegistryFilterParams = {}
) {
  const [allRows, pendingChangeRequestsCount] = await Promise.all([
    defaultPrisma.iAPAlsBlsInstructorRegistry.findMany({
      orderBy: [{ updatedAt: "desc" }, { registryKey: "asc" }],
    }),
    defaultPrisma.iAPAlsBlsInstructorChangeRequest.count({
      where: { status: "PENDING_REVIEW" },
    }),
  ]);

  const summary = {
    totalRecords: allRows.length,
    finalizedLocked: allRows.filter((r) => r.idLocked).length,
    pendingProposed: allRows.filter(
      (r) =>
        !r.idLocked &&
        (r.idStatus === "Proposed credential" || r.idStatus === "Proposed tracking")
    ).length,
    withheld: allRows.filter((r) => !r.idLocked && r.idStatus === "Withheld").length,
    deferredIp: allRows.filter((r) => r.category === "IP").length,
    nominationLookupEligible: allRows.filter(
      (r) =>
        r.category === "ALS" &&
        r.idLocked &&
        r.nominationLookupEligible &&
        Boolean(r.normalizedEmail)
    ).length,
    generalLookupEligible: allRows.filter(
      (r) =>
        r.idLocked &&
        Boolean(r.instructorId) &&
        ["ALS", "BLS", "IM"].includes(r.category) &&
        Boolean(r.normalizedEmail)
    ).length,
    pendingChangeRequests: pendingChangeRequestsCount,
  };

  const categorySummary = REGISTRY_CATEGORIES.map((cat) => {
    const sub = allRows.filter((r) => r.category === cat);
    return {
      category: cat,
      total: sub.length,
      finalized: sub.filter((r) => r.idLocked).length,
      pending: sub.filter((r) => !r.idLocked && r.idStatus !== "Withheld").length,
      withheld: sub.filter((r) => !r.idLocked && r.idStatus === "Withheld").length,
    };
  });

  const zoneSummary = REGISTRY_ZONES.map((z) => {
    const sub = allRows.filter(
      (r) => toRegistryZone(r.idZone || r.currentZone) === z
    );
    return {
      zone: z,
      total: sub.length,
      alsFinalized: sub.filter((r) => r.category === "ALS" && r.idLocked).length,
      blsFinalized: sub.filter((r) => r.category === "BLS" && r.idLocked).length,
      imFinalized: sub.filter((r) => r.category === "IM" && r.idLocked).length,
      pendingOrWithheld: sub.filter((r) => !r.idLocked).length,
    };
  });

  const pendingBucketCounts: Record<PendingIssueBucket, number> = {
    zone_only: 0,
    zone: 0,
    state: 0,
    year: 0,
    category: 0,
    duplicate: 0,
    monitoring: 0,
    profile: 0,
  };

  const enriched = allRows.map((row) => {
    const buckets = classifyPendingBuckets(row);
    for (const b of buckets) {
      pendingBucketCounts[b]++;
    }
    const derivedZone = deriveExpectedZoneFromState(row.state);
    return {
      id: row.id,
      registryKey: row.registryKey,
      instructorId: row.instructorId,
      idStatus: row.idStatus,
      category: row.category,
      credentialTitle: row.credentialTitle,
      certificateName: row.certificateName,
      legacyName: row.legacyName,
      formName: row.formName,
      displayName: getDisplayName(row),
      currentDesignation: row.currentDesignation,
      institution: row.institution,
      state: row.state,
      district: row.district,
      currentZone: row.currentZone,
      idZone: row.idZone,
      derivedStateZone: derivedZone,
      idYear: row.idYear,
      credentialDate: row.credentialDate,
      datePrecision: row.datePrecision,
      yearBasis: row.yearBasis,
      reportedZone: row.reportedZone,
      email: row.normalizedEmail || row.rawEmail,
      mobile: row.mobile,
      idLocked: row.idLocked,
      nominationLookupEligible: row.nominationLookupEligible,
      reviewRequired: row.reviewRequired,
      reviewReason: row.reviewReason,
      approvalBasis: row.approvalBasis,
      idFinalizedOn: row.idFinalizedOn,
      legacyId: row.legacyId,
      historicalAliases: extractHistoricalIds(row.historicalAliases),
      profileUpdateRequired: row.profileUpdateRequired,
      profileUpdateFields: row.profileUpdateFields,
      pendingBuckets: buckets,
      userConfirmedAt: row.userConfirmedAt ? row.userConfirmedAt.toISOString() : null,
      updatedAt: row.updatedAt.toISOString(),
    };
  });

  const searchQ = (filters.search ?? "").trim().toLowerCase();
  const catFilter = (filters.category ?? "ALL").trim();
  const zoneFilter = (filters.zone ?? "ALL").trim();
  const statusGroup = (filters.statusGroup ?? "ALL").trim();
  const reasonFilter = (filters.pendingReason ?? "ALL").trim();

  const filtered = enriched.filter((item) => {
    if (catFilter !== "ALL" && item.category !== catFilter) return false;
    if (zoneFilter !== "ALL") {
      const z = toRegistryZone(item.idZone || item.currentZone);
      if (z !== zoneFilter) return false;
    }
    if (statusGroup === "finalized" && !item.idLocked) return false;
    if (
      statusGroup === "pending" &&
      (item.idLocked || item.idStatus === "Withheld" || item.category === "IP")
    ) {
      return false;
    }
    if (statusGroup === "withheld" && item.idStatus !== "Withheld") return false;
    if (statusGroup === "deferred" && item.category !== "IP") return false;
    if (
      reasonFilter !== "ALL" &&
      !item.pendingBuckets.includes(reasonFilter as PendingIssueBucket)
    ) {
      return false;
    }
    if (searchQ) {
      const hay = [
        item.displayName,
        item.certificateName,
        item.legacyName,
        item.formName,
        item.email,
        item.mobile,
        item.instructorId,
        item.registryKey,
        item.institution,
        item.state,
        ...item.historicalAliases,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!hay.includes(searchQ)) return false;
    }
    return true;
  });

  const page = Math.max(1, Number(filters.page || 1));
  const pageSize = Math.min(200, Math.max(10, Number(filters.pageSize || 50)));
  const start = (page - 1) * pageSize;

  return {
    summary,
    categorySummary,
    zoneSummary,
    pendingBucketCounts,
    totalFiltered: filtered.length,
    page,
    pageSize,
    records: filtered.slice(start, start + pageSize),
  };
}

export async function previewFastTrackZoneRecords() {
  const rows = await defaultPrisma.iAPAlsBlsInstructorRegistry.findMany({
    where: {
      idLocked: false,
      reviewReason: FAST_TRACK_ZONE_REVIEW_REASON,
    },
    orderBy: [{ category: "asc" }, { registryKey: "asc" }],
  });

  return rows.map((r) => {
    const derivedZone = deriveExpectedZoneFromState(r.state);
    const validProposal =
      derivedZone &&
      r.idYear &&
      ["ALS", "BLS", "IM"].includes(r.category) &&
      isValidProposedIdForTarget({
        proposedId: r.instructorId,
        category: r.category as RegistryCategory,
        zone: derivedZone,
        year: r.idYear,
      });

    return {
      id: r.id,
      registryKey: r.registryKey,
      displayName: getDisplayName(r),
      category: r.category,
      idStatus: r.idStatus,
      state: r.state,
      reportedZone: r.reportedZone || r.currentZone,
      approvedZone: derivedZone,
      idYear: r.idYear,
      proposedInstructorId: r.instructorId,
      email: r.normalizedEmail,
      allocationPlan: !derivedZone || !r.idYear
        ? "MISSING_STATE_OR_YEAR"
        : r.category === "IP"
        ? "DEFERRED_IP_SKIP"
        : validProposal
        ? "KEEP_PROPOSED"
        : "REALLOCATE_IN_DERIVED_ZONE",
    };
  });
}

export async function finalizeRegistryRecordInTx(
  tx: Prisma.TransactionClient,
  params: {
    id: string;
    adminPrincipal: string;
    confirmedZone?: RegistryZone;
    confirmedYear?: number;
    confirmedCategory?: RegistryCategory;
    actionType: string;
    note?: string;
  }
) {
  const row = await tx.iAPAlsBlsInstructorRegistry.findUnique({
    where: { id: params.id },
  });
  if (!row) {
    throw new Error("NOT_FOUND");
  }
  if (row.idLocked) {
    return {
      id: row.id,
      registryKey: row.registryKey,
      outcome: "SKIPPED_ALREADY_LOCKED" as const,
      instructorId: row.instructorId,
    };
  }

  const targetCategory = (params.confirmedCategory || row.category) as RegistryCategory;
  if (targetCategory === "IP") {
    throw new Error("IP_DEFERRED_CANNOT_FINALIZE");
  }

  const targetZone =
    params.confirmedZone ||
    deriveExpectedZoneFromState(row.state) ||
    toRegistryZone(row.idZone || row.currentZone);
  const targetYear = params.confirmedYear || row.idYear;

  if (!targetZone || !targetYear || targetYear < 1980 || targetYear > new Date().getFullYear()) {
    throw new Error("MISSING_VALID_ZONE_OR_YEAR");
  }

  let finalId = row.instructorId;
  let allocatedNew = false;
  let aliases = row.historicalAliases;

  const canKeep = isValidProposedIdForTarget({
    proposedId: row.instructorId,
    category: targetCategory,
    zone: targetZone,
    year: targetYear,
  });

  if (canKeep && row.instructorId) {
    const conflict = await tx.iAPAlsBlsInstructorRegistry.findFirst({
      where: {
        instructorId: row.instructorId,
        id: { not: row.id },
      },
      select: { id: true },
    });
    if (conflict) {
      aliases = appendHistoricalAlias(aliases, {
        instructorId: row.instructorId,
        category: row.category,
        status: row.idStatus,
        retiredAt: new Date().toISOString(),
        reason: "Proposed ID conflicted; allocated next unique sequence",
      });
      finalId = await allocateNextInstructorIdInTx(tx, {
        category: targetCategory,
        zone: targetZone,
        year: targetYear,
      });
      allocatedNew = true;
    }
  } else {
    if (row.instructorId) {
      aliases = appendHistoricalAlias(aliases, {
        instructorId: row.instructorId,
        category: row.category,
        status: row.idStatus,
        retiredAt: new Date().toISOString(),
        reason: `Proposed code superseded on ${targetZone}/${targetYear} finalization`,
      });
    }
    finalId = await allocateNextInstructorIdInTx(tx, {
      category: targetCategory,
      zone: targetZone,
      year: targetYear,
    });
    allocatedNew = true;
  }

  const nextStatus =
    targetCategory === "IM" ? "Finalized tracking" : "Finalized credential";
  const nextTitle = CREDENTIAL_TITLE_BY_CATEGORY[targetCategory];
  const finalizedIso = new Date().toISOString().split("T")[0];
  const nominationEligible =
    targetCategory === "ALS" && Boolean(row.normalizedEmail);

  const updated = await tx.iAPAlsBlsInstructorRegistry.update({
    where: { id: row.id },
    data: {
      instructorId: finalId,
      category: targetCategory,
      idStatus: nextStatus,
      credentialTitle: nextTitle,
      currentZone: targetZone,
      idZone: targetZone,
      idYear: targetYear,
      idLocked: true,
      idFinalizedOn: finalizedIso,
      approvalBasis: params.note?.trim() || params.actionType,
      reviewRequired: false,
      reviewDecision: "APPROVED",
      nominationLookupEligible: nominationEligible,
      historicalAliases: aliases ? (aliases as Prisma.InputJsonValue) : undefined,
    },
  });

  await tx.iAPAlsBlsRegistryAuditLog.create({
    data: {
      registryId: row.id,
      registryKey: row.registryKey,
      actionType: allocatedNew ? "ID_ALLOCATED" : params.actionType,
      previousStatus: row.idStatus,
      newStatus: nextStatus,
      previousCategory: row.category,
      newCategory: targetCategory,
      previousInstructorId: row.instructorId,
      allocatedInstructorId: finalId,
      allocatedZone: targetZone,
      allocatedYear: targetYear,
      note:
        params.note?.trim() ||
        (allocatedNew
          ? `Finalized with new sequence ${finalId}`
          : `Finalized existing proposed ID ${finalId}`),
      adminPrincipal: params.adminPrincipal,
    },
  });

  return {
    id: updated.id,
    registryKey: updated.registryKey,
    outcome: allocatedNew ? ("ALLOCATED_NEW" as const) : ("FINALIZED_EXISTING" as const),
    instructorId: updated.instructorId,
  };
}

export async function promoteImToAls(params: {
  id: string;
  alsQualificationYear: number;
  alsEffectiveDate?: string;
  state?: string;
  zone?: RegistryZone;
  monitoringVerificationNote: string;
  adminPrincipal: string;
}) {
  return defaultPrisma.$transaction(async (tx) => {
    const existing = await tx.iAPAlsBlsInstructorRegistry.findUnique({
      where: { id: params.id },
    });
    if (!existing) throw new Error("NOT_FOUND");
    if (existing.category !== "IM") {
      throw new Error("ONLY_IM_ELIGIBLE_FOR_PROMOTION");
    }

    const nextState = params.state?.trim() || existing.state;
    const targetZone =
      params.zone ||
      deriveExpectedZoneFromState(nextState) ||
      toRegistryZone(existing.idZone || existing.currentZone);
    if (!targetZone) {
      throw new Error("MISSING_VALID_ZONE_FOR_PROMOTION");
    }

    const newAlsId = await allocateNextInstructorIdInTx(tx, {
      category: "ALS",
      zone: targetZone,
      year: params.alsQualificationYear,
    });

    const retiredAt = new Date().toISOString();
    let updatedAliases = existing.historicalAliases;
    if (existing.instructorId) {
      updatedAliases = appendHistoricalAlias(updatedAliases, {
        instructorId: existing.instructorId,
        category: "IM",
        status: existing.idStatus,
        retiredAt,
        reason: "Promoted from IM to ALS Instructor",
      });
    }

    const finalizedIso = retiredAt.split("T")[0];
    const nominationEligible = Boolean(existing.normalizedEmail);

    const updated = await tx.iAPAlsBlsInstructorRegistry.update({
      where: { id: existing.id },
      data: {
        category: "ALS",
        idStatus: "Finalized credential",
        credentialTitle: CREDENTIAL_TITLE_BY_CATEGORY.ALS,
        instructorId: newAlsId,
        legacyId: existing.instructorId || existing.legacyId,
        state: nextState,
        currentZone: targetZone,
        idZone: targetZone,
        idYear: params.alsQualificationYear,
        credentialDate:
          params.alsEffectiveDate?.trim() || existing.credentialDate || String(params.alsQualificationYear),
        datePrecision: params.alsEffectiveDate?.trim() ? "exact" : "year",
        yearBasis: "Verified IM-to-ALS monitoring completion",
        idLocked: true,
        idFinalizedOn: finalizedIso,
        reviewRequired: false,
        reviewDecision: "PROMOTED_IM_TO_ALS",
        approvalBasis: params.monitoringVerificationNote.trim(),
        nominationLookupEligible: nominationEligible,
        historicalAliases: updatedAliases ? (updatedAliases as Prisma.InputJsonValue) : undefined,
      },
    });

    await tx.iAPAlsBlsRegistryAuditLog.create({
      data: {
        registryId: existing.id,
        registryKey: existing.registryKey,
        actionType: "IM_TO_ALS_PROMOTION",
        previousStatus: existing.idStatus,
        newStatus: "Finalized credential",
        previousCategory: "IM",
        newCategory: "ALS",
        previousInstructorId: existing.instructorId,
        allocatedInstructorId: newAlsId,
        allocatedZone: targetZone,
        allocatedYear: params.alsQualificationYear,
        note: params.monitoringVerificationNote.trim(),
        metadata: {
          alsEffectiveDate: params.alsEffectiveDate?.trim() || null,
          preservedPreviousImId: existing.instructorId,
        },
        adminPrincipal: params.adminPrincipal,
      },
    });

    return updated;
  });
}

export async function reviewInstructorChangeRequest(params: {
  requestId: string;
  decision: "APPROVE" | "REJECT";
  adminNote?: string;
  adminPrincipal: string;
  confirmLockedAllocation?: boolean;
  lockedCategory?: RegistryCategory;
  lockedZone?: RegistryZone;
  lockedYear?: number;
}) {
  return defaultPrisma.$transaction(async (tx) => {
    const reqRow = await tx.iAPAlsBlsInstructorChangeRequest.findUnique({
      where: { id: params.requestId },
      include: { registry: true },
    });
    if (!reqRow) throw new Error("NOT_FOUND");
    if (reqRow.status !== "PENDING_REVIEW") {
      throw new Error("REQUEST_ALREADY_REVIEWED");
    }

    if (params.decision === "REJECT") {
      const rejected = await tx.iAPAlsBlsInstructorChangeRequest.update({
        where: { id: reqRow.id },
        data: {
          status: "REJECTED",
          adminNote: params.adminNote?.trim() || null,
          reviewedBy: params.adminPrincipal,
          reviewedAt: new Date(),
        },
      });
      await tx.iAPAlsBlsRegistryAuditLog.create({
        data: {
          registryId: reqRow.registryId,
          registryKey: reqRow.registryKey,
          actionType: "CORRECTION_REJECTED",
          note: params.adminNote?.trim() || `Rejected ${reqRow.requestType}`,
          adminPrincipal: params.adminPrincipal,
        },
      });
      return rejected;
    }

    const updates = (reqRow.proposedUpdates || {}) as Record<string, unknown>;
    const reg = reqRow.registry;
    const confirmedFields = new Set<string>(
      Array.isArray(reg.userConfirmedFields)
        ? reg.userConfirmedFields.map((x) => String(x))
        : []
    );

    const dataPatch: Prisma.IAPAlsBlsInstructorRegistryUpdateInput = {
      userConfirmedAt: new Date(),
      profileUpdateRequired: false,
    };

    const strOrNull = (v: unknown): string | null | undefined => {
      if (typeof v !== "string") return undefined;
      const t = v.trim();
      return t === "" ? null : t;
    };

    const nextCertName = strOrNull(updates.certificateName);
    if (nextCertName !== undefined) {
      dataPatch.certificateName = nextCertName;
      confirmedFields.add("certificateName");
    }
    const nextMobile = strOrNull(updates.mobile);
    if (nextMobile !== undefined) {
      dataPatch.mobile = nextMobile;
      confirmedFields.add("mobile");
    }
    const nextDesig = strOrNull(updates.currentDesignation);
    if (nextDesig !== undefined) {
      dataPatch.currentDesignation = nextDesig;
      confirmedFields.add("currentDesignation");
    }
    const nextInst = strOrNull(updates.institution);
    if (nextInst !== undefined) {
      dataPatch.institution = nextInst;
      confirmedFields.add("institution");
    }
    const nextDist = strOrNull(updates.district);
    if (nextDist !== undefined) {
      dataPatch.district = nextDist;
      confirmedFields.add("district");
    }
    const nextState = strOrNull(updates.state);
    if (nextState !== undefined) {
      dataPatch.state = nextState;
      confirmedFields.add("state");
      const derived = deriveExpectedZoneFromState(nextState);
      if (derived) {
        dataPatch.currentZone = derived;
        confirmedFields.add("currentZone");
      }
    }

    if (typeof updates.blsQualificationYear === "number") {
      dataPatch.idYear = updates.blsQualificationYear;
      confirmedFields.add("idYear");
    }
    if (typeof updates.alsCourseYear === "number" && !reg.idLocked) {
      dataPatch.idYear = updates.alsCourseYear;
    }

    dataPatch.userConfirmedFields = Array.from(confirmedFields);

    await tx.iAPAlsBlsInstructorRegistry.update({
      where: { id: reg.id },
      data: dataPatch,
    });

    if (params.confirmLockedAllocation && !reg.idLocked) {
      await finalizeRegistryRecordInTx(tx, {
        id: reg.id,
        adminPrincipal: params.adminPrincipal,
        confirmedCategory: params.lockedCategory,
        confirmedZone: params.lockedZone,
        confirmedYear: params.lockedYear,
        actionType: "CORRECTION_APPROVED",
        note: params.adminNote?.trim() || `Approved ${reqRow.requestType} and finalized ID`,
      });
    } else {
      await tx.iAPAlsBlsRegistryAuditLog.create({
        data: {
          registryId: reg.id,
          registryKey: reg.registryKey,
          actionType: "CORRECTION_APPROVED",
          note:
            params.adminNote?.trim() ||
            `Approved instructor ${reqRow.requestType} updates`,
          metadata: updates as Prisma.InputJsonValue,
          adminPrincipal: params.adminPrincipal,
        },
      });
    }

    return tx.iAPAlsBlsInstructorChangeRequest.update({
      where: { id: reqRow.id },
      data: {
        status: "APPROVED",
        adminNote: params.adminNote?.trim() || null,
        reviewedBy: params.adminPrincipal,
        reviewedAt: new Date(),
      },
    });
  });
}

export function escapeCsvCell(val: unknown): string {
  if (val === null || val === undefined) return '""';
  let str = String(val);
  if (/^[\s]*[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function mapRegistryRowForExport(
  r: Awaited<ReturnType<typeof defaultPrisma.iAPAlsBlsInstructorRegistry.findMany>>[number]
) {
  return {
    "Registry Key": r.registryKey,
    "Instructor ID": r.instructorId || "",
    "ID Status": r.idStatus,
    "ID Locked": r.idLocked ? "Yes" : "No",
    "Category": r.category,
    "Credential Title": r.credentialTitle || "",
    "Certificate Name": r.certificateName || "",
    "Legacy Name": r.legacyName || "",
    "Form Name": r.formName || "",
    "Designation": r.currentDesignation || "",
    "Institution": r.institution || "",
    "District": r.district || "",
    "State": r.state || "",
    "Current Zone": r.currentZone || "",
    "ID Zone": r.idZone || "",
    "ID Year": r.idYear ?? "",
    "Credential Date": r.credentialDate || "",
    "Date Precision": r.datePrecision || "",
    "Email (Normalized)": r.normalizedEmail || "",
    "Mobile": r.mobile || "",
    "Nomination Lookup Eligible": r.nominationLookupEligible ? "Yes" : "No",
    "Legacy ID": r.legacyId || "",
    "Historical Aliases": extractHistoricalIds(r.historicalAliases).join("; "),
    "Review Required": r.reviewRequired ? "Yes" : "No",
    "Review Reason": r.reviewReason || "",
    "Approval Basis": r.approvalBasis || "",
    "Finalized On": r.idFinalizedOn || "",
    "Source Snapshot": r.sourceSnapshotLabel || "",
    "Legacy Source": r.legacySource || "",
    "User Confirmed At": r.userConfirmedAt ? r.userConfirmedAt.toISOString() : "",
  };
}

export async function generateRegistryBackupWorkbookBuffer(): Promise<Buffer> {
  const [rows, auditLogs, changeRequests] = await Promise.all([
    defaultPrisma.iAPAlsBlsInstructorRegistry.findMany({
      orderBy: [{ category: "asc" }, { registryKey: "asc" }],
    }),
    defaultPrisma.iAPAlsBlsRegistryAuditLog.findMany({
      orderBy: { createdAt: "desc" },
    }),
    defaultPrisma.iAPAlsBlsInstructorChangeRequest.findMany({
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const wb = XLSX.utils.book_new();
  const addTab = (name: string, data: Record<string, unknown>[]) => {
    const safeData = data.length > 0 ? data : [{ Notice: "No records" }];
    const ws = XLSX.utils.json_to_sheet(safeData);
    XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
  };

  addTab("National Master Register", rows.map(mapRegistryRowForExport));
  for (const cat of REGISTRY_CATEGORIES) {
    addTab(
      `${cat} Register`,
      rows.filter((r) => r.category === cat).map(mapRegistryRowForExport)
    );
  }
  for (const z of REGISTRY_ZONES) {
    addTab(
      `${z} Zone`,
      rows
        .filter((r) => toRegistryZone(r.idZone || r.currentZone) === z)
        .map(mapRegistryRowForExport)
    );
  }
  addTab(
    "Pending & Withheld",
    rows.filter((r) => !r.idLocked).map(mapRegistryRowForExport)
  );
  addTab(
    "Correction Requests",
    changeRequests.map((req) => ({
      "Request ID": req.id,
      "Registry Key": req.registryKey,
      "Submitted By": req.submittedByEmail,
      "Type": req.requestType,
      "Status": req.status,
      "Proposed Updates JSON": JSON.stringify(req.proposedUpdates),
      "Evidence Note": req.evidenceNote || "",
      "Admin Note": req.adminNote || "",
      "Reviewed By": req.reviewedBy || "",
      "Reviewed At": req.reviewedAt ? req.reviewedAt.toISOString() : "",
      "Created At": req.createdAt.toISOString(),
    }))
  );
  addTab(
    "ID Allocation & Audit",
    auditLogs.map((a) => ({
      "Audit ID": a.id,
      "Timestamp (UTC)": a.createdAt.toISOString(),
      "Registry Key": a.registryKey,
      "Action": a.actionType,
      "Previous Category": a.previousCategory || "",
      "New Category": a.newCategory || "",
      "Previous Status": a.previousStatus || "",
      "New Status": a.newStatus || "",
      "Previous ID": a.previousInstructorId || "",
      "Allocated ID": a.allocatedInstructorId || "",
      "Allocated Zone": a.allocatedZone || "",
      "Allocated Year": a.allocatedYear ?? "",
      "Admin Principal": a.adminPrincipal,
      "Note": a.note || "",
    }))
  );

  return Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}

export async function generateRegistryCsvString(
  type: "master" | "pending" | "audit" = "master"
): Promise<string> {
  if (type === "audit") {
    const logs = await defaultPrisma.iAPAlsBlsRegistryAuditLog.findMany({
      orderBy: { createdAt: "desc" },
    });
    const headers = [
      "Audit ID",
      "Timestamp (UTC)",
      "Registry Key",
      "Action Type",
      "Previous Category",
      "New Category",
      "Previous Status",
      "New Status",
      "Previous ID",
      "Allocated ID",
      "Allocated Zone",
      "Allocated Year",
      "Admin Principal",
      "Note",
    ];
    const lines = [headers.map(escapeCsvCell).join(",")];
    for (const a of logs) {
      lines.push(
        [
          a.id,
          a.createdAt.toISOString(),
          a.registryKey,
          a.actionType,
          a.previousCategory || "",
          a.newCategory || "",
          a.previousStatus || "",
          a.newStatus || "",
          a.previousInstructorId || "",
          a.allocatedInstructorId || "",
          a.allocatedZone || "",
          a.allocatedYear ?? "",
          a.adminPrincipal,
          a.note || "",
        ]
          .map(escapeCsvCell)
          .join(",")
      );
    }
    return "\uFEFF" + lines.join("\r\n");
  }

  const rows = await defaultPrisma.iAPAlsBlsInstructorRegistry.findMany({
    where: type === "pending" ? { idLocked: false } : undefined,
    orderBy: [{ category: "asc" }, { registryKey: "asc" }],
  });

  const mapped = rows.map(mapRegistryRowForExport);
  if (mapped.length === 0) {
    return "\uFEFF\"Registry Key\"\r\n";
  }
  const headers = Object.keys(mapped[0]);
  const lines = [headers.map(escapeCsvCell).join(",")];
  for (const row of mapped) {
    lines.push(
      headers
        .map((h) => escapeCsvCell((row as Record<string, unknown>)[h]))
        .join(",")
    );
  }
  return "\uFEFF" + lines.join("\r\n");
}
