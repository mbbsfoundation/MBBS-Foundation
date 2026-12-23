import crypto from "crypto";
import type { PrismaClient, Prisma } from "../generated/prisma/client";
import { prisma as defaultPrisma } from "../prisma";
import {
  CREDENTIAL_TITLE_BY_CATEGORY,
  DORMANT_PENDING_ACTIVITY_NOTE,
  type RegistryCategory,
} from "./instructorRegistryService";

export interface ConsolidatedReconciliationReport {
  sourceSha256: string;
  reconciliationRowsParsed: number;
  existingDbBefore: number;
  lockedIdsBefore: number;
  existingMatchedProcessed: number;
  existingEnrichedCount: number;
  newProvisionalCreated: number;
  newWithheldAmbiguousCreated: number;
  newTotalCreated: number;
  newByCategoryCreated: {
    ALS: number;
    BLS: number;
    Instructor: number;
  };
  skippedIdempotentAlreadyImported: number;
  imProgressionFlagged: number;
  categoryConflictsFlagged: number;
  alsInitializedDormant: number;
  dbTotalAfter: number;
  lockedIdsAfter: number;
}

function parseCsvRecords(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ",") {
        row.push(field);
        field = "";
      } else if (ch === "\n") {
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
      } else if (ch !== "\r") {
        field += ch;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

function stripFormulaPrefix(val: string): string {
  const clean = val.trim();
  if (/^'[=+\-@\t\r]/.test(clean)) {
    return clean.slice(1).trim();
  }
  return clean;
}

function normalizeValid10Mobile(raw?: string | null): string | null {
  if (!raw) return null;
  const clean = raw.trim();
  if (!clean || /[a-zA-Z]/.test(clean)) return null;
  let d = clean.replace(/\D/g, "");
  if (d.length === 14 && d.startsWith("0091")) d = d.slice(4);
  else if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length !== 10) return null;
  if (/^(\d)\1{9}$/.test(d)) return null;
  if (d === "1234567890" || d === "9876543210" || d === "0123456789") return null;
  if (!/^[6-9]\d{9}$/.test(d)) return null;
  return d;
}

function mapResolvedCategory(rawResolved: string): RegistryCategory {
  const c = rawResolved.trim();
  if (c === "ALS" || c === "ALS (from Inst_master)") return "ALS";
  if (c === "BLS" || c === "BLS (from Inst_master)") return "BLS";
  if (c === "IM") return "IM";
  if (c === "IP") return "IP";
  return "Instructor";
}

function isAmbiguousIdentity(conflictFlags: string): boolean {
  return (
    conflictFlags.includes("NAME_CONFLICT") ||
    conflictFlags.includes("POSSIBLE_HOMONYM_OR_UNLINKED_DUP") ||
    conflictFlags.includes("ZONE_CONFLICT")
  );
}

function buildAlternateEmailsJson(params: {
  existingJson: unknown;
  primaryLoginEmail: string | null;
  allEmailsStr: string;
  hasEmailConflict: boolean;
}): Prisma.InputJsonValue | undefined {
  const existingArr = Array.isArray(params.existingJson)
    ? [...params.existingJson]
    : [];
  const known = new Set<string>();
  for (const item of existingArr) {
    if (typeof item === "object" && item !== null && "email" in item) {
      known.add(String((item as { email?: string }).email || "").toLowerCase());
    }
  }
  const extraTokens = params.allEmailsStr
    .split(";")
    .map((e) => e.trim().toLowerCase())
    .filter(
      (e) =>
        Boolean(e) &&
        e.includes("@") &&
        e !== (params.primaryLoginEmail || "").toLowerCase()
    );

  let changed = false;
  for (const email of extraTokens) {
    if (!known.has(email)) {
      known.add(email);
      changed = true;
      existingArr.push({
        email,
        source: "Website/Inst_master Reconciliation",
        verified: false,
        loginAuthorized: false,
        conflicting: params.hasEmailConflict,
      });
    }
  }
  return changed || existingArr.length > 0
    ? (existingArr as Prisma.InputJsonValue)
    : undefined;
}

