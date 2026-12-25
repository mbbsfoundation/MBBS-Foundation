import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import type {
  IAPInstructorVerificationStatus,
  IAPPositionReviewStatus,
  IAPEmailAcknowledgementStatus,
} from "@/lib/generated/prisma/client";
import { COOKIE_NAME } from "@/lib/adminAuth";
import {
  EXECUTIVE_BOARD_POSITIONS,
  SCIENTIFIC_BOARD_POSITIONS,
  SCIENTIFIC_PATHWAY_OPTIONS,
  SCIENTIFIC_CONTRIBUTION_AREAS,
  INDIA_ZONES,
  INDIA_STATES_WITH_ZONES,
  NOMINATION_CYCLE_CONFIG,
} from "./nominationConfig";
import {
  getActiveNominationCycle,
  isNominationsPortalOpen,
} from "./portalConfig";
import { sendNominationAcknowledgementEmail } from "./nominationEmail";

export const VALID_VERIFICATION_STATUSES: IAPInstructorVerificationStatus[] = [
  "PENDING_VERIFICATION",
  "IM_CREDENTIAL_VERIFICATION_PENDING",
  "VERIFIED_VALID",
  "CLARIFICATION_REQUIRED",
  "NOT_ELIGIBLE",
];

export const VALID_POSITION_REVIEW_STATUSES: IAPPositionReviewStatus[] = [
  "PENDING_REVIEW",
  "UNDER_REVIEW",
  "SHORTLISTED",
  "RECOMMENDED",
  "WAITLISTED",
  "NOT_RECOMMENDED",
  "WITHDRAWN",
];

export function formatVerificationStatus(status: string): string {
  const map: Record<string, string> = {
    PENDING_VERIFICATION: "Pending verification",
    IM_CREDENTIAL_VERIFICATION_PENDING: "IM — Credential Verification Pending",
    VERIFIED_VALID: "Verified",
    CLARIFICATION_REQUIRED: "Clarification required",
    NOT_ELIGIBLE: "Not eligible",
    FLAGGED_FOR_CLARIFICATION: "Clarification required",
    NOT_VERIFIED: "Not eligible",
  };
  return map[status] || status;
}

export function formatPositionReviewStatus(status: string): string {
  const map: Record<string, string> = {
    PENDING_REVIEW: "Pending review",
    UNDER_REVIEW: "Under review",
    SHORTLISTED: "Shortlisted",
    RECOMMENDED: "Recommended",
    WAITLISTED: "Waitlisted",
    NOT_RECOMMENDED: "Not recommended",
    SELECTED: "Recommended",
    NOT_SELECTED: "Not recommended",
    WITHDRAWN: "Withdrawn",
  };
  return map[status] || status;
}

export function formatEmailStatus(status: string): string {
  const map: Record<string, string> = {
    PENDING: "Pending",
    SENT: "Sent",
    FAILED: "Failed",
    DISABLED: "Disabled",
  };
  return map[status] || status;
}

export function formatScientificPathway(pathway: string | null | undefined): string {
  if (!pathway) return "";
  return (
    SCIENTIFIC_PATHWAY_OPTIONS.find((p) => p.code === pathway)?.label || pathway
  );
}

export function formatScientificAreas(areasJson: unknown): string[] {
  if (!Array.isArray(areasJson)) return [];
  return areasJson.map((code) => {
    const str = String(code);
    return (
      SCIENTIFIC_CONTRIBUTION_AREAS.find((a) => a.code === str)?.label || str
    );
  });
}

/**
 * Determines the authenticated administrative principal from the incoming request.
 * Note: Existing Master Admin authentication uses a shared password/HMAC token
 * and cannot distinguish individual committee reviewers.
 */
export function getAdminPrincipalLabel(request: NextRequest): string {
  if (request.headers.get("x-admin-password")) {
    return "Master Admin (Password Header)";
  }
  if (request.headers.get("authorization")?.startsWith("Bearer ")) {
    return "Master Admin (Bearer Session)";
  }
  if (request.cookies.get(COOKIE_NAME)?.value) {
    return "Master Admin (Cookie Session)";
  }
  return "Master Admin";
}

