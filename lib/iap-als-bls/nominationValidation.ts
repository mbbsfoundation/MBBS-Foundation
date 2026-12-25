import {
  EXECUTIVE_BOARD_POSITIONS,
  SCIENTIFIC_BOARD_POSITIONS,
  LEADERSHIP_ROLE_OPTIONS,
  SCIENTIFIC_PATHWAY_OPTIONS,
  SCIENTIFIC_CONTRIBUTION_AREAS,
  INDIA_ZONES,
  INDIA_STATES_WITH_ZONES,
  getDefaultZoneForState,
  IM_ALLOWED_EXECUTIVE_POSITION_CODES,
  WORD_LIMITS,
  type ExecutivePositionCode,
  type ScientificPositionCode,
  type LeadershipRoleCode,
  type ScientificPathwayCode,
  type ZoneName,
} from "./nominationConfig";

export interface LeadershipTenureInput {
  id: string;
  tenureText: string;
}

export interface LeadershipSelectionInput {
  roleCode: LeadershipRoleCode;
  customRoleTitle?: string;
  tenures: LeadershipTenureInput[];
}

export interface NominationFormPayload {
  // Section A — Basic Information
  fullName: string;
  dateOfBirth: string;
  currentDesignation: string;
  institutionName: string;
  city: string;
  stateOrUt: string;
  zone: string;
  email: string;
  mobileWhatsapp: string;
  iapMembershipNumber: string;
  alsInstructorId: string;
  yearBecameAlsInstructor: string;

  // Optional Temporary IM ID Pathway (nomination-only for Instructors under Monitoring)
  imPathway?: boolean;
  imAlsCourseVenue?: string;
  imAlsCourseDirector?: string;

  // Section B — Board & Position Preferences
  appliedExecutiveBoard: boolean;
  appliedScientificBoard: boolean;
  executivePositions: ExecutivePositionCode[];
  executiveFirstPreference: ExecutivePositionCode | "";
  scientificPositions: ScientificPositionCode[];
  scientificFirstPreference: ScientificPositionCode | "";

  // Section C — Previous Leadership Experience
  leadershipSelectedNone: boolean;
  leadershipExperiences: LeadershipSelectionInput[];

  // Section D — Executive Board Experience
  yearsActiveAlsInstructor: string;
  alsInstructorCoursesLifetime: string;
  alsInstructorCoursesLast2Years: string;
  alsDirectorCoursesLifetime: string;
  alsDirectorCoursesLast2Years: string;
  alsCoordinatorCoursesLifetime: string;
  alsCoordinatorCoursesLast2Years: string;
  cprBlsProviderCoursesLifetime: string;
  cprBlsProviderCoursesLast2Years: string;
  cprBlsMassAwarenessCoursesLifetime: string;
  cprBlsMassAwarenessCoursesLast2Years: string;
  otherOrganizationalContributions: string;

  // Section E — Scientific Board Experience
  scientificPathway: ScientificPathwayCode | "";
  scientificContributionAreas: string[];
  scientificContributionSummary: string;

  // Section F — Proposed Contribution
  proposedContribution: string;

  // Section G — Declarations
  confirmValidInstructor: boolean;
  confirmInformationAccurate: boolean;
  confirmWillingToContribute: boolean;
  consentForScreening: boolean;
}

export interface SanitizedLeadershipEntry {
  roleCode: LeadershipRoleCode;
  roleLabel: string;
  customRoleTitle: string | null;
  tenureText: string;
}

export interface SanitizedNominationData {
  fullName: string;
  dateOfBirth: string;
  currentDesignation: string;
  institutionName: string;
  city: string;
  stateOrUt: string;
  zone: ZoneName;
  email: string;
  normalizedEmail: string;
  mobileWhatsapp: string;
  iapMembershipNumber: string | null;
  alsInstructorId: string;
  yearBecameAlsInstructor: number;

  isTemporaryImPathway: boolean;
  imAlsCourseVenue: string | null;
  imAlsCourseDirector: string | null;