/**
 * Atomically and idempotently reconciles the 3-way consolidated CSV against
 * IAPAlsBlsInstructorRegistry:
 * - Preserves all existing records and all locked IDs without modification.
 * - Never auto-promotes IM -> ALS or resolves category conflicts automatically.
 * - Never grants login access to conflicting alternate emails without verification.
 * - Adds new missing website instructor profiles as Provisional profile or Withheld (ambiguous),
 *   without allocating IDs until year/category/zone are verified.
 * - Initializes newly added & un-evaluated ALS instructors as DORMANT (never downgrades ACTIVE).
 */
export async function importConsolidatedReconciliationCsv(params: {
  csvText: string;
  prismaClient?: PrismaClient;
}): Promise<ConsolidatedReconciliationReport> {
  const db = params.prismaClient || defaultPrisma;
  const sourceSha256 = crypto
    .createHash("sha256")
    .update(params.csvText)
    .digest("hex");

  const table = parseCsvRecords(params.csvText);
  if (table.length < 2) {
    throw new Error("Consolidated reconciliation CSV has no rows.");
  }

  const headers = table[0].map((h) => h.trim());
  const rows = table.slice(1).map((cols) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = stripFormulaPrefix(cols[i] || "");
    });
    return obj;
  });

  return db.$transaction(
    async (tx) => {
      const existingAll = await tx.iAPAlsBlsInstructorRegistry.findMany();
      const existingDbBefore = existingAll.length;
      const lockedIdsBefore = existingAll.filter((r) => r.idLocked).length;

      const byKey = new Map(existingAll.map((r) => [r.registryKey, r]));
      const byEmail = new Map(
        existingAll
          .filter((r) => Boolean(r.normalizedEmail))
          .map((r) => [r.normalizedEmail!.toLowerCase(), r])
      );

      let existingMatchedProcessed = 0;
      let existingEnrichedCount = 0;
      let newProvisionalCreated = 0;
      let newWithheldAmbiguousCreated = 0;
      let skippedIdempotentAlreadyImported = 0;
      let imProgressionFlagged = 0;
      let categoryConflictsFlagged = 0;
      let alsInitializedDormant = 0;
      const newByCategoryCreated = { ALS: 0, BLS: 0, Instructor: 0 };

      for (const r of rows) {
        const inDb = r["In Registry DB"] === "Yes";
        const conflictFlags = r["Conflict / Review Flags"] || "";
        const hasNameConflict = conflictFlags.includes("NAME_CONFLICT");
        const hasMobileConflict = conflictFlags.includes("MOBILE_CONFLICT");
        const hasEmailConflict = conflictFlags.includes("EMAIL_CONFLICT");
        const hasStateConflict = conflictFlags.includes("STATE_CONFLICT");
        const hasCategoryConflict = conflictFlags.includes("CATEGORY_CONFLICT");
        const hasImProg = conflictFlags.includes("POTENTIAL_IM_TO_ALS_PROGRESSION");

        if (inDb) {
          existingMatchedProcessed++;
          const regKey = (r["DB Registry Key(s)"] || "").split(";")[0]?.trim();
          const existing = regKey ? byKey.get(regKey) : undefined;
          if (!existing) {
            throw new Error(`Missing expected DB registryKey during reconciliation: ${regKey}`);
          }

          if (hasImProg) imProgressionFlagged++;
          if (hasCategoryConflict) categoryConflictsFlagged++;

          const confirmedFields = new Set<string>(
            Array.isArray(existing.userConfirmedFields)
              ? existing.userConfirmedFields.map((x) => String(x))
              : []
          );

          const patch: Prisma.IAPAlsBlsInstructorRegistryUpdateInput = {};
          let modified = false;

          // Non-login alternate email provenance only (never alter normalizedEmail!)
          const nextAlt = buildAlternateEmailsJson({
            existingJson: existing.alternateEmails,
            primaryLoginEmail: existing.normalizedEmail,
            allEmailsStr: r["All Valid Emails"] || "",
            hasEmailConflict,
          });
          if (
            nextAlt &&
            JSON.stringify(nextAlt) !== JSON.stringify(existing.alternateEmails ?? null)
          ) {
            patch.alternateEmails = nextAlt;
            modified = true;
          }

          // Enrich missing mobile only if no conflict and DB has no valid mobile
          const incomingMobile = (r["Valid 10-Digit Mobile(s)"] || "")
            .split(";")[0]
            ?.trim();
          const existingValidMob = normalizeValid10Mobile(existing.mobile);
          if (
            !existingValidMob &&
            incomingMobile &&
            !hasNameConflict &&
            !hasMobileConflict &&
            !confirmedFields.has("mobile")
          ) {
            patch.mobile = incomingMobile;
            modified = true;
          }

          // Enrich missing district/city only if no conflict
          const incomingCity = (r["City (Website)"] || "").split("|")[0]?.trim();
          if (
            !existing.district &&
            incomingCity &&
            !hasNameConflict &&
            !hasStateConflict &&
            !confirmedFields.has("district")
          ) {
            patch.district = incomingCity;
            modified = true;
          }

          // Enrich missing state only if no conflict
          const incomingState = (r["Resolved State"] || "").trim();
          if (
            !existing.state &&
            incomingState &&
            !hasNameConflict &&
            !hasStateConflict &&
            !confirmedFields.has("state")
          ) {
            patch.state = incomingState;
            if (!existing.currentZone && r["Resolved Official Zone"]) {
              patch.currentZone = r["Resolved Official Zone"].trim();
            }
            modified = true;
          }

          // Flag potential IM -> ALS or category/identity review without modifying category/ID
          if (
            (hasImProg ||
              hasCategoryConflict ||
              hasNameConflict ||
              hasMobileConflict ||
              hasStateConflict ||
              hasEmailConflict) &&
            !existing.reviewRequired
          ) {
            patch.reviewRequired = true;
            if (!existing.reviewReason) {
              patch.reviewReason = hasImProg
                ? "Potential IM-to-ALS progression from Website/Inst_master (requires monitoring verification)"
                : `Reconciliation review flagged (${conflictFlags})`;
            }
            modified = true;
          }

          // Preserve active status; only initialize DORMANT if category=ALS & activityStatus=null
          if (existing.category === "ALS" && !existing.activityStatus) {
            patch.activityStatus = "DORMANT";
            patch.activityStatusNote = DORMANT_PENDING_ACTIVITY_NOTE;
            alsInitializedDormant++;
            modified = true;
          }

          if (modified) {
            await tx.iAPAlsBlsInstructorRegistry.update({
              where: { id: existing.id },
              data: patch,
            });
            existingEnrichedCount++;
          }
          continue;
        }

        // New entity from website / Inst_master (318 total)
        const recRef = (r["Reconciliation Ref"] || "").trim();
        const deterministicKey = `REG-WEB-${recRef}`;
        const primaryEmailRaw = (r["Normalized Primary Email"] || "").trim().toLowerCase();
        const primaryEmail = primaryEmailRaw.includes("@") ? primaryEmailRaw : null;

        // Idempotency check
        const already =
          byKey.get(deterministicKey) ||
          (primaryEmail ? byEmail.get(primaryEmail) : undefined);
        if (already) {
          skippedIdempotentAlreadyImported++;
          continue;
        }

        const cat = mapResolvedCategory(r["Resolved Category"] || "");
        const ambiguous = isAmbiguousIdentity(conflictFlags);
        const idStatus = ambiguous ? "Withheld" : "Provisional profile";

        if (hasCategoryConflict) categoryConflictsFlagged++;

        const firstValidMob = (r["Valid 10-Digit Mobile(s)"] || "")
          .split(";")[0]
          ?.trim();
        const cleanMob =
          !hasNameConflict && !hasMobileConflict && firstValidMob
            ? firstValidMob
            : null;

        const altEmailsJson = buildAlternateEmailsJson({
          existingJson: null,
          primaryLoginEmail: primaryEmail,
          allEmailsStr: r["All Valid Emails"] || "",
          hasEmailConflict,
        });

        const stateVal = (r["Resolved State"] || "").trim() || null;
        const zoneVal = (r["Resolved Official Zone"] || "").trim() || null;
        const cityVal = (r["City (Website)"] || "").split("|")[0]?.trim() || null;
        const displayName = (r["Display Name"] || "").trim() || null;

        const reviewReason = ambiguous
          ? `Withheld ambiguous identity match (${conflictFlags}); requires admin review before ID allocation`
          : cat === "Instructor"
          ? "Unresolved website Instructor role & missing qualification year; confirm ALS/BLS and year"
          : hasCategoryConflict
          ? `Category conflict across sources (${r["Website Current Role"]} vs ${r["Inst_master Category"]}); confirm qualification year & category`
          : "New Website Instructor profile; confirm qualification year and profile details";

        const isAls = cat === "ALS";
        if (isAls) alsInitializedDormant++;

        const created = await tx.iAPAlsBlsInstructorRegistry.create({
          data: {
            registryKey: deterministicKey,
            instructorId: null,
            idStatus,
            category: cat,
            credentialTitle: CREDENTIAL_TITLE_BY_CATEGORY[cat],
            certificateName: displayName,
            formName: (r["Website Name"] || "").split("|")[0]?.trim() || displayName,
            legacyName: (r["Inst_master Name"] || "").split("|")[0]?.trim() || null,
            district: cityVal,
            state: stateVal,
            currentZone: zoneVal,
            idZone: zoneVal,
            idYear: null,
            reportedZone: zoneVal,
            reportedCategory: r["Website Current Role"] || null,
            normalizedEmail: primaryEmail,
            rawEmail: (r["All Valid Emails"] || primaryEmail || "") || null,
            alternateEmails: altEmailsJson,
            mobile: cleanMob,
            idLocked: false,
            nominationLookupEligible: false,
            reviewRequired: true,
            reviewReason,
            activityStatus: isAls ? "DORMANT" : null,
            activityStatusNote: isAls ? DORMANT_PENDING_ACTIVITY_NOTE : null,
            sourceSnapshotLabel: "Consolidated 3-Way Website + Inst_master Reconciliation 2026-12-24",
            legacySource: `Website Sl: ${r["Website Serial(s)"] || ""}`,
          },
        });

        byKey.set(created.registryKey, created);
        if (created.normalizedEmail) byEmail.set(created.normalizedEmail, created);

        if (ambiguous) newWithheldAmbiguousCreated++;
        else newProvisionalCreated++;

        if (cat === "ALS") newByCategoryCreated.ALS++;
        else if (cat === "BLS") newByCategoryCreated.BLS++;
        else newByCategoryCreated.Instructor++;
      }

      // Also initialize activityStatus = DORMANT on any DB-only ALS rows not matched in CSV (without downgrading ACTIVE)
      const dbOnlyAlsInit = await tx.iAPAlsBlsInstructorRegistry.updateMany({
        where: {
          category: "ALS",
          activityStatus: null,
        },
        data: {
          activityStatus: "DORMANT",
          activityStatusNote: DORMANT_PENDING_ACTIVITY_NOTE,
        },
      });
      alsInitializedDormant += dbOnlyAlsInit.count;

      const afterAll = await tx.iAPAlsBlsInstructorRegistry.findMany({
        select: { idLocked: true },
      });

      return {
        sourceSha256,
        reconciliationRowsParsed: rows.length,
        existingDbBefore,
        lockedIdsBefore,
        existingMatchedProcessed,
        existingEnrichedCount,
        newProvisionalCreated,
        newWithheldAmbiguousCreated,
        newTotalCreated: newProvisionalCreated + newWithheldAmbiguousCreated,
        newByCategoryCreated,
        skippedIdempotentAlreadyImported,
        imProgressionFlagged,
        categoryConflictsFlagged,
        alsInitializedDormant,
        dbTotalAfter: afterAll.length,
        lockedIdsAfter: afterAll.filter((r) => r.idLocked).length,
      };
    },
    { maxWait: 20000, timeout: 120000 }
  );
}