export interface NominationAdminFilters {
  search?: string;
  board?: "ALL" | "EXECUTIVE_BOARD" | "SCIENTIFIC_BOARD" | "BOTH";
  position?: string;
  firstPreference?: string; // "ALL" | "FIRST_PREF_ONLY" | specific positionCode
  zone?: string;
  stateOrUt?: string;
  leadershipRole?: string; // "ALL" | "NONE" | specific roleCode
  verificationStatus?: string;
  reviewStatus?: string;
  scientificPathway?: string;
  scientificArea?: string;
  emailStatus?: string;
  sortBy?: string;
  sortDir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface NominationSummaryMetrics {
  nominationCycle: string;
  portalOpen: boolean;
  totalUniqueApplicants: number;
  executiveBoardApplicants: number;
  scientificBoardApplicants: number;
  bothBoardsApplicants: number;
  pendingVerification: number;
  verifiedApplications: number;
  shortlistedCandidates: number;
  totalPositionNominations: number;
  emailStats: {
    pending: number;
    sent: number;
    failed: number;
    disabled: number;
  };
}

export interface PositionCountItem {
  boardType: "EXECUTIVE_BOARD" | "SCIENTIFIC_BOARD";
  positionCode: string;
  positionLabel: string;
  applicantCount: number;
  firstPreferenceCount: number;
  shortlistedCount: number;
  isGeographicallyRestricted: boolean;
}

export interface GeoBreakdownItem {
  name: string;
  zone?: string;
  applicantCount: number;
  zonalOrStateCoordinatorCount: number;
}

export interface AdminPositionPreferenceDTO {
  id: string;
  boardType: "EXECUTIVE_BOARD" | "SCIENTIFIC_BOARD";
  positionCode: string;
  positionLabel: string;
  isFirstPreference: boolean;
  applicableZone: string | null;
  applicableStateOrUt: string | null;
  tenureType: string | null;
  reviewStatus: string;
  reviewStatusLabel: string;
  reviewerNotes: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
}

export interface AdminLeadershipDTO {
  id: string;
  roleCode: string;
  roleLabel: string;
  customRoleTitle: string | null;
  tenureText: string;
}

export interface AdminCourseContributionDTO {
  yearsActiveAlsInstructor: number;
  alsInstructorCoursesLifetime: number;
  alsInstructorCoursesLast2Years: number;
  alsDirectorCoursesLifetime: number;
  alsDirectorCoursesLast2Years: number;
  alsCoordinatorCoursesLifetime: number;
  alsCoordinatorCoursesLast2Years: number;
  cprBlsProviderCoursesLifetime: number | null;
  cprBlsProviderCoursesLast2Years: number | null;
  cprBlsMassAwarenessCoursesLifetime: number | null;
  cprBlsMassAwarenessCoursesLast2Years: number | null;
  cprBlsAwarenessProgrammesLast2Years: number | null;
  otherOrganizationalContributions: string | null;
}

export interface AdminAuditLogDTO {
  id: string;
  auditType: string;
  targetLabel: string | null;
  oldStatus: string | null;
  newStatus: string | null;
  note: string | null;
  adminPrincipal: string;
  createdAt: string;
}

export interface AdminApplicantDTO {
  id: string;
  referenceNumber: string;
  nominationCycle: string;
  executiveBoardTenure: string | null;
  scientificBoardMembershipType: string | null;
  fullName: string;
  dateOfBirth: string;
  currentDesignation: string;
  institutionName: string;
  city: string;
  stateOrUt: string;
  zone: string;
  email: string;
  mobileWhatsapp: string;
  iapMembershipNumber: string | null;
  alsInstructorId: string;
  temporaryAlsInstructorId: string | null;
  instructorRegistryKey: string | null;
  isTemporaryImPathway: boolean;
  temporaryImInstructorId: string | null;
  imAlsCourseVenue: string | null;
  imAlsCourseDirector: string | null;
  yearBecameAlsInstructor: number;
  appliedExecutiveBoard: boolean;
  appliedScientificBoard: boolean;
  executiveFirstPreference: string | null;
  scientificFirstPreference: string | null;
  hasPreviousLeadership: boolean;
  scientificPathway: string | null;
  scientificPathwayLabel: string;
  scientificContributionAreaCodes: string[];
  scientificContributionAreaLabels: string[];
  scientificContributionSummary: string | null;
  proposedContribution: string;
  confirmValidInstructor: boolean;
  confirmInformationAccurate: boolean;
  confirmWillingToContribute: boolean;
  consentForScreening: boolean;
  declaredAt: string;
  submittedAt: string;
  applicationStatus: string;
  verificationStatus: string;
  verificationStatusLabel: string;
  verifiedBy: string | null;
  verifiedAt: string | null;
  adminRemarks: string | null;
  acknowledgementEmailStatus: IAPEmailAcknowledgementStatus;
  acknowledgementEmailStatusLabel: string;
  acknowledgementEmailAttempts: number;
  acknowledgementEmailSent: boolean;
  acknowledgementEmailSentAt: string | null;
  acknowledgementEmailError: string | null;
  positionPreferences: AdminPositionPreferenceDTO[];
  leadershipHistory: AdminLeadershipDTO[];
  courseContribution: AdminCourseContributionDTO | null;
}

export interface AdminPositionCandidateRow {
  rowId: string;
  nominationId: string;
  referenceNumber: string;
  fullName: string;
  currentDesignation: string;
  institutionName: string;
  city: string;
  stateOrUt: string;
  zone: string;
  iapMembershipNumber: string | null;
  alsInstructorId: string;
  temporaryAlsInstructorId: string | null;
  instructorRegistryKey: string | null;
  isTemporaryImPathway: boolean;
  temporaryImInstructorId: string | null;
  imAlsCourseVenue: string | null;
  imAlsCourseDirector: string | null;
  yearBecameAlsInstructor: number;
  positionPreferenceId: string;
  boardType: "EXECUTIVE_BOARD" | "SCIENTIFIC_BOARD";
  positionCode: string;
  positionLabel: string;
  isFirstPreference: boolean;
  applicableZone: string | null;
  applicableStateOrUt: string | null;
  reviewStatus: string;
  reviewStatusLabel: string;
  reviewerNotes: string | null;
  verificationStatus: string;
  verificationStatusLabel: string;
  hasPreviousLeadership: boolean;
  leadershipSummary: string;
  courseContribution: AdminCourseContributionDTO | null;
  scientificPathway: string | null;
  scientificPathwayLabel: string;
  scientificContributionAreaLabels: string[];
  scientificContributionSummary: string | null;
  submittedAt: string;
}

function buildLeadershipSummary(history: AdminLeadershipDTO[]): string {
  if (!history || history.length === 0) return "None";
  return history
    .map((h) => {
      const title = h.customRoleTitle
        ? `${h.roleLabel} (${h.customRoleTitle})`
        : h.roleLabel;
      return `${title}: ${h.tenureText}`;
    })
    .join("; ");
}

function mapNominationRecord(row: {
  id: string;
  referenceNumber: string;
  nominationCycle: string;
  executiveBoardTenure: string | null;
  scientificBoardMembershipType: string | null;
  fullName: string;
  dateOfBirth: Date;
  currentDesignation: string;
  institutionName: string;
  city: string;
  stateOrUt: string;
  zone: string;
  email: string;
  mobileWhatsapp: string;
  iapMembershipNumber: string | null;
  alsInstructorId: string;
  temporaryAlsInstructorId: string | null;
  instructorRegistryKey: string | null;
  isTemporaryImPathway: boolean;
  temporaryImInstructorId: string | null;
  imAlsCourseVenue: string | null;
  imAlsCourseDirector: string | null;
  yearBecameAlsInstructor: number;
  appliedExecutiveBoard: boolean;
  appliedScientificBoard: boolean;
  executiveFirstPreference: string | null;
  scientificFirstPreference: string | null;
  hasPreviousLeadership: boolean;
  scientificPathway: string | null;
  scientificContributionAreas: unknown;
  scientificContributionSummary: string | null;
  proposedContribution: string;
  confirmValidInstructor: boolean;
  confirmInformationAccurate: boolean;
  confirmWillingToContribute: boolean;
  consentForScreening: boolean;
  declaredAt: Date;
  submittedAt: Date;
  applicationStatus: string;
  verificationStatus: string;
  verifiedBy: string | null;
  verifiedAt: Date | null;
  adminRemarks: string | null;
  acknowledgementEmailStatus: IAPEmailAcknowledgementStatus;
  acknowledgementEmailAttempts: number;
  acknowledgementEmailSent: boolean;
  acknowledgementEmailSentAt: Date | null;
  acknowledgementEmailError: string | null;
  positionPreferences: Array<{
    id: string;
    boardType: "EXECUTIVE_BOARD" | "SCIENTIFIC_BOARD";
    positionCode: string;
    positionLabel: string;
    isFirstPreference: boolean;
    applicableZone: string | null;
    applicableStateOrUt: string | null;
    tenureType: string | null;
    reviewStatus: string;
    reviewerNotes: string | null;
    reviewedBy: string | null;
    reviewedAt: Date | null;
  }>;
  leadershipHistory: Array<{
    id: string;
    roleCode: string;
    roleLabel: string;
    customRoleTitle: string | null;
    tenureText: string;
  }>;
  courseContribution: {
    yearsActiveAlsInstructor: number;
    alsInstructorCoursesLifetime: number;
    alsInstructorCoursesLast2Years: number;
    alsDirectorCoursesLifetime: number;
    alsDirectorCoursesLast2Years: number;
    alsCoordinatorCoursesLifetime: number;
    alsCoordinatorCoursesLast2Years: number;
    cprBlsProviderCoursesLifetime: number | null;
    cprBlsProviderCoursesLast2Years: number | null;
    cprBlsMassAwarenessCoursesLifetime: number | null;
    cprBlsMassAwarenessCoursesLast2Years: number | null;
    cprBlsAwarenessProgrammesLast2Years: number | null;
    otherOrganizationalContributions: string | null;
  } | null;
}): AdminApplicantDTO {
  const areaCodes = Array.isArray(row.scientificContributionAreas)
    ? row.scientificContributionAreas.map((c) => String(c))
    : [];

  return {
    id: row.id,
    referenceNumber: row.referenceNumber,
    nominationCycle: row.nominationCycle,
    executiveBoardTenure: row.executiveBoardTenure,
    scientificBoardMembershipType: row.scientificBoardMembershipType,
    fullName: row.fullName,
    dateOfBirth: row.dateOfBirth.toISOString().split("T")[0],
    currentDesignation: row.currentDesignation,
    institutionName: row.institutionName,
    city: row.city,
    stateOrUt: row.stateOrUt,
    zone: row.zone,
    email: row.email,
    mobileWhatsapp: row.mobileWhatsapp,
    iapMembershipNumber: row.iapMembershipNumber,
    alsInstructorId: row.alsInstructorId,
    temporaryAlsInstructorId: row.temporaryAlsInstructorId || null,
    instructorRegistryKey: row.instructorRegistryKey || null,
    isTemporaryImPathway: Boolean(row.isTemporaryImPathway),
    temporaryImInstructorId: row.temporaryImInstructorId || null,
    imAlsCourseVenue: row.imAlsCourseVenue || null,
    imAlsCourseDirector: row.imAlsCourseDirector || null,
    yearBecameAlsInstructor: row.yearBecameAlsInstructor,
    appliedExecutiveBoard: row.appliedExecutiveBoard,
    appliedScientificBoard: row.appliedScientificBoard,
    executiveFirstPreference: row.executiveFirstPreference,
    scientificFirstPreference: row.scientificFirstPreference,
    hasPreviousLeadership: row.hasPreviousLeadership,
    scientificPathway: row.scientificPathway,
    scientificPathwayLabel: formatScientificPathway(row.scientificPathway),
    scientificContributionAreaCodes: areaCodes,
    scientificContributionAreaLabels: formatScientificAreas(areaCodes),
    scientificContributionSummary: row.scientificContributionSummary,
    proposedContribution: row.proposedContribution,
    confirmValidInstructor: row.confirmValidInstructor,
    confirmInformationAccurate: row.confirmInformationAccurate,
    confirmWillingToContribute: row.confirmWillingToContribute,
    consentForScreening: row.consentForScreening,
    declaredAt: row.declaredAt.toISOString(),
    submittedAt: row.submittedAt.toISOString(),
    applicationStatus: row.applicationStatus,
    verificationStatus: row.verificationStatus,
    verificationStatusLabel: formatVerificationStatus(row.verificationStatus),
    verifiedBy: row.verifiedBy,
    verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
    adminRemarks: row.adminRemarks,
    acknowledgementEmailStatus: row.acknowledgementEmailStatus,
    acknowledgementEmailStatusLabel: formatEmailStatus(row.acknowledgementEmailStatus),
    acknowledgementEmailAttempts: row.acknowledgementEmailAttempts,
    acknowledgementEmailSent: row.acknowledgementEmailSent,
    acknowledgementEmailSentAt: row.acknowledgementEmailSentAt
      ? row.acknowledgementEmailSentAt.toISOString()
      : null,
    acknowledgementEmailError: row.acknowledgementEmailError,
    positionPreferences: row.positionPreferences.map((p) => ({
      id: p.id,
      boardType: p.boardType,
      positionCode: p.positionCode,
      positionLabel: p.positionLabel,
      isFirstPreference: p.isFirstPreference,
      applicableZone: p.applicableZone,
      applicableStateOrUt: p.applicableStateOrUt,
      tenureType: p.tenureType,
      reviewStatus: p.reviewStatus,
      reviewStatusLabel: formatPositionReviewStatus(p.reviewStatus),
      reviewerNotes: p.reviewerNotes,
      reviewedBy: p.reviewedBy,
      reviewedAt: p.reviewedAt ? p.reviewedAt.toISOString() : null,
    })),
    leadershipHistory: row.leadershipHistory.map((l) => ({
      id: l.id,
      roleCode: l.roleCode,
      roleLabel: l.roleLabel,
      customRoleTitle: l.customRoleTitle,
      tenureText: l.tenureText,
    })),
    courseContribution: row.courseContribution
      ? {
          yearsActiveAlsInstructor: row.courseContribution.yearsActiveAlsInstructor,
          alsInstructorCoursesLifetime:
            row.courseContribution.alsInstructorCoursesLifetime,
          alsInstructorCoursesLast2Years:
            row.courseContribution.alsInstructorCoursesLast2Years,
          alsDirectorCoursesLifetime: row.courseContribution.alsDirectorCoursesLifetime,
          alsDirectorCoursesLast2Years:
            row.courseContribution.alsDirectorCoursesLast2Years,
          alsCoordinatorCoursesLifetime:
            row.courseContribution.alsCoordinatorCoursesLifetime,
          alsCoordinatorCoursesLast2Years:
            row.courseContribution.alsCoordinatorCoursesLast2Years,
          cprBlsProviderCoursesLifetime:
            row.courseContribution.cprBlsProviderCoursesLifetime,
          cprBlsProviderCoursesLast2Years:
            row.courseContribution.cprBlsProviderCoursesLast2Years,
          cprBlsMassAwarenessCoursesLifetime:
            row.courseContribution.cprBlsMassAwarenessCoursesLifetime,
          cprBlsMassAwarenessCoursesLast2Years:
            row.courseContribution.cprBlsMassAwarenessCoursesLast2Years,
          cprBlsAwarenessProgrammesLast2Years:
            row.courseContribution.cprBlsAwarenessProgrammesLast2Years,
          otherOrganizationalContributions:
            row.courseContribution.otherOrganizationalContributions,
        }
      : null,
  };
}

/**
 * Computes fast aggregated metrics for Master Admin card & dashboard summary.
 */
export async function getNominationAdminSummary(): Promise<NominationSummaryMetrics> {
  const cycle = getActiveNominationCycle();
  const portalOpen = await isNominationsPortalOpen();

  const [
    totalUniqueApplicants,
    executiveBoardApplicants,
    scientificBoardApplicants,
    bothBoardsApplicants,
    pendingVerification,
    verifiedApplications,
    shortlistedNominationIds,
    totalPositionNominations,
    emailPending,
    emailSent,
    emailFailed,
    emailDisabled,
  ] = await Promise.all([
    prisma.iAPAlsBlsNomination.count({ where: { nominationCycle: cycle } }),
    prisma.iAPAlsBlsNomination.count({
      where: { nominationCycle: cycle, appliedExecutiveBoard: true },
    }),
    prisma.iAPAlsBlsNomination.count({
      where: { nominationCycle: cycle, appliedScientificBoard: true },
    }),
    prisma.iAPAlsBlsNomination.count({
      where: {
        nominationCycle: cycle,
        appliedExecutiveBoard: true,
        appliedScientificBoard: true,
      },
    }),
    prisma.iAPAlsBlsNomination.count({
      where: {
        nominationCycle: cycle,
        verificationStatus: {
          in: ["PENDING_VERIFICATION", "IM_CREDENTIAL_VERIFICATION_PENDING"],
        },
      },
    }),
    prisma.iAPAlsBlsNomination.count({
      where: { nominationCycle: cycle, verificationStatus: "VERIFIED_VALID" },
    }),
    prisma.iAPAlsBlsPositionPreference.findMany({
      where: {
        reviewStatus: "SHORTLISTED",
        nomination: { nominationCycle: cycle },
      },
      select: { nominationId: true },
      distinct: ["nominationId"],
    }),
    prisma.iAPAlsBlsPositionPreference.count({
      where: { nomination: { nominationCycle: cycle } },
    }),
    prisma.iAPAlsBlsNomination.count({
      where: { nominationCycle: cycle, acknowledgementEmailStatus: "PENDING" },
    }),
    prisma.iAPAlsBlsNomination.count({
      where: { nominationCycle: cycle, acknowledgementEmailStatus: "SENT" },
    }),
    prisma.iAPAlsBlsNomination.count({
      where: { nominationCycle: cycle, acknowledgementEmailStatus: "FAILED" },
    }),
    prisma.iAPAlsBlsNomination.count({
      where: { nominationCycle: cycle, acknowledgementEmailStatus: "DISABLED" },
    }),
  ]);

  return {
    nominationCycle: cycle,
    portalOpen,
    totalUniqueApplicants,
    executiveBoardApplicants,
    scientificBoardApplicants,
    bothBoardsApplicants,
    pendingVerification,
    verifiedApplications,
    shortlistedCandidates: shortlistedNominationIds.length,
    totalPositionNominations,
    emailStats: {
      pending: emailPending,
      sent: emailSent,
      failed: emailFailed,
      disabled: emailDisabled,
    },
  };
}

function matchesApplicantFilters(
  app: AdminApplicantDTO,
  filters: NominationAdminFilters
): boolean {
  if (filters.search && filters.search.trim().length > 0) {
    const q = filters.search.toLowerCase().trim();
    const match =
      app.fullName.toLowerCase().includes(q) ||
      app.referenceNumber.toLowerCase().includes(q) ||
      app.alsInstructorId.toLowerCase().includes(q) ||
      (app.temporaryImInstructorId || "").toLowerCase().includes(q) ||
      (app.temporaryAlsInstructorId || "").toLowerCase().includes(q) ||
      app.email.toLowerCase().includes(q) ||
      app.institutionName.toLowerCase().includes(q);
    if (!match) return false;
  }

  if (filters.board === "EXECUTIVE_BOARD" && !app.appliedExecutiveBoard) return false;
  if (filters.board === "SCIENTIFIC_BOARD" && !app.appliedScientificBoard) return false;
  if (
    filters.board === "BOTH" &&
    !(app.appliedExecutiveBoard && app.appliedScientificBoard)
  ) {
    return false;
  }

  if (filters.zone && filters.zone !== "ALL" && app.zone !== filters.zone) {
    return false;
  }

  if (
    filters.stateOrUt &&
    filters.stateOrUt !== "ALL" &&
    app.stateOrUt !== filters.stateOrUt
  ) {
    return false;
  }

  if (filters.leadershipRole && filters.leadershipRole !== "ALL") {
    if (filters.leadershipRole === "NONE") {
      if (app.hasPreviousLeadership) return false;
    } else {
      const hasRole = app.leadershipHistory.some(
        (l) => l.roleCode === filters.leadershipRole
      );
      if (!hasRole) return false;
    }
  }

  if (
    filters.verificationStatus &&
    filters.verificationStatus !== "ALL" &&
    app.verificationStatus !== filters.verificationStatus
  ) {
    return false;
  }

  if (
    filters.emailStatus &&
    filters.emailStatus !== "ALL" &&
    app.acknowledgementEmailStatus !== filters.emailStatus
  ) {
    return false;
  }

  if (
    filters.scientificPathway &&
    filters.scientificPathway !== "ALL" &&
    app.scientificPathway !== filters.scientificPathway
  ) {
    return false;
  }

  if (filters.scientificArea && filters.scientificArea !== "ALL") {
    if (!app.scientificContributionAreaCodes.includes(filters.scientificArea)) {
      return false;
    }
  }

  // Position / first-preference / reviewStatus checks against applied positions
  const hasPositionFilter =
    Boolean(filters.position && filters.position !== "ALL") ||
    Boolean(filters.firstPreference && filters.firstPreference !== "ALL") ||
    Boolean(filters.reviewStatus && filters.reviewStatus !== "ALL");

  if (hasPositionFilter) {
    const anyMatchingPos = app.positionPreferences.some((pos) =>
      matchesPositionFilters(pos, filters)
    );
    if (!anyMatchingPos) return false;
  }

  return true;
}

function matchesPositionFilters(
  pos: AdminPositionPreferenceDTO,
  filters: NominationAdminFilters
): boolean {
  if (filters.board === "EXECUTIVE_BOARD" && pos.boardType !== "EXECUTIVE_BOARD") {
    return false;
  }
  if (filters.board === "SCIENTIFIC_BOARD" && pos.boardType !== "SCIENTIFIC_BOARD") {
    return false;
  }

  if (
    filters.position &&
    filters.position !== "ALL" &&
    pos.positionCode !== filters.position
  ) {
    return false;
  }

  if (filters.firstPreference && filters.firstPreference !== "ALL") {
    if (filters.firstPreference === "FIRST_PREF_ONLY") {
      if (!pos.isFirstPreference) return false;
    } else if (
      !(pos.isFirstPreference && pos.positionCode === filters.firstPreference)
    ) {
      return false;
    }
  }

  if (
    filters.reviewStatus &&
    filters.reviewStatus !== "ALL" &&
    pos.reviewStatus !== filters.reviewStatus
  ) {
    return false;
  }

  return true;
}

function compareValues(
  aVal: string | number | boolean,
  bVal: string | number | boolean,
  dir: "asc" | "desc"
): number {
  const factor = dir === "asc" ? 1 : -1;
  if (typeof aVal === "number" && typeof bVal === "number") {
    return (aVal - bVal) * factor;
  }
  if (typeof aVal === "boolean" && typeof bVal === "boolean") {
    return ((aVal ? 1 : 0) - (bVal ? 1 : 0)) * factor;
  }
  return String(aVal).localeCompare(String(bVal)) * factor;
}

function sortApplicants(
  list: AdminApplicantDTO[],
  sortBy: string,
  sortDir: "asc" | "desc"
): AdminApplicantDTO[] {
  const copy = [...list];
  copy.sort((a, b) => {
    switch (sortBy) {
      case "fullName":
        return compareValues(a.fullName, b.fullName, sortDir);
      case "yearBecameAlsInstructor":
        return compareValues(
          a.yearBecameAlsInstructor,
          b.yearBecameAlsInstructor,
          sortDir
        );
      case "yearsActiveAlsInstructor":
        return compareValues(
          a.courseContribution?.yearsActiveAlsInstructor ?? -1,
          b.courseContribution?.yearsActiveAlsInstructor ?? -1,
          sortDir
        );
      case "alsInstructorCoursesLifetime":
        return compareValues(
          a.courseContribution?.alsInstructorCoursesLifetime ?? -1,
          b.courseContribution?.alsInstructorCoursesLifetime ?? -1,
          sortDir
        );
      case "alsInstructorCoursesLast2Years":
        return compareValues(
          a.courseContribution?.alsInstructorCoursesLast2Years ?? -1,
          b.courseContribution?.alsInstructorCoursesLast2Years ?? -1,
          sortDir
        );
      case "alsDirectorCoursesLifetime":
        return compareValues(
          a.courseContribution?.alsDirectorCoursesLifetime ?? -1,
          b.courseContribution?.alsDirectorCoursesLifetime ?? -1,
          sortDir
        );
      case "alsDirectorCoursesLast2Years":
        return compareValues(
          a.courseContribution?.alsDirectorCoursesLast2Years ?? -1,
          b.courseContribution?.alsDirectorCoursesLast2Years ?? -1,
          sortDir
        );
      case "alsCoordinatorCoursesLifetime":
        return compareValues(
          a.courseContribution?.alsCoordinatorCoursesLifetime ?? -1,
          b.courseContribution?.alsCoordinatorCoursesLifetime ?? -1,
          sortDir
        );
      case "alsCoordinatorCoursesLast2Years":
        return compareValues(
          a.courseContribution?.alsCoordinatorCoursesLast2Years ?? -1,
          b.courseContribution?.alsCoordinatorCoursesLast2Years ?? -1,
          sortDir
        );
      case "cprBlsProviderCoursesLifetime":
        return compareValues(
          a.courseContribution?.cprBlsProviderCoursesLifetime ?? -1,
          b.courseContribution?.cprBlsProviderCoursesLifetime ?? -1,
          sortDir
        );
      case "cprBlsProviderCoursesLast2Years":
        return compareValues(
          a.courseContribution?.cprBlsProviderCoursesLast2Years ?? -1,
          b.courseContribution?.cprBlsProviderCoursesLast2Years ?? -1,
          sortDir
        );
      case "cprBlsMassAwarenessCoursesLifetime":
        return compareValues(
          a.courseContribution?.cprBlsMassAwarenessCoursesLifetime ?? -1,
          b.courseContribution?.cprBlsMassAwarenessCoursesLifetime ?? -1,
          sortDir
        );
      case "cprBlsMassAwarenessCoursesLast2Years":
        return compareValues(
          a.courseContribution?.cprBlsMassAwarenessCoursesLast2Years ?? -1,
          b.courseContribution?.cprBlsMassAwarenessCoursesLast2Years ?? -1,
          sortDir
        );
      case "cprBlsAwarenessProgrammesLast2Years":
        return compareValues(
          a.courseContribution?.cprBlsAwarenessProgrammesLast2Years ?? -1,
          b.courseContribution?.cprBlsAwarenessProgrammesLast2Years ?? -1,
          sortDir
        );
      case "submittedAt":
      default:
        return compareValues(a.submittedAt, b.submittedAt, sortDir);
    }
  });
  return copy;
}

function sortPositionRows(
  rows: AdminPositionCandidateRow[],
  sortBy: string,
  sortDir: "asc" | "desc"
): AdminPositionCandidateRow[] {
  const copy = [...rows];
  copy.sort((a, b) => {
    switch (sortBy) {
      case "fullName":
        return compareValues(a.fullName, b.fullName, sortDir);
      case "isFirstPreference":
        return compareValues(a.isFirstPreference, b.isFirstPreference, sortDir);
      case "yearBecameAlsInstructor":
        return compareValues(
          a.yearBecameAlsInstructor,
          b.yearBecameAlsInstructor,
          sortDir
        );
      case "yearsActiveAlsInstructor":
        return compareValues(
          a.courseContribution?.yearsActiveAlsInstructor ?? -1,
          b.courseContribution?.yearsActiveAlsInstructor ?? -1,
          sortDir
        );
      case "alsInstructorCoursesLifetime":
        return compareValues(
          a.courseContribution?.alsInstructorCoursesLifetime ?? -1,
          b.courseContribution?.alsInstructorCoursesLifetime ?? -1,
          sortDir
        );
      case "alsInstructorCoursesLast2Years":
        return compareValues(
          a.courseContribution?.alsInstructorCoursesLast2Years ?? -1,
          b.courseContribution?.alsInstructorCoursesLast2Years ?? -1,
          sortDir
        );
      case "alsDirectorCoursesLifetime":
        return compareValues(
          a.courseContribution?.alsDirectorCoursesLifetime ?? -1,
          b.courseContribution?.alsDirectorCoursesLifetime ?? -1,
          sortDir
        );
      case "alsDirectorCoursesLast2Years":
        return compareValues(
          a.courseContribution?.alsDirectorCoursesLast2Years ?? -1,
          b.courseContribution?.alsDirectorCoursesLast2Years ?? -1,
          sortDir
        );
      case "alsCoordinatorCoursesLifetime":
        return compareValues(
          a.courseContribution?.alsCoordinatorCoursesLifetime ?? -1,
          b.courseContribution?.alsCoordinatorCoursesLifetime ?? -1,
          sortDir
        );
      case "alsCoordinatorCoursesLast2Years":
        return compareValues(
          a.courseContribution?.alsCoordinatorCoursesLast2Years ?? -1,
          b.courseContribution?.alsCoordinatorCoursesLast2Years ?? -1,
          sortDir
        );
      case "cprBlsProviderCoursesLifetime":
        return compareValues(
          a.courseContribution?.cprBlsProviderCoursesLifetime ?? -1,
          b.courseContribution?.cprBlsProviderCoursesLifetime ?? -1,
          sortDir
        );
      case "cprBlsProviderCoursesLast2Years":
        return compareValues(
          a.courseContribution?.cprBlsProviderCoursesLast2Years ?? -1,
          b.courseContribution?.cprBlsProviderCoursesLast2Years ?? -1,
          sortDir
        );
      case "cprBlsMassAwarenessCoursesLifetime":
        return compareValues(
          a.courseContribution?.cprBlsMassAwarenessCoursesLifetime ?? -1,
          b.courseContribution?.cprBlsMassAwarenessCoursesLifetime ?? -1,
          sortDir
        );
      case "cprBlsMassAwarenessCoursesLast2Years":
        return compareValues(
          a.courseContribution?.cprBlsMassAwarenessCoursesLast2Years ?? -1,
          b.courseContribution?.cprBlsMassAwarenessCoursesLast2Years ?? -1,
          sortDir
        );
      case "cprBlsAwarenessProgrammesLast2Years":
        return compareValues(
          a.courseContribution?.cprBlsAwarenessProgrammesLast2Years ?? -1,
          b.courseContribution?.cprBlsAwarenessProgrammesLast2Years ?? -1,
          sortDir
        );
      case "submittedAt":
      default:
        return compareValues(a.submittedAt, b.submittedAt, sortDir);
    }
  });
  return copy;
}

export async function getNominationAdminData(
  filters: NominationAdminFilters = {},
  options?: { unpaginated?: boolean }
) {
  const cycle = getActiveNominationCycle();
  const summary = await getNominationAdminSummary();

  const rawRows = await prisma.iAPAlsBlsNomination.findMany({
    where: { nominationCycle: cycle },
    orderBy: { submittedAt: "desc" },
    include: {
      positionPreferences: {
        orderBy: [{ boardType: "asc" }, { isFirstPreference: "desc" }],
      },
      leadershipHistory: {
        orderBy: { displayOrder: "asc" },
      },
      courseContribution: true,
    },
  });

  const allMapped = rawRows.map(mapNominationRecord);

  // Position counts across ALL cycle nominations (including positions with 0 applicants)
  const positionCounts: PositionCountItem[] = [
    ...EXECUTIVE_BOARD_POSITIONS.map((pos) => {
      const matchingPrefs = allMapped.flatMap((a) =>
        a.positionPreferences.filter(
          (p) => p.boardType === "EXECUTIVE_BOARD" && p.positionCode === pos.code
        )
      );
      return {
        boardType: "EXECUTIVE_BOARD" as const,
        positionCode: pos.code,
        positionLabel: pos.label,
        applicantCount: matchingPrefs.length,
        firstPreferenceCount: matchingPrefs.filter((p) => p.isFirstPreference)
          .length,
        shortlistedCount: matchingPrefs.filter(
          (p) => p.reviewStatus === "SHORTLISTED"
        ).length,
        isGeographicallyRestricted:
          pos.scopeHint === "ZONAL" || pos.scopeHint === "STATE",
      };
    }),
    ...SCIENTIFIC_BOARD_POSITIONS.map((pos) => {
      const matchingPrefs = allMapped.flatMap((a) =>
        a.positionPreferences.filter(
          (p) => p.boardType === "SCIENTIFIC_BOARD" && p.positionCode === pos.code
        )
      );
      return {
        boardType: "SCIENTIFIC_BOARD" as const,
        positionCode: pos.code,
        positionLabel: pos.label,
        applicantCount: matchingPrefs.length,
        firstPreferenceCount: matchingPrefs.filter((p) => p.isFirstPreference)
          .length,
        shortlistedCount: matchingPrefs.filter(
          (p) => p.reviewStatus === "SHORTLISTED"
        ).length,
        isGeographicallyRestricted: false,
      };
    }),
  ];

  // Zone & State/UT coverage including areas with 0 applicants
  const zoneBreakdown: GeoBreakdownItem[] = INDIA_ZONES.map((z) => ({
    name: z,
    applicantCount: allMapped.filter((a) => a.zone === z).length,
    zonalOrStateCoordinatorCount: allMapped.filter((a) =>
      a.positionPreferences.some(
        (p) => p.positionCode === "JOINT_ZONAL_COORDINATOR" && p.applicableZone === z
      )
    ).length,
  }));

  const stateBreakdown: GeoBreakdownItem[] = INDIA_STATES_WITH_ZONES.map((st) => ({
    name: st.name,
    zone: st.zone,
    applicantCount: allMapped.filter((a) => a.stateOrUt === st.name).length,
    zonalOrStateCoordinatorCount: allMapped.filter((a) =>
      a.positionPreferences.some(
        (p) =>
          p.positionCode === "STATE_COORDINATOR" &&
          p.applicableStateOrUt === st.name
      )
    ).length,
  }));

  // Apply search + filters
  const filteredApplicants = allMapped.filter((app) =>
    matchesApplicantFilters(app, filters)
  );

  const sortBy = filters.sortBy || "submittedAt";
  const sortDir: "asc" | "desc" = filters.sortDir === "asc" ? "asc" : "desc";

  const sortedApplicants = sortApplicants(filteredApplicants, sortBy, sortDir);

  // Build position-wise rows respecting ALL active filters
  const allPositionRows: AdminPositionCandidateRow[] = [];
  for (const app of filteredApplicants) {
    const leadershipSummary = buildLeadershipSummary(app.leadershipHistory);
    for (const pos of app.positionPreferences) {
      if (!matchesPositionFilters(pos, filters)) continue;
      allPositionRows.push({
        rowId: `${app.id}:${pos.id}`,
        nominationId: app.id,
        referenceNumber: app.referenceNumber,
        fullName: app.fullName,
        currentDesignation: app.currentDesignation,
        institutionName: app.institutionName,
        city: app.city,
        stateOrUt: app.stateOrUt,
        zone: app.zone,
        iapMembershipNumber: app.iapMembershipNumber,
        alsInstructorId: app.alsInstructorId,
        temporaryAlsInstructorId: app.temporaryAlsInstructorId,
        instructorRegistryKey: app.instructorRegistryKey,
        isTemporaryImPathway: app.isTemporaryImPathway,
        temporaryImInstructorId: app.temporaryImInstructorId,
        imAlsCourseVenue: app.imAlsCourseVenue,
        imAlsCourseDirector: app.imAlsCourseDirector,
        yearBecameAlsInstructor: app.yearBecameAlsInstructor,
        positionPreferenceId: pos.id,
        boardType: pos.boardType,
        positionCode: pos.positionCode,
        positionLabel: pos.positionLabel,
        isFirstPreference: pos.isFirstPreference,
        applicableZone: pos.applicableZone,
        applicableStateOrUt: pos.applicableStateOrUt,
        reviewStatus: pos.reviewStatus,
        reviewStatusLabel: pos.reviewStatusLabel,
        reviewerNotes: pos.reviewerNotes,
        verificationStatus: app.verificationStatus,
        verificationStatusLabel: app.verificationStatusLabel,
        hasPreviousLeadership: app.hasPreviousLeadership,
        leadershipSummary,
        courseContribution: app.courseContribution,
        scientificPathway: app.scientificPathway,
        scientificPathwayLabel: app.scientificPathwayLabel,
        scientificContributionAreaLabels: app.scientificContributionAreaLabels,
        scientificContributionSummary: app.scientificContributionSummary,
        submittedAt: app.submittedAt,
      });
    }
  }

  const executiveRowsAll = sortPositionRows(
    allPositionRows.filter((r) => r.boardType === "EXECUTIVE_BOARD"),
    sortBy,
    sortDir
  );
  const scientificRowsAll = sortPositionRows(
    allPositionRows.filter((r) => r.boardType === "SCIENTIFIC_BOARD"),
    sortBy,
    sortDir
  );
  const allPositionRowsSorted = sortPositionRows(allPositionRows, sortBy, sortDir);

  if (options?.unpaginated) {
    return {
      summary,
      positionCounts,
      zoneBreakdown,
      stateBreakdown,
      applicants: sortedApplicants,
      totalApplicantsCount: sortedApplicants.length,
      executiveCandidates: executiveRowsAll,
      totalExecutiveRows: executiveRowsAll.length,
      scientificCandidates: scientificRowsAll,
      totalScientificRows: scientificRowsAll.length,
      allPositionCandidates: allPositionRowsSorted,
      page: 1,
      pageSize: Math.max(sortedApplicants.length, 1),
    };
  }

  const page = Math.max(1, filters.page || 1);
  const pageSize = Math.min(100, Math.max(5, filters.pageSize || 25));
  const start = (page - 1) * pageSize;

  return {
    summary,
    positionCounts,
    zoneBreakdown,
    stateBreakdown,
    applicants: sortedApplicants.slice(start, start + pageSize),
    totalApplicantsCount: sortedApplicants.length,
    executiveCandidates: executiveRowsAll.slice(start, start + pageSize),
    totalExecutiveRows: executiveRowsAll.length,
    scientificCandidates: scientificRowsAll.slice(start, start + pageSize),
    totalScientificRows: scientificRowsAll.length,
    allPositionCandidates: allPositionRowsSorted,
    page,
    pageSize,
  };
}

export async function getNominationDetailById(nominationId: string): Promise<{
  applicant: AdminApplicantDTO;
  auditLogs: AdminAuditLogDTO[];
} | null> {
  const row = await prisma.iAPAlsBlsNomination.findUnique({
    where: { id: nominationId },
    include: {
      positionPreferences: {
        orderBy: [{ boardType: "asc" }, { isFirstPreference: "desc" }],
      },
      leadershipHistory: {
        orderBy: { displayOrder: "asc" },
      },
      courseContribution: true,
      reviewAuditLogs: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!row) return null;

  return {
    applicant: mapNominationRecord(row),
    auditLogs: row.reviewAuditLogs.map((log) => ({
      id: log.id,
      auditType: log.auditType,
      targetLabel: log.targetLabel,
      oldStatus: log.oldStatus,
      newStatus: log.newStatus,
      note: log.note,
      adminPrincipal: log.adminPrincipal,
      createdAt: log.createdAt.toISOString(),
    })),
  };
}

export async function updateNominationVerification(params: {
  nominationId: string;
  newStatus: IAPInstructorVerificationStatus;
  note?: string;
  adminPrincipal: string;
}) {
  const cleanNote = params.note?.trim() || null;

  return prisma.$transaction(async (tx) => {
    const existing = await tx.iAPAlsBlsNomination.findUnique({
      where: { id: params.nominationId },
      select: {
        id: true,
        verificationStatus: true,
        adminRemarks: true,
      },
    });

    if (!existing) {
      return null;
    }

    const updated = await tx.iAPAlsBlsNomination.update({
      where: { id: params.nominationId },
      data: {
        verificationStatus: params.newStatus,
        verifiedBy: params.adminPrincipal,
        verifiedAt: new Date(),
        adminRemarks: cleanNote !== null ? cleanNote : existing.adminRemarks,
      },
      select: {
        id: true,
        verificationStatus: true,
        verifiedBy: true,
        verifiedAt: true,
        adminRemarks: true,
      },
    });

    await tx.iAPAlsBlsReviewAuditLog.create({
      data: {
        nominationId: params.nominationId,
        auditType: "VERIFICATION_STATUS",
        targetLabel: "Credential Verification",
        oldStatus: formatVerificationStatus(existing.verificationStatus),
        newStatus: formatVerificationStatus(params.newStatus),
        note: cleanNote,
        adminPrincipal: params.adminPrincipal,
      },
    });

    return updated;
  });
}

export async function updatePositionReviewStatus(params: {
  nominationId: string;
  positionPreferenceId: string;
  newStatus: IAPPositionReviewStatus;
  note?: string;
  adminPrincipal: string;
}) {
  const cleanNote = params.note?.trim() || null;

  return prisma.$transaction(async (tx) => {
    const existingPos = await tx.iAPAlsBlsPositionPreference.findUnique({
      where: { id: params.positionPreferenceId },
      include: {
        nomination: {
          select: { id: true, applicationStatus: true },
        },
      },
    });

    if (!existingPos || existingPos.nominationId !== params.nominationId) {
      return null;
    }

    const boardLabel =
      existingPos.boardType === "EXECUTIVE_BOARD"
        ? `Executive Board (${NOMINATION_CYCLE_CONFIG.executiveBoardTenure})`
        : "Scientific Board";

    const updatedPos = await tx.iAPAlsBlsPositionPreference.update({
      where: { id: params.positionPreferenceId },
      data: {
        reviewStatus: params.newStatus,
        reviewerNotes:
          cleanNote !== null ? cleanNote : existingPos.reviewerNotes,
        reviewedBy: params.adminPrincipal,
        reviewedAt: new Date(),
      },
    });

    if (existingPos.nomination.applicationStatus === "SUBMITTED") {
      await tx.iAPAlsBlsNomination.update({
        where: { id: params.nominationId },
        data: { applicationStatus: "UNDER_REVIEW" },
      });
    }

    await tx.iAPAlsBlsReviewAuditLog.create({
      data: {
        nominationId: params.nominationId,
        positionPreferenceId: existingPos.id,
        auditType: "POSITION_REVIEW",
        targetLabel: `${boardLabel} — ${existingPos.positionLabel}`,
        oldStatus: formatPositionReviewStatus(existingPos.reviewStatus),
        newStatus: formatPositionReviewStatus(params.newStatus),
        note: cleanNote,
        adminPrincipal: params.adminPrincipal,
      },
    });

    return updatedPos;
  });
}

export class EmailRetryBlockedError extends Error {
  statusCode: number;
  constructor(message: string, statusCode: number = 409) {
    super(message);
    this.name = "EmailRetryBlockedError";
    this.statusCode = statusCode;
  }
}

const EMAIL_RETRY_LEASE_TTL_MS = 60_000;

export async function retryNominationAcknowledgementEmail(params: {
  nominationId: string;
  adminPrincipal: string;
}) {
  const claim = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      SELECT "id" FROM "IAPAlsBlsNomination" WHERE "id" = ${params.nominationId} FOR UPDATE
    `;

    const row = await tx.iAPAlsBlsNomination.findUnique({
      where: { id: params.nominationId },
      include: {
        positionPreferences: {
          orderBy: [{ boardType: "asc" }, { isFirstPreference: "desc" }],
        },
      },
    });

    if (!row) {
      return null;
    }

    if (
      row.acknowledgementEmailStatus === "SENT" ||
      row.acknowledgementEmailSent
    ) {
      throw new EmailRetryBlockedError(
        "Acknowledgement email has already been sent for this nomination.",
        409
      );
    }

    if (row.acknowledgementEmailAttempts >= 5) {
      throw new EmailRetryBlockedError(
        "Maximum acknowledgement email retry limit reached (5 attempts).",
        429
      );
    }

    if (row.acknowledgementEmailError?.startsWith("DISPATCH_IN_PROGRESS:")) {
      const leaseStartedAt = Number(
        row.acknowledgementEmailError.slice("DISPATCH_IN_PROGRESS:".length)
      );
      if (
        Number.isFinite(leaseStartedAt) &&
        Date.now() - leaseStartedAt < EMAIL_RETRY_LEASE_TTL_MS
      ) {
        throw new EmailRetryBlockedError(
          "An acknowledgement email retry is already in progress for this nomination.",
          409
        );
      }
    }

    const leaseToken = `DISPATCH_IN_PROGRESS:${Date.now()}`;
    await tx.iAPAlsBlsNomination.update({
      where: { id: row.id },
      data: {
        acknowledgementEmailStatus: "PENDING",
        acknowledgementEmailError: leaseToken,
      },
    });

    return { row, previousStatus: row.acknowledgementEmailStatus };
  });

  if (!claim) {
    return null;
  }

  const { row, previousStatus } = claim;
  const boardsApplied: string[] = [];
  if (row.appliedExecutiveBoard) {
    boardsApplied.push(
      `Executive Board (${NOMINATION_CYCLE_CONFIG.executiveBoardTenure})`
    );
  }
  if (row.appliedScientificBoard) {
    boardsApplied.push("Scientific Board");
  }

  const positionsApplied = row.positionPreferences.map((p) =>
    p.isFirstPreference ? `${p.positionLabel} (1st Preference)` : p.positionLabel
  );

  let emailResult: Awaited<ReturnType<typeof sendNominationAcknowledgementEmail>>;
  try {
    emailResult = await sendNominationAcknowledgementEmail({
      toEmail: row.email,
      applicantName: row.fullName,
      referenceNumber: row.referenceNumber,
      boardsAppliedText: boardsApplied.join(", "),
      positionsAppliedText: positionsApplied.join("; "),
    });
  } catch {
    emailResult = {
      success: false,
      provider: "unconfigured",
      errorCode: "RETRY_DISPATCH_EXCEPTION",
    };
  }

  const nextStatus: IAPEmailAcknowledgementStatus = emailResult.success
    ? "SENT"
    : emailResult.provider === "unconfigured"
    ? "DISABLED"
    : "FAILED";

  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.iAPAlsBlsNomination.update({
      where: { id: row.id },
      data: {
        acknowledgementEmailStatus: nextStatus,
        acknowledgementEmailAttempts: { increment: 1 },
        acknowledgementEmailSent: emailResult.success,
        acknowledgementEmailSentAt: emailResult.success
          ? new Date()
          : row.acknowledgementEmailSentAt,
        acknowledgementEmailError: emailResult.success
          ? null
          : emailResult.errorCode || "EMAIL_RETRY_FAILED",
      },
      select: {
        id: true,
        acknowledgementEmailStatus: true,
        acknowledgementEmailAttempts: true,
        acknowledgementEmailSent: true,
        acknowledgementEmailSentAt: true,
        acknowledgementEmailError: true,
      },
    });

    await tx.iAPAlsBlsReviewAuditLog.create({
      data: {
        nominationId: row.id,
        auditType: "EMAIL_RETRY",
        targetLabel: "Acknowledgement Email Dispatch",
        oldStatus: formatEmailStatus(previousStatus),
        newStatus: formatEmailStatus(nextStatus),
        note: emailResult.success
          ? `Retry succeeded via ${emailResult.provider}`
          : `Retry failed (${emailResult.errorCode || "UNKNOWN"})`,
        adminPrincipal: params.adminPrincipal,
      },
    });

    return u;
  });

  return updated;
}

/**
 * RFC 4180 CSV field escaper with spreadsheet formula-injection neutralization (CWE-1236).
 */
export function escapeNominationCsvField(field: unknown): string {
  if (field === null || field === undefined) {
    return '""';
  }
  let str = String(field);

  // Neutralize formula injection even if preceded by horizontal whitespace
  if (/^[\s]*[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }

  return `"${str.replace(/"/g, '""')}"`;
}

export function parseNominationAdminFilters(
  searchParams: URLSearchParams
): NominationAdminFilters {
  const rawBoard = searchParams.get("board");
  const board =
    rawBoard === "EXECUTIVE_BOARD" ||
    rawBoard === "SCIENTIFIC_BOARD" ||
    rawBoard === "BOTH"
      ? rawBoard
      : "ALL";

  const rawDir = searchParams.get("sortDir");
  const sortDir: "asc" | "desc" = rawDir === "asc" ? "asc" : "desc";

  const rawPage = parseInt(searchParams.get("page") || "1", 10);
  const rawPageSize = parseInt(searchParams.get("pageSize") || "25", 10);

  return {
    search: searchParams.get("search") || undefined,
    board,
    position: searchParams.get("position") || undefined,
    firstPreference: searchParams.get("firstPreference") || undefined,
    zone: searchParams.get("zone") || undefined,
    stateOrUt: searchParams.get("stateOrUt") || undefined,
    leadershipRole: searchParams.get("leadershipRole") || undefined,
    verificationStatus: searchParams.get("verificationStatus") || undefined,
    reviewStatus: searchParams.get("reviewStatus") || undefined,
    scientificPathway: searchParams.get("scientificPathway") || undefined,
    scientificArea: searchParams.get("scientificArea") || undefined,
    emailStatus: searchParams.get("emailStatus") || undefined,
    sortBy: searchParams.get("sortBy") || "submittedAt",
    sortDir,
    page: isNaN(rawPage) ? 1 : rawPage,
    pageSize: isNaN(rawPageSize) ? 25 : rawPageSize,
  };
}

/**
 * EXPORT A: Applicant-wise master CSV (1 row per unique applicant).
 */
export function generateApplicantsMasterCsv(
  applicants: AdminApplicantDTO[]
): string {
  const headers = [
    "Reference Number",
    "Nomination Cycle",
    "Submitted At (UTC)",
    "Full Name",
    "Date of Birth",
    "Current Designation",
    "Institution / Organization",
    "City",
    "State / UT",
    "Zone",
    "Email Address",
    "Mobile / WhatsApp",
    "IAP Membership Number",
    "Application Pathway",
    "ALS Instructor ID",
    "Year Became ALS Instructor / Attended Course",
    "IM ALS Course Venue",
    "IM ALS Course Director",
    "Applied Executive Board (2027-2028)",
    "Applied Scientific Board (Continuing)",
    "All Executive Board Positions",
    "Executive 1st Preference",
    "All Scientific Board Positions",
    "Scientific 1st Preference",
    "Has Previous Leadership",
    "Previous Leadership History & Tenures",
    "Years Active as ALS Instructor",
    "ALS Courses Conducted (as Instructor) - Lifetime",
    "ALS Courses Conducted (as Instructor) - Preceding 2 Years",
    "ALS Courses Conducted (as Course Director) - Lifetime",
    "ALS Courses Conducted (as Course Director) - Preceding 2 Years",
    "ALS Courses Conducted (as Course Coordinator) - Lifetime",
    "ALS Courses Conducted (as Course Coordinator) - Preceding 2 Years",
    "CPR/BLS Provider Courses Conducted (as Course Coordinator) - Lifetime",
    "CPR/BLS Provider Courses Conducted (as Course Coordinator) - Preceding 2 Years",
    "CPR/BLS Mass Awareness Courses Conducted (as Course Coordinator) - Lifetime",
    "CPR/BLS Mass Awareness Courses Conducted (as Course Coordinator) - Preceding 2 Years",
    "Legacy Combined CPR/BLS Programmes (Preceding 2 Years)",
    "Other Organizational Contributions",
    "Scientific Board Nomination Pathway",
    "Scientific Contribution Categories",
    "Scientific Contribution Statement",
    "Proposed Contribution",
    "Credential Verification Status",
    "Verification / Admin Remarks",
    "Verified By",
    "Verified At",
    "Email Acknowledgement Status",
    "Email Attempts",
  ];

  const lines: string[] = [headers.map(escapeNominationCsvField).join(",")];

  for (const app of applicants) {
    const ebPositions = app.positionPreferences
      .filter((p) => p.boardType === "EXECUTIVE_BOARD")
      .map((p) => p.positionLabel)
      .join("; ");
    const sbPositions = app.positionPreferences
      .filter((p) => p.boardType === "SCIENTIFIC_BOARD")
      .map((p) => p.positionLabel)
      .join("; ");
    const ebFirst =
      app.positionPreferences.find(
        (p) => p.boardType === "EXECUTIVE_BOARD" && p.isFirstPreference
      )?.positionLabel || "";
    const sbFirst =
      app.positionPreferences.find(
        (p) => p.boardType === "SCIENTIFIC_BOARD" && p.isFirstPreference
      )?.positionLabel || "";

    const cc = app.courseContribution;
    const row = [
      app.referenceNumber,
      app.nominationCycle,
      app.submittedAt,
      app.fullName,
      app.dateOfBirth,
      app.currentDesignation,
      app.institutionName,
      app.city,
      app.stateOrUt,
      app.zone,
      app.email,
      app.mobileWhatsapp,
      app.iapMembershipNumber || "",
      app.isTemporaryImPathway
        ? "Temporary IM ID Pathway"
        : app.temporaryAlsInstructorId
        ? "Temporary ALS ID Pathway"
        : "Standard Registered ID",
      app.alsInstructorId,
      app.yearBecameAlsInstructor,
      app.imAlsCourseVenue || "",
      app.imAlsCourseDirector || "",
      app.appliedExecutiveBoard ? "Yes" : "No",
      app.appliedScientificBoard ? "Yes" : "No",
      ebPositions,
      ebFirst,
      sbPositions,
      sbFirst,
      app.hasPreviousLeadership ? "Yes" : "No",
      buildLeadershipSummary(app.leadershipHistory),
      cc ? cc.yearsActiveAlsInstructor : "",
      cc ? cc.alsInstructorCoursesLifetime : "",
      cc ? cc.alsInstructorCoursesLast2Years : "",
      cc ? cc.alsDirectorCoursesLifetime : "",
      cc ? cc.alsDirectorCoursesLast2Years : "",
      cc ? cc.alsCoordinatorCoursesLifetime : "",
      cc ? cc.alsCoordinatorCoursesLast2Years : "",
      cc?.cprBlsProviderCoursesLifetime ?? "",
      cc?.cprBlsProviderCoursesLast2Years ?? "",
      cc?.cprBlsMassAwarenessCoursesLifetime ?? "",
      cc?.cprBlsMassAwarenessCoursesLast2Years ?? "",
      cc?.cprBlsAwarenessProgrammesLast2Years ?? "",
      cc?.otherOrganizationalContributions || "",
      app.scientificPathwayLabel,
      app.scientificContributionAreaLabels.join("; "),
      app.scientificContributionSummary || "",
      app.proposedContribution,
      app.verificationStatusLabel,
      app.adminRemarks || "",
      app.verifiedBy || "",
      app.verifiedAt || "",
      app.acknowledgementEmailStatusLabel,
      app.acknowledgementEmailAttempts,
    ];

    lines.push(row.map(escapeNominationCsvField).join(","));
  }

  return "\uFEFF" + lines.join("\r\n");
}

/**
 * EXPORT B: Position-wise candidate CSV (1 row per applicant per applied position).
 */
export function generatePositionCandidatesCsv(
  rows: AdminPositionCandidateRow[]
): string {
  const headers = [
    "Reference Number",
    "Board",
    "Position Applied For",
    "Applicable Zone",
    "Applicable State / UT",
    "First Preference",
    "Applicant Name",
    "Current Designation",
    "Institution / Organization",
    "City",
    "Applicant State / UT",
    "Applicant Zone",
    "IAP Membership Number",
    "Application Pathway",
    "ALS Instructor ID",
    "Year Became ALS Instructor / Attended Course",
    "IM ALS Course Venue",
    "IM ALS Course Director",
    "Has Previous Leadership",
    "Previous Leadership & Tenures",
    "Years Active as ALS Instructor",
    "ALS Courses Conducted (as Instructor) - Lifetime",
    "ALS Courses Conducted (as Instructor) - Preceding 2 Years",
    "ALS Courses Conducted (as Course Director) - Lifetime",
    "ALS Courses Conducted (as Course Director) - Preceding 2 Years",
    "ALS Courses Conducted (as Course Coordinator) - Lifetime",
    "ALS Courses Conducted (as Course Coordinator) - Preceding 2 Years",
    "CPR/BLS Provider Courses Conducted (as Course Coordinator) - Lifetime",
    "CPR/BLS Provider Courses Conducted (as Course Coordinator) - Preceding 2 Years",
    "CPR/BLS Mass Awareness Courses Conducted (as Course Coordinator) - Lifetime",
    "CPR/BLS Mass Awareness Courses Conducted (as Course Coordinator) - Preceding 2 Years",
    "Legacy Combined CPR/BLS Programmes (Preceding 2 Years)",
    "Scientific Pathway",
    "Scientific Contribution Categories",
    "Scientific Contribution Statement",
    "Credential Verification Status",
    "Position Review Status",
    "Position Confidential Notes",
    "Submitted At (UTC)",
  ];

  const lines: string[] = [headers.map(escapeNominationCsvField).join(",")];

  for (const r of rows) {
    const cc = r.courseContribution;
    const row = [
      r.referenceNumber,
      r.boardType === "EXECUTIVE_BOARD"
        ? `Executive Board (${NOMINATION_CYCLE_CONFIG.executiveBoardTenure})`
        : "Scientific Board (Continuing)",
      r.positionLabel,
      r.applicableZone || "",
      r.applicableStateOrUt || "",
      r.isFirstPreference ? "Yes" : "No",
      r.fullName,
      r.currentDesignation,
      r.institutionName,
      r.city,
      r.stateOrUt,
      r.zone,
      r.iapMembershipNumber || "",
      r.isTemporaryImPathway
        ? "Temporary IM ID Pathway"
        : r.temporaryAlsInstructorId
        ? "Temporary ALS ID Pathway"
        : "Standard Registered ID",
      r.alsInstructorId,
      r.yearBecameAlsInstructor,
      r.imAlsCourseVenue || "",
      r.imAlsCourseDirector || "",
      r.hasPreviousLeadership ? "Yes" : "No",
      r.leadershipSummary,
      cc ? cc.yearsActiveAlsInstructor : "",
      cc ? cc.alsInstructorCoursesLifetime : "",
      cc ? cc.alsInstructorCoursesLast2Years : "",
      cc ? cc.alsDirectorCoursesLifetime : "",
      cc ? cc.alsDirectorCoursesLast2Years : "",
      cc ? cc.alsCoordinatorCoursesLifetime : "",
      cc ? cc.alsCoordinatorCoursesLast2Years : "",
      cc?.cprBlsProviderCoursesLifetime ?? "",
      cc?.cprBlsProviderCoursesLast2Years ?? "",
      cc?.cprBlsMassAwarenessCoursesLifetime ?? "",
      cc?.cprBlsMassAwarenessCoursesLast2Years ?? "",
      cc?.cprBlsAwarenessProgrammesLast2Years ?? "",
      r.scientificPathwayLabel,
      r.scientificContributionAreaLabels.join("; "),
      r.scientificContributionSummary || "",
      r.verificationStatusLabel,
      r.reviewStatusLabel,
      r.reviewerNotes || "",
      r.submittedAt,
    ];

    lines.push(row.map(escapeNominationCsvField).join(","));
  }

  return "\uFEFF" + lines.join("\r\n");
}