  appliedExecutiveBoard: boolean;
  appliedScientificBoard: boolean;
  executivePositions: ExecutivePositionCode[];
  executiveFirstPreference: ExecutivePositionCode | null;
  scientificPositions: ScientificPositionCode[];
  scientificFirstPreference: ScientificPositionCode | null;

  hasPreviousLeadership: boolean;
  leadershipEntries: SanitizedLeadershipEntry[];

  courseContribution: {
    yearsActiveAlsInstructor: number;
    alsInstructorCoursesLifetime: number;
    alsInstructorCoursesLast2Years: number;
    alsDirectorCoursesLifetime: number;
    alsDirectorCoursesLast2Years: number;
    alsCoordinatorCoursesLifetime: number;
    alsCoordinatorCoursesLast2Years: number;
    cprBlsProviderCoursesLifetime: number;
    cprBlsProviderCoursesLast2Years: number;
    cprBlsMassAwarenessCoursesLifetime: number;
    cprBlsMassAwarenessCoursesLast2Years: number;
    otherOrganizationalContributions: string | null;
  } | null;

  scientificPathway: ScientificPathwayCode | null;
  scientificContributionAreas: string[];
  scientificContributionSummary: string | null;

  proposedContribution: string;

  declarationsAccepted: boolean;
}

