import crypto from "crypto";
import type { PrismaClient, Prisma } from "../generated/prisma/client";
import { prisma as defaultPrisma } from "../prisma";

export const EXPECTED_MASTER_SNAPSHOT_COUNTS = {
  totalRows: 767,
  lockedIds: 541,
  lockedAls: 483,
  lookupEligible: 478,
} as const;

export interface ParsedRegistryCsvRow {
  registryKey: string;
  instructorId: string | null;
  idStatus: string;
  category: string;
  credentialTitle: string | null;
  certificateName: string | null;
  legacyName: string | null;
  formName: string | null;
  currentDesignation: string | null;
  institution: string | null;
  state: string | null;
  district: string | null;
  currentZone: string | null;
  idZone: string | null;
  idYear: number | null;
  credentialDate: string | null;
  datePrecision: string | null;
  yearBasis: string | null;
  reportedDate: string | null;
  reportedZone: string | null;
  reportedCategory: string | null;
  normalizedEmail: string | null;
  rawEmail: string | null;
  mobile: string | null;
  addressPrivate: string | null;
  officeBearerRole: string | null;
  centreDetails: string | null;
  photoUrl: string | null;
  verificationKey: string | null;
  credentialRelease: string | null;
  publicSearchStatus: string | null;
  reviewRequired: boolean;
  reviewReason: string | null;
  matchMethod: string | null;
  legacyId: string | null;
  sourceResponseRows: string | null;
  lastResponseAt: string | null;
  legacySource: string | null;
  reviewDecision: string | null;
  reviewCorrection: string | null;
  idLocked: boolean;
  approvalBasis: string | null;
  idFinalizedOn: string | null;
  nominationLookupEligible: boolean;
  profileUpdateRequired: boolean;
  profileUpdateFields: string | null;
}

export interface ParsedLookupCrossCheckRow {
  emailNormalized: string;
  instructorId: string;
  qualificationYear: number;
  registryKey: string;
}

export interface RegistryImportConflict {
  registryKey: string;
  reason: string;
  field?: string;
}

export interface RegistryImportReport {
  sourceSha256: string;
  masterRowsParsed: number;
  lockedIdsParsed: number;
  lockedAlsParsed: number;
  lookupEligibleParsed: number;
  lookupCrossCheckRows: number;
  created: number;
  updated: number;
  unchanged: number;
  dbTotalAfter: number;
  dbLockedIdsAfter: number;
  dbLockedAlsAfter: number;
  dbLookupEligibleAfter: number;
}

export class RegistryImportValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RegistryImportValidationError";
  }
}

export class RegistryImportConflictError extends Error {
  conflicts: RegistryImportConflict[];
  constructor(message: string, conflicts: RegistryImportConflict[]) {
    super(message);
    this.name = "RegistryImportConflictError";
    this.conflicts = conflicts;
  }
}

function parseCsvRecords(csvText: string): Record<string, string>[] {
  const clean = csvText.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let val = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        val += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        val += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(val);
        val = "";
      } else if (ch === "\r" && next === "\n") {
        row.push(val);
        rows.push(row);
        row = [];
        val = "";
        i++;
      } else if (ch === "\n") {
        row.push(val);
        rows.push(row);
        row = [];
        val = "";
      } else {
        val += ch;
      }
    }
  }

  if (val.length > 0 || row.length > 0) {
    row.push(val);
    rows.push(row);
  }

  if (rows.length < 2) {
    throw new RegistryImportValidationError("CSV contains no data rows.");
  }

  const headers = rows[0].map((h) => h.trim());
  const out: Record<string, string>[] = [];

  for (const r of rows.slice(1)) {
    if (!r.some((c) => c.trim() !== "")) continue;
    const obj: Record<string, string> = {};
    for (let i = 0; i < headers.length; i++) {
      obj[headers[i]] = (r[i] ?? "").trim();
    }
    out.push(obj);
  }

  return out;
}

function nullable(v: string | undefined): string | null {
  const s = (v ?? "").trim();
  return s === "" ? null : s;
}