export interface NominationValidationResult {
  isValid: boolean;
  fieldErrors: Record<string, string>;
  errors: string[];
  sanitizedData?: SanitizedNominationData;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_EXEC_CODES = new Set<string>(EXECUTIVE_BOARD_POSITIONS.map((p) => p.code));
const VALID_SCI_CODES = new Set<string>(SCIENTIFIC_BOARD_POSITIONS.map((p) => p.code));
const VALID_LEADERSHIP_CODES = new Set<string>(LEADERSHIP_ROLE_OPTIONS.map((r) => r.code));
const VALID_PATHWAY_CODES = new Set<string>(SCIENTIFIC_PATHWAY_OPTIONS.map((p) => p.code));
const VALID_AREA_CODES = new Set<string>(SCIENTIFIC_CONTRIBUTION_AREAS.map((a) => a.code));
const VALID_STATES = new Set<string>(INDIA_STATES_WITH_ZONES.map((s) => s.name));
const VALID_ZONES = new Set<string>(INDIA_ZONES);
const IM_ALLOWED_EXEC_SET = new Set<string>(IM_ALLOWED_EXECUTIVE_POSITION_CODES);

/**
 * Counts words cleanly using whitespace separation.
 */
export function countWords(text: string | null | undefined): number {
  if (!text) return 0;
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function parseNonNegativeInt(
  raw: string | number | null | undefined
): number | null {
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (!/^\d+$/.test(str)) return null;
  const num = parseInt(str, 10);
  if (isNaN(num) || num < 0) return null;
  return num;
}

function normalizeMobile(raw: string): string {
  return raw.replace(/[\s\-().]/g, "").trim();
}

function isValidMobile(raw: string): boolean {
  const cleaned = normalizeMobile(raw);
  // Accepts 10-digit Indian mobile (6-9 start) or +91 / international 10-15 digits
  return /^(\+?\d{10,15})$/.test(cleaned) && cleaned.replace(/^\+/, "").length >= 10;
}

/**
 * Validates and sanitizes the complete IAP ALS-BLS Group Self-Nomination payload.
 * Used identically on client (pre-review) and server (API submission).
 */
export function validateNominationPayload(
  payload: Partial<NominationFormPayload>,
  options?: { includeOptionalScientificForExecOnly?: boolean }
): NominationValidationResult {
  const fieldErrors: Record<string, string> = {};
  const errors: string[] = [];

  const addError = (field: string, message: string) => {
    if (!fieldErrors[field]) {
      fieldErrors[field] = message;
      errors.push(message);
    }
  };

  if (!payload || typeof payload !== "object") {
    return {
      isValid: false,
      fieldErrors: { _form: "Invalid application payload." },
      errors: ["Invalid application payload."],
    };
  }

  // -------------------------------------------------------------------------
  // SECTION A — BASIC INFORMATION
  // -------------------------------------------------------------------------
  const fullName = (payload.fullName || "").trim();
  if (fullName.length < 2 || fullName.length > 160) {
    addError(
      "fullName",
      "Please enter your full name (between 2 and 160 characters)."
    );
  }

  const dateOfBirth = (payload.dateOfBirth || "").trim();
  if (!dateOfBirth) {
    addError("dateOfBirth", "Please enter your date of birth.");
  } else {
    const dob = new Date(dateOfBirth);
    const today = new Date();
    if (isNaN(dob.getTime()) || dob >= today || dob.getFullYear() < 1920) {
      addError("dateOfBirth", "Please enter a valid date of birth.");
    }
  }

  const currentDesignation = (payload.currentDesignation || "").trim();
  if (currentDesignation.length < 2 || currentDesignation.length > 180) {
    addError(
      "currentDesignation",
      "Please enter your current designation (between 2 and 180 characters)."
    );
  }

  const institutionName = (payload.institutionName || "").trim();
  if (institutionName.length < 2 || institutionName.length > 240) {
    addError(
      "institutionName",
      "Please enter your institution or organization (between 2 and 240 characters)."
    );
  }

  const city = (payload.city || "").trim();
  if (city.length < 2 || city.length > 120) {
    addError("city", "Please enter your city (between 2 and 120 characters).");
  }

  const stateOrUt = (payload.stateOrUt || "").trim();
  if (!stateOrUt || !VALID_STATES.has(stateOrUt)) {
    addError("stateOrUt", "Please select your State or Union Territory.");
  }

  const expectedZone = stateOrUt ? getDefaultZoneForState(stateOrUt) : "";
  const rawZone = (payload.zone || "").trim();
  const zone = rawZone || expectedZone;

  if (!zone || !VALID_ZONES.has(zone)) {
    addError("zone", "Please select a valid State/UT to derive your IAP Zone.");
  } else if (expectedZone && zone !== expectedZone) {
    addError(
      "zone",
      `Invalid State–Zone combination: ${stateOrUt} belongs to ${expectedZone}.`
    );
  }

  const email = (payload.email || "").trim();
  const normalizedEmail = email.toLowerCase();
  if (!email || email.length > 180 || !EMAIL_REGEX.test(email)) {
    addError("email", "Please enter a valid email address.");
  }

  const mobileRaw = (payload.mobileWhatsapp || "").trim();
  if (!mobileRaw || !isValidMobile(mobileRaw)) {
    addError(
      "mobileWhatsapp",
      "Please enter a valid 10-digit Mobile / WhatsApp number."
    );
  }

  const isTemporaryImPathway = Boolean(payload.imPathway);
  const rawAlsInstructorId = (payload.alsInstructorId || "").trim();
  const alsInstructorId = isTemporaryImPathway
    ? "TMP-IM-PENDING"
    : rawAlsInstructorId;

  if (!isTemporaryImPathway) {
    if (alsInstructorId.toUpperCase().startsWith("TMP-IM-")) {
      addError(
        "alsInstructorId",
        "Temporary IM IDs are generated automatically only when submitting via the Continue with Temporary IM ID pathway."
      );
    } else if (alsInstructorId.length < 2 || alsInstructorId.length > 80) {
      addError(
        "alsInstructorId",
        "Please enter your ALS Instructor identification/registration number."
      );
    }
  }

  const currentYear = new Date().getFullYear();
  const yearNum = parseNonNegativeInt(payload.yearBecameAlsInstructor);
  if (yearNum === null || yearNum < 1980 || yearNum > currentYear) {
    addError(
      "yearBecameAlsInstructor",
      isTemporaryImPathway
        ? `Please enter a valid year of attending the ALS Instructor Course (1980–${currentYear}).`
        : `Please enter a valid year between 1980 and ${currentYear}.`
    );
  }

  const imAlsCourseVenue = isTemporaryImPathway
    ? (payload.imAlsCourseVenue || "").trim()
    : "";
  const imAlsCourseDirector = isTemporaryImPathway
    ? (payload.imAlsCourseDirector || "").trim()
    : "";

  if (isTemporaryImPathway) {
    if (imAlsCourseVenue.length < 2 || imAlsCourseVenue.length > 200) {
      addError(
        "imAlsCourseVenue",
        "Please enter the ALS Instructor Course venue (between 2 and 200 characters)."
      );
    }
    if (imAlsCourseDirector.length < 2 || imAlsCourseDirector.length > 160) {
      addError(
        "imAlsCourseDirector",
        "Please enter the Name of Course Director (between 2 and 160 characters)."
      );
    }
  }

  // -------------------------------------------------------------------------
  // SECTION B — BOARD AND POSITION PREFERENCES
  // -------------------------------------------------------------------------
  const appliedExecutiveBoard = Boolean(payload.appliedExecutiveBoard);
  const appliedScientificBoard = Boolean(payload.appliedScientificBoard);

  if (!appliedExecutiveBoard && !appliedScientificBoard) {
    addError(
      "boardSelection",
      "Please select at least one Board (Executive Board, Scientific Board, or both)."
    );
  }

  // Conditional IAP Membership Number validation:
  // Mandatory when applying for Executive Board; optional for Scientific Board-only.
  const iapMembershipNumber = (payload.iapMembershipNumber || "").trim();
  if (iapMembershipNumber.length > 80) {
    addError(
      "iapMembershipNumber",
      "IAP Membership Number must not exceed 80 characters."
    );
  } else if (appliedExecutiveBoard && iapMembershipNumber.length < 2) {
    addError(
      "iapMembershipNumber",
      "IAP Membership Number is mandatory when applying for any Executive Board position."
    );
  }

  const execPositions = Array.isArray(payload.executivePositions)
    ? Array.from(
        new Set(
          payload.executivePositions.filter((c) => VALID_EXEC_CODES.has(c))
        )
      )
    : [];
  let executiveFirstPreference: ExecutivePositionCode | null = null;

  if (appliedExecutiveBoard) {
    if (execPositions.length === 0) {
      addError(
        "executivePositions",
        "Please select at least one Executive Board position."
      );
    } else if (
      isTemporaryImPathway &&
      execPositions.some((code) => !IM_ALLOWED_EXEC_SET.has(code))
    ) {
      addError(
        "executivePositions",
        "Temporary IM ID applicants may only apply for School CPR Programme Coordinator, Nursing ALS Coordinator, or Scientific Board positions unless explicitly approved."
      );
    } else {
      const pref = payload.executiveFirstPreference || "";
      if (!pref || !execPositions.includes(pref as ExecutivePositionCode)) {
        addError(
          "executiveFirstPreference",
          "Please choose your first-preference Executive Board position from your selected positions."
        );
      } else {
        executiveFirstPreference = pref as ExecutivePositionCode;
      }
    }
  }

  const sciPositions = Array.isArray(payload.scientificPositions)
    ? Array.from(
        new Set(
          payload.scientificPositions.filter((c) => VALID_SCI_CODES.has(c))
        )
      )
    : [];
  let scientificFirstPreference: ScientificPositionCode | null = null;

  if (appliedScientificBoard) {
    if (sciPositions.length === 0) {
      addError(
        "scientificPositions",
        "Please select at least one Scientific Board position."
      );
    } else {
      const pref = payload.scientificFirstPreference || "";
      if (!pref || !sciPositions.includes(pref as ScientificPositionCode)) {
        addError(
          "scientificFirstPreference",
          "Please choose your first-preference Scientific Board position from your selected positions."
        );
      } else {
        scientificFirstPreference = pref as ScientificPositionCode;
      }
    }
  }

  // -------------------------------------------------------------------------
  // SECTION C — PREVIOUS LEADERSHIP EXPERIENCE
  // -------------------------------------------------------------------------
  const leadershipSelectedNone = Boolean(payload.leadershipSelectedNone);
  const rawLeadership = Array.isArray(payload.leadershipExperiences)
    ? payload.leadershipExperiences
    : [];
  const leadershipEntries: SanitizedLeadershipEntry[] = [];

  if (!leadershipSelectedNone && rawLeadership.length > 0) {
    for (const item of rawLeadership) {
      if (!item || !VALID_LEADERSHIP_CODES.has(item.roleCode) || item.roleCode === "NONE") {
        continue;
      }
      const roleMeta = LEADERSHIP_ROLE_OPTIONS.find((r) => r.code === item.roleCode);
      const customRoleTitle =
        item.roleCode === "OTHER_LEADERSHIP_RESPONSIBILITY"
          ? (item.customRoleTitle || "").trim() || null
          : null;

      if (
        item.roleCode === "OTHER_LEADERSHIP_RESPONSIBILITY" &&
        !customRoleTitle
      ) {
        addError(
          `leadership_custom_${item.roleCode}`,
          "Please specify the title/details for 'Other leadership responsibility'."
        );
      }

      const tenures = Array.isArray(item.tenures) ? item.tenures : [];
      const nonEmptyTenures = tenures
        .map((t) => (t?.tenureText || "").trim())
        .filter(Boolean);

      if (nonEmptyTenures.length === 0) {
        addError(
          `leadership_tenure_${item.roleCode}`,
          `Please enter the year or tenure for ${roleMeta?.label || item.roleCode}.`
        );
      } else {
        for (const tText of nonEmptyTenures) {
          leadershipEntries.push({
            roleCode: item.roleCode,
            roleLabel: roleMeta?.label || item.roleCode,
            customRoleTitle,
            tenureText: tText,
          });
        }
      }
    }
  } else if (!leadershipSelectedNone && rawLeadership.length === 0 && appliedExecutiveBoard) {
    addError(
      "leadershipSection",
      "Please select any previous IAP ALS–BLS leadership position(s) or choose 'None'."
    );
  }

  // -------------------------------------------------------------------------
  // SECTION D — EXECUTIVE BOARD EXPERIENCE
  // -------------------------------------------------------------------------
  let courseContribution: SanitizedNominationData["courseContribution"] = null;

  if (appliedExecutiveBoard) {
    const yearsActive = parseNonNegativeInt(payload.yearsActiveAlsInstructor);
    const instLife = parseNonNegativeInt(payload.alsInstructorCoursesLifetime);
    const inst2Yr = parseNonNegativeInt(payload.alsInstructorCoursesLast2Years);
    const dirLife = parseNonNegativeInt(payload.alsDirectorCoursesLifetime);
    const dir2Yr = parseNonNegativeInt(payload.alsDirectorCoursesLast2Years);
    const coordLife = parseNonNegativeInt(payload.alsCoordinatorCoursesLifetime);
    const coord2Yr = parseNonNegativeInt(payload.alsCoordinatorCoursesLast2Years);
    const cprProvLife = parseNonNegativeInt(payload.cprBlsProviderCoursesLifetime);
    const cprProv2Yr = parseNonNegativeInt(payload.cprBlsProviderCoursesLast2Years);
    const cprMassLife = parseNonNegativeInt(payload.cprBlsMassAwarenessCoursesLifetime);
    const cprMass2Yr = parseNonNegativeInt(payload.cprBlsMassAwarenessCoursesLast2Years);

    if (yearsActive === null) {
      addError(
        "yearsActiveAlsInstructor",
        "Enter a valid whole number (0 or more) for years of active contribution."
      );
    }

    const coursePairs: Array<{
      lifeKey: string;
      last2Key: string;
      lifeVal: number | null;
      last2Val: number | null;
      label: string;
    }> = [
      {
        lifeKey: "alsInstructorCoursesLifetime",
        last2Key: "alsInstructorCoursesLast2Years",
        lifeVal: instLife,
        last2Val: inst2Yr,
        label: "ALS Courses Conducted (as Instructor)",
      },
      {
        lifeKey: "alsDirectorCoursesLifetime",
        last2Key: "alsDirectorCoursesLast2Years",
        lifeVal: dirLife,
        last2Val: dir2Yr,
        label: "ALS Courses Conducted (as Course Director)",
      },
      {
        lifeKey: "alsCoordinatorCoursesLifetime",
        last2Key: "alsCoordinatorCoursesLast2Years",
        lifeVal: coordLife,
        last2Val: coord2Yr,
        label: "ALS Courses Conducted (as Course Coordinator)",
      },
      {
        lifeKey: "cprBlsProviderCoursesLifetime",
        last2Key: "cprBlsProviderCoursesLast2Years",
        lifeVal: cprProvLife,
        last2Val: cprProv2Yr,
        label: "CPR/BLS Provider Courses Conducted (as Course Coordinator)",
      },
      {
        lifeKey: "cprBlsMassAwarenessCoursesLifetime",
        last2Key: "cprBlsMassAwarenessCoursesLast2Years",
        lifeVal: cprMassLife,
        last2Val: cprMass2Yr,
        label: "CPR/BLS Mass Awareness Courses Conducted (as Course Coordinator)",
      },
    ];

    for (const pair of coursePairs) {
      if (pair.lifeVal === null) {
        addError(
          pair.lifeKey,
          `Enter a valid whole number (0 or more) for total lifetime ${pair.label}.`
        );
      }
      if (pair.last2Val === null) {
        addError(
          pair.last2Key,
          `Enter a valid whole number (0 or more) for preceding 2 years ${pair.label}.`
        );
      } else if (pair.lifeVal !== null && pair.last2Val > pair.lifeVal) {
        addError(
          pair.last2Key,
          `Preceding 2-year count for ${pair.label} cannot exceed total lifetime contribution.`
        );
      }
    }

    const otherOrg = (payload.otherOrganizationalContributions || "").trim();
    if (
      otherOrg &&
      countWords(otherOrg) > WORD_LIMITS.otherOrganizationalContributions
    ) {
      addError(
        "otherOrganizationalContributions",
        `Other organizational contributions must not exceed ${WORD_LIMITS.otherOrganizationalContributions} words.`
      );
    }

    if (
      yearsActive !== null &&
      instLife !== null &&
      inst2Yr !== null &&
      dirLife !== null &&
      dir2Yr !== null &&
      coordLife !== null &&
      coord2Yr !== null &&
      cprProvLife !== null &&
      cprProv2Yr !== null &&
      cprMassLife !== null &&
      cprMass2Yr !== null
    ) {
      courseContribution = {
        yearsActiveAlsInstructor: yearsActive,
        alsInstructorCoursesLifetime: instLife,
        alsInstructorCoursesLast2Years: inst2Yr,
        alsDirectorCoursesLifetime: dirLife,
        alsDirectorCoursesLast2Years: dir2Yr,
        alsCoordinatorCoursesLifetime: coordLife,
        alsCoordinatorCoursesLast2Years: coord2Yr,
        cprBlsProviderCoursesLifetime: cprProvLife,
        cprBlsProviderCoursesLast2Years: cprProv2Yr,
        cprBlsMassAwarenessCoursesLifetime: cprMassLife,
        cprBlsMassAwarenessCoursesLast2Years: cprMass2Yr,
        otherOrganizationalContributions: otherOrg || null,
      };
    }
  }

  // -------------------------------------------------------------------------
  // SECTION E — SCIENTIFIC BOARD EXPERIENCE
  // -------------------------------------------------------------------------
  const sciAreas = Array.isArray(payload.scientificContributionAreas)
    ? Array.from(
        new Set(
          payload.scientificContributionAreas.filter((a) => VALID_AREA_CODES.has(a))
        )
      )
    : [];
  const sciSummary = (payload.scientificContributionSummary || "").trim();
  let scientificPathway: ScientificPathwayCode | null = null;

  const shouldValidateScientific =
    appliedScientificBoard ||
    Boolean(
      options?.includeOptionalScientificForExecOnly ||
        payload.scientificPathway ||
        sciAreas.length > 0 ||
        sciSummary.length > 0
    );

  if (shouldValidateScientific) {
    if (appliedScientificBoard) {
      if (
        !payload.scientificPathway ||
        !VALID_PATHWAY_CODES.has(payload.scientificPathway)
      ) {
        addError(
          "scientificPathway",
          "Please select your nomination pathway for the Scientific Board."
        );
      } else {
        scientificPathway = payload.scientificPathway as ScientificPathwayCode;
      }

      if (sciAreas.length === 0) {
        addError(
          "scientificContributionAreas",
          "Please select at least one relevant scientific contribution area."
        );
      }

      if (!sciSummary) {
        addError(
          "scientificContributionSummary",
          "Please briefly describe your most significant scientific and academic contributions."
        );
      }
    } else if (
      payload.scientificPathway &&
      VALID_PATHWAY_CODES.has(payload.scientificPathway)
    ) {
      scientificPathway = payload.scientificPathway as ScientificPathwayCode;
    }

    if (
      sciSummary &&
      countWords(sciSummary) > WORD_LIMITS.scientificContributionSummary
    ) {
      addError(
        "scientificContributionSummary",
        `Scientific and academic contributions summary must not exceed ${WORD_LIMITS.scientificContributionSummary} words.`
      );
    }
  }

  // -------------------------------------------------------------------------
  // SECTION F — PROPOSED CONTRIBUTION
  // -------------------------------------------------------------------------
  const proposedContribution = (payload.proposedContribution || "").trim();
  if (!proposedContribution) {
    addError(
      "proposedContribution",
      "Please describe how you propose to contribute to the IAP ALS–BLS Group."
    );
  } else if (
    countWords(proposedContribution) > WORD_LIMITS.proposedContribution
  ) {
    addError(
      "proposedContribution",
      `Proposed contribution must not exceed ${WORD_LIMITS.proposedContribution} words.`
    );
  }

  // -------------------------------------------------------------------------
  // SECTION G — DECLARATIONS
  // -------------------------------------------------------------------------
  if (!payload.confirmValidInstructor) {
    addError(
      "confirmValidInstructor",
      isTemporaryImPathway
        ? "Please confirm your Instructor under Monitoring (IM) status declaration."
        : "Please confirm that you are a valid IAP ALS Instructor."
    );
  }
  if (!payload.confirmInformationAccurate) {
    addError(
      "confirmInformationAccurate",
      "Please confirm that the information provided is accurate and verifiable."
    );
  }
  if (!payload.confirmWillingToContribute) {
    addError(
      "confirmWillingToContribute",
      "Please confirm your willingness to contribute actively if selected."
    );
  }
  if (!payload.consentForScreening) {
    addError(
      "consentForScreening",
      "Please provide consent for nomination screening, verification, and selection."
    );
  }

  const isValid = errors.length === 0;
  if (!isValid || !yearNum) {
    return { isValid: false, fieldErrors, errors };
  }

  return {
    isValid: true,
    fieldErrors: {},
    errors: [],
    sanitizedData: {
      fullName,
      dateOfBirth,
      currentDesignation,
      institutionName,
      city,
      stateOrUt,
      zone: zone as ZoneName,
      email,
      normalizedEmail,
      mobileWhatsapp: normalizeMobile(mobileRaw),
      iapMembershipNumber: iapMembershipNumber || null,
      alsInstructorId,
      yearBecameAlsInstructor: yearNum,
      isTemporaryImPathway,
      imAlsCourseVenue: isTemporaryImPathway ? imAlsCourseVenue : null,
      imAlsCourseDirector: isTemporaryImPathway ? imAlsCourseDirector : null,
      appliedExecutiveBoard,
      appliedScientificBoard,
      executivePositions: execPositions,
      executiveFirstPreference,
      scientificPositions: sciPositions,
      scientificFirstPreference,
      hasPreviousLeadership: !leadershipSelectedNone && leadershipEntries.length > 0,
      leadershipEntries,
      courseContribution,
      scientificPathway,
      scientificContributionAreas: sciAreas,
      scientificContributionSummary: sciSummary || null,
      proposedContribution,
      declarationsAccepted: true,
    },
  };
}