function parseBoolYesNo(v: string | undefined, field: string, registryKey: string): boolean {
  const norm = (v ?? "").trim().toLowerCase();
  if (norm === "yes" || norm === "true") return true;
  if (norm === "no" || norm === "false" || norm === "") return false;
  throw new RegistryImportValidationError(
    `Invalid boolean value for ${field} on registry_key=${registryKey}`
  );
}

function parseOptionalYear(v: string | undefined, registryKey: string): number | null {
  const s = (v ?? "").trim();
  if (!s) return null;
  if (!/^\d{4}$/.test(s)) {
    throw new RegistryImportValidationError(
      `Invalid id_year format on registry_key=${registryKey}`
    );
  }
  const n = Number(s);
  if (n < 1970 || n > 2099) {
    throw new RegistryImportValidationError(
      `Out-of-range id_year on registry_key=${registryKey}`
    );
  }
  return n;
}

export function normalizeRegistryEmail(email: string | null | undefined): string | null {
  const trimmed = (email ?? "").trim().toLowerCase();
  return trimmed === "" ? null : trimmed;
}

export function parseMasterRegistryCsv(csvText: string): ParsedRegistryCsvRow[] {
  const rawRows = parseCsvRecords(csvText);
  const parsed: ParsedRegistryCsvRow[] = [];

  const seenKeys = new Set<string>();
  const seenEmails = new Set<string>();
  const seenIds = new Set<string>();
  const seenVerificationKeys = new Set<string>();

  for (const r of rawRows) {
    const registryKey = (r.registry_key ?? "").trim();
    if (!registryKey) {
      throw new RegistryImportValidationError("Encountered row with empty registry_key.");
    }
    if (seenKeys.has(registryKey)) {
      throw new RegistryImportValidationError(`Duplicate registry_key detected: ${registryKey}`);
    }
    seenKeys.add(registryKey);

    const rawEmail = nullable(r.email);
    const normalizedEmail = normalizeRegistryEmail(rawEmail);
    if (normalizedEmail) {
      if (seenEmails.has(normalizedEmail)) {
        throw new RegistryImportValidationError(
          `Duplicate non-empty normalized email detected for registry_key=${registryKey}`
        );
      }
      seenEmails.add(normalizedEmail);
    }

    const instructorId = nullable(r.instructor_id);
    if (instructorId) {
      if (seenIds.has(instructorId)) {
        throw new RegistryImportValidationError(
          `Duplicate non-empty instructor_id detected: ${instructorId}`
        );
      }
      seenIds.add(instructorId);
    }

    const verificationKey = nullable(r.verification_key);
    if (verificationKey) {
      if (seenVerificationKeys.has(verificationKey)) {
        throw new RegistryImportValidationError(
          `Duplicate non-empty verification_key detected on registry_key=${registryKey}`
        );
      }
      seenVerificationKeys.add(verificationKey);
    }

    const idStatus = (r.id_status ?? "").trim();
    const category = (r.category ?? "").trim();
    if (!idStatus || !category) {
      throw new RegistryImportValidationError(
        `Missing id_status or category on registry_key=${registryKey}`
      );
    }

    const idLocked = parseBoolYesNo(r.id_locked, "id_locked", registryKey);
    const nominationLookupEligible = parseBoolYesNo(
      r.nomination_lookup_eligible,
      "nomination_lookup_eligible",
      registryKey
    );
    const idYear = parseOptionalYear(r.id_year, registryKey);

    if (nominationLookupEligible) {
      if (category !== "ALS" || !idLocked || !instructorId || !idYear || !normalizedEmail) {
        throw new RegistryImportValidationError(
          `Row marked nomination_lookup_eligible=Yes failed eligibility invariant: registry_key=${registryKey}`
        );
      }
    }

    parsed.push({
      registryKey,
      instructorId,
      idStatus,
      category,
      credentialTitle: nullable(r.credential_title),
      certificateName: nullable(r.certificate_name),
      legacyName: nullable(r.legacy_name),
      formName: nullable(r.form_name),
      currentDesignation: nullable(r.current_designation),
      institution: nullable(r.institution),
      state: nullable(r.state),
      district: nullable(r.district),
      currentZone: nullable(r.current_zone),
      idZone: nullable(r.id_zone),
      idYear,
      credentialDate: nullable(r.credential_date),
      datePrecision: nullable(r.date_precision),
      yearBasis: nullable(r.year_basis),
      reportedDate: nullable(r.reported_date),
      reportedZone: nullable(r.reported_zone),
      reportedCategory: nullable(r.reported_category),
      normalizedEmail,
      rawEmail,
      mobile: nullable(r.mobile),
      addressPrivate: nullable(r.address_private),
      officeBearerRole: nullable(r.office_bearer_role),
      centreDetails: nullable(r.centre_details),
      photoUrl: nullable(r.photo_url),
      verificationKey,
      credentialRelease: nullable(r.credential_release),
      publicSearchStatus: nullable(r.public_search_status),
      reviewRequired: parseBoolYesNo(r.review_required, "review_required", registryKey),
      reviewReason: nullable(r.review_reason),
      matchMethod: nullable(r.match_method),
      legacyId: nullable(r.legacy_id),
      sourceResponseRows: nullable(r.source_response_rows),
      lastResponseAt: nullable(r.last_response_at),
      legacySource: nullable(r.legacy_source),
      reviewDecision: nullable(r.review_decision),
      reviewCorrection: nullable(r.review_correction),
      idLocked,
      approvalBasis: nullable(r.approval_basis),
      idFinalizedOn: nullable(r.id_finalized_on),
      nominationLookupEligible,
      profileUpdateRequired: parseBoolYesNo(
        r.profile_update_required,
        "profile_update_required",
        registryKey
      ),
      profileUpdateFields: nullable(r.profile_update_fields),
    });
  }

  return parsed;
}

export function parseLookupCrossCheckCsv(csvText: string): ParsedLookupCrossCheckRow[] {
  const rawRows = parseCsvRecords(csvText);
  return rawRows.map((r) => {
    const emailNormalized = normalizeRegistryEmail(r.email_normalized);
    const instructorId = (r.instructor_id ?? "").trim();
    const qualificationYear = Number((r.qualification_year ?? "").trim());
    const registryKey = (r.registry_key ?? "").trim();

    if (
      !emailNormalized ||
      !instructorId ||
      !Number.isInteger(qualificationYear) ||
      !registryKey
    ) {
      throw new RegistryImportValidationError(
        `Invalid lookup CSV row for registry_key=${registryKey || "(missing)"}`
      );
    }

    return { emailNormalized, instructorId, qualificationYear, registryKey };
  });
}

function buildRowData(
  row: ParsedRegistryCsvRow,
  sourceSnapshotLabel: string
): Prisma.IAPAlsBlsInstructorRegistryCreateInput {
  return {
    registryKey: row.registryKey,
    instructorId: row.instructorId,
    idStatus: row.idStatus,
    category: row.category,
    credentialTitle: row.credentialTitle,
    certificateName: row.certificateName,
    legacyName: row.legacyName,
    formName: row.formName,
    currentDesignation: row.currentDesignation,
    institution: row.institution,
    state: row.state,
    district: row.district,
    currentZone: row.currentZone,
    idZone: row.idZone,
    idYear: row.idYear,
    credentialDate: row.credentialDate,
    datePrecision: row.datePrecision,
    yearBasis: row.yearBasis,
    reportedDate: row.reportedDate,
    reportedZone: row.reportedZone,
    reportedCategory: row.reportedCategory,
    normalizedEmail: row.normalizedEmail,
    rawEmail: row.rawEmail,
    mobile: row.mobile,
    addressPrivate: row.addressPrivate,
    officeBearerRole: row.officeBearerRole,
    centreDetails: row.centreDetails,
    photoUrl: row.photoUrl,
    verificationKey: row.verificationKey,
    credentialRelease: row.credentialRelease,
    publicSearchStatus: row.publicSearchStatus,
    reviewRequired: row.reviewRequired,
    reviewReason: row.reviewReason,
    matchMethod: row.matchMethod,
    legacyId: row.legacyId,
    sourceResponseRows: row.sourceResponseRows,
    lastResponseAt: row.lastResponseAt,
    legacySource: row.legacySource,
    reviewDecision: row.reviewDecision,
    reviewCorrection: row.reviewCorrection,
    idLocked: row.idLocked,
    approvalBasis: row.approvalBasis,
    idFinalizedOn: row.idFinalizedOn,
    nominationLookupEligible: row.nominationLookupEligible,
    profileUpdateRequired: row.profileUpdateRequired,
    profileUpdateFields: row.profileUpdateFields,
    sourceSnapshotLabel,
  };
}

const MUTABLE_REGISTRY_FIELDS: Array<keyof ParsedRegistryCsvRow> = [
  "instructorId",
  "idStatus",
  "category",
  "credentialTitle",
  "certificateName",
  "legacyName",
  "formName",
  "currentDesignation",
  "institution",
  "state",
  "district",
  "currentZone",
  "idZone",
  "idYear",
  "credentialDate",
  "datePrecision",
  "yearBasis",
  "reportedDate",
  "reportedZone",
  "reportedCategory",
  "normalizedEmail",
  "rawEmail",
  "mobile",
  "addressPrivate",
  "officeBearerRole",
  "centreDetails",
  "photoUrl",
  "verificationKey",
  "credentialRelease",
  "publicSearchStatus",
  "reviewRequired",
  "reviewReason",
  "matchMethod",
  "legacyId",
  "sourceResponseRows",
  "lastResponseAt",
  "legacySource",
  "reviewDecision",
  "reviewCorrection",
  "idLocked",
  "approvalBasis",
  "idFinalizedOn",
  "nominationLookupEligible",
  "profileUpdateRequired",
  "profileUpdateFields",
];

export async function importInstructorRegistryFromCsvText(params: {
  masterCsvText: string;
  lookupCsvText?: string;
  prismaClient?: PrismaClient;
  sourceSnapshotLabel?: string;
  enforceExpectedSnapshotCounts?: boolean;
}): Promise<RegistryImportReport> {
  const db = params.prismaClient || defaultPrisma;
  const sourceSnapshotLabel =
    params.sourceSnapshotLabel || "IAP_Instructor_Registry_Import_2026_PRIVATE";
  const enforceSnapshot = params.enforceExpectedSnapshotCounts !== false;

  const sourceSha256 = crypto
    .createHash("sha256")
    .update(params.masterCsvText)
    .digest("hex");

  const masterRows = parseMasterRegistryCsv(params.masterCsvText);
  const lockedIdsParsed = masterRows.filter((r) => r.idLocked).length;
  const lockedAlsParsed = masterRows.filter(
    (r) => r.category === "ALS" && r.idLocked
  ).length;
  const eligibleRows = masterRows.filter(
    (r) => r.category === "ALS" && r.idLocked && r.nominationLookupEligible
  );

  if (enforceSnapshot) {
    if (masterRows.length !== EXPECTED_MASTER_SNAPSHOT_COUNTS.totalRows) {
      throw new RegistryImportValidationError(
        `Unexpected master row count: expected ${EXPECTED_MASTER_SNAPSHOT_COUNTS.totalRows}, got ${masterRows.length}`
      );
    }
    if (lockedIdsParsed !== EXPECTED_MASTER_SNAPSHOT_COUNTS.lockedIds) {
      throw new RegistryImportValidationError(
        `Unexpected locked ID count: expected ${EXPECTED_MASTER_SNAPSHOT_COUNTS.lockedIds}, got ${lockedIdsParsed}`
      );
    }
    if (lockedAlsParsed !== EXPECTED_MASTER_SNAPSHOT_COUNTS.lockedAls) {
      throw new RegistryImportValidationError(
        `Unexpected locked ALS count: expected ${EXPECTED_MASTER_SNAPSHOT_COUNTS.lockedAls}, got ${lockedAlsParsed}`
      );
    }
    if (eligibleRows.length !== EXPECTED_MASTER_SNAPSHOT_COUNTS.lookupEligible) {
      throw new RegistryImportValidationError(
        `Unexpected lookup-eligible ALS count: expected ${EXPECTED_MASTER_SNAPSHOT_COUNTS.lookupEligible}, got ${eligibleRows.length}`
      );
    }
  }

  let lookupCrossCheckRows = 0;
  if (params.lookupCsvText) {
    const lookupRows = parseLookupCrossCheckCsv(params.lookupCsvText);
    lookupCrossCheckRows = lookupRows.length;
    const eligibleByKey = new Map(eligibleRows.map((r) => [r.registryKey, r]));

    if (lookupRows.length !== eligibleRows.length) {
      throw new RegistryImportValidationError(
        `Lookup subset count (${lookupRows.length}) does not match eligible master ALS count (${eligibleRows.length}).`
      );
    }

    for (const lr of lookupRows) {
      const m = eligibleByKey.get(lr.registryKey);
      if (
        !m ||
        m.normalizedEmail !== lr.emailNormalized ||
        m.instructorId !== lr.instructorId ||
        m.idYear !== lr.qualificationYear
      ) {
        throw new RegistryImportValidationError(
          `Lookup subset cross-check mismatch on registry_key=${lr.registryKey}`
        );
      }
    }
  }

  return db.$transaction(async (tx) => {
    const existingRows = await tx.iAPAlsBlsInstructorRegistry.findMany();
    const existingByKey = new Map(existingRows.map((r) => [r.registryKey, r]));
    const existingByEmail = new Map<string, string>();
    const existingById = new Map<string, string>();
    for (const er of existingRows) {
      if (er.normalizedEmail) existingByEmail.set(er.normalizedEmail, er.registryKey);
      if (er.instructorId) existingById.set(er.instructorId, er.registryKey);
    }

    const conflicts: RegistryImportConflict[] = [];

    for (const incoming of masterRows) {
      if (incoming.normalizedEmail) {
        const owner = existingByEmail.get(incoming.normalizedEmail);
        if (owner && owner !== incoming.registryKey) {
          conflicts.push({
            registryKey: incoming.registryKey,
            field: "normalizedEmail",
            reason: `Email collision with existing registry_key=${owner}`,
          });
        }
      }
      if (incoming.instructorId) {
        const owner = existingById.get(incoming.instructorId);
        if (owner && owner !== incoming.registryKey) {
          conflicts.push({
            registryKey: incoming.registryKey,
            field: "instructorId",
            reason: `Instructor ID ${incoming.instructorId} already owned by registry_key=${owner}`,
          });
        }
      }

      const existing = existingByKey.get(incoming.registryKey);
      if (!existing) continue;

      if (existing.idLocked) {
        if (existing.instructorId !== incoming.instructorId) {
          conflicts.push({
            registryKey: incoming.registryKey,
            field: "instructorId",
            reason: `Cannot overwrite locked instructor_id (${existing.instructorId} -> ${incoming.instructorId})`,
          });
        }
        if (!incoming.idLocked) {
          conflicts.push({
            registryKey: incoming.registryKey,
            field: "idLocked",
            reason: "Cannot unlock an already locked registry record during re-import",
          });
        }
        if (existing.category !== incoming.category) {
          conflicts.push({
            registryKey: incoming.registryKey,
            field: "category",
            reason: `Cannot alter category on locked ID (${existing.category} -> ${incoming.category})`,
          });
        }
      }

      if (existing.userConfirmedAt !== null) {
        const confirmedSet = Array.isArray(existing.userConfirmedFields)
          ? new Set(existing.userConfirmedFields.map((x) => String(x)))
          : new Set<string>(MUTABLE_REGISTRY_FIELDS.map(String));

        for (const field of MUTABLE_REGISTRY_FIELDS) {
          if (!confirmedSet.has(String(field))) continue;
          const prevVal = (existing as Record<string, unknown>)[field];
          const nextVal = incoming[field];
          if (prevVal !== nextVal) {
            conflicts.push({
              registryKey: incoming.registryKey,
              field: String(field),
              reason: `Cannot overwrite user-confirmed field "${String(field)}"`,
            });
          }
        }
      }
    }

    if (conflicts.length > 0) {
      throw new RegistryImportConflictError(
        `Registry import aborted with ${conflicts.length} conflict(s). No records modified.`,
        conflicts
      );
    }

    const toCreate: Prisma.IAPAlsBlsInstructorRegistryCreateManyInput[] = [];
    const toUpdate: Array<{
      registryKey: string;
      data: Prisma.IAPAlsBlsInstructorRegistryCreateInput;
    }> = [];
    let unchanged = 0;

    for (const incoming of masterRows) {
      const existing = existingByKey.get(incoming.registryKey);
      if (!existing) {
        toCreate.push(buildRowData(incoming, sourceSnapshotLabel));
        continue;
      }

      const existingRecord = existing as Record<string, unknown>;
      const hasDiff = MUTABLE_REGISTRY_FIELDS.some(
        (field) => existingRecord[field] !== incoming[field]
      );

      if (!hasDiff) {
        unchanged++;
        continue;
      }

      toUpdate.push({
        registryKey: incoming.registryKey,
        data: buildRowData(incoming, sourceSnapshotLabel),
      });
    }

    if (toCreate.length > 0) {
      await tx.iAPAlsBlsInstructorRegistry.createMany({
        data: toCreate,
      });
    }

    for (const item of toUpdate) {
      await tx.iAPAlsBlsInstructorRegistry.update({
        where: { registryKey: item.registryKey },
        data: item.data,
      });
    }

    const created = toCreate.length;
    const updated = toUpdate.length;

    const [
      dbTotalAfter,
      dbLockedIdsAfter,
      dbLockedAlsAfter,
      dbLookupEligibleAfter,
    ] = await Promise.all([
      tx.iAPAlsBlsInstructorRegistry.count(),
      tx.iAPAlsBlsInstructorRegistry.count({ where: { idLocked: true } }),
      tx.iAPAlsBlsInstructorRegistry.count({
        where: { category: "ALS", idLocked: true },
      }),
      tx.iAPAlsBlsInstructorRegistry.count({
        where: {
          category: "ALS",
          idLocked: true,
          nominationLookupEligible: true,
          instructorId: { not: null },
          idYear: { not: null },
          normalizedEmail: { not: null },
        },
      }),
    ]);

    if (enforceSnapshot) {
      if (
        dbTotalAfter < EXPECTED_MASTER_SNAPSHOT_COUNTS.totalRows ||
        dbLockedIdsAfter < EXPECTED_MASTER_SNAPSHOT_COUNTS.lockedIds ||
        dbLockedAlsAfter < EXPECTED_MASTER_SNAPSHOT_COUNTS.lockedAls ||
        dbLookupEligibleAfter < EXPECTED_MASTER_SNAPSHOT_COUNTS.lookupEligible
      ) {
        throw new RegistryImportValidationError(
          `Post-import DB validation failed (total=${dbTotalAfter}, locked=${dbLockedIdsAfter}, lockedAls=${dbLockedAlsAfter}, lookupEligible=${dbLookupEligibleAfter}). Rolled back.`
        );
      }
    }

    return {
      sourceSha256,
      masterRowsParsed: masterRows.length,
      lockedIdsParsed,
      lockedAlsParsed,
      lookupEligibleParsed: eligibleRows.length,
      lookupCrossCheckRows,
      created,
      updated,
      unchanged,
      dbTotalAfter,
      dbLockedIdsAfter,
      dbLockedAlsAfter,
      dbLookupEligibleAfter,
    };
  },
  { maxWait: 15000, timeout: 60000 }
  );
}
