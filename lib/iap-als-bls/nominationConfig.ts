import { STATES_AND_ZONES, ZONES, type ZoneName } from "@/lib/indiaLocationMap";

export type { ZoneName };

/**
 * Configurable Nomination Cycle Settings
 * Distinguishes the fixed 2027-2028 Executive Board tenure from continuing
 * Scientific Board membership with staggered renewal.
 */
export const NOMINATION_CYCLE_CONFIG = {
  cycleId: process.env.NEXT_PUBLIC_IAP_NOMINATION_CYCLE || "2027-2028",
  cycleLabel: "IAP ALS–BLS Group Nominations",
  executiveBoardTenure: "2027–2028",
  executiveBoardTenureCode: "2027-2028",
  scientificBoardMembershipLabel:
    "Continuing membership with staggered renewal",
  scientificBoardMembershipCode: "CONTINUING_STAGGERED",
} as const;

export const WORD_LIMITS = {
  otherOrganizationalContributions: 100,
  scientificContributionSummary: 200,
  proposedContribution: 150,
} as const;

export type ExecutivePositionCode =
  | "JOINT_NATIONAL_CONVENER"
  | "JOINT_ZONAL_COORDINATOR"
  | "STATE_COORDINATOR"
  | "SCHOOL_CPR_PROGRAMME_COORDINATOR"
  | "NURSING_ALS_COORDINATOR";

export type ScientificPositionCode =
  | "CHAIRPERSON_SCIENTIFIC_BOARD"
  | "CO_CHAIR_BLS_TASK_FORCE"
  | "CO_CHAIR_ALS_TASK_FORCE"
  | "MEMBER_BLS_TASK_FORCE"
  | "MEMBER_ALS_TASK_FORCE";

export type LeadershipRoleCode =
  | "NATIONAL_CONVENER"
  | "JOINT_NATIONAL_CONVENER"
  | "ZONAL_COORDINATOR"
  | "JOINT_ZONAL_COORDINATOR"
  | "STATE_COORDINATOR"
  | "OTHER_LEADERSHIP_RESPONSIBILITY"
  | "NONE";

export type ScientificPathwayCode =
  | "LEADERSHIP_EXPERIENCE"
  | "SCIENTIFIC_ACADEMIC_CONTRIBUTION"
  | "BOTH";

export interface PositionOption<T extends string> {
  code: T;
  label: string;
  scopeHint?: "NATIONAL" | "ZONAL" | "STATE" | "PROGRAMME";
  description?: string;
}

/**
 * Executive Board (2027–2028) positions.
 * Note: National Convener and Zonal Coordinator are intentionally excluded
 * as they follow the established succession mechanism.
 */
export const EXECUTIVE_BOARD_POSITIONS: PositionOption<ExecutivePositionCode>[] = [
  {
    code: "JOINT_NATIONAL_CONVENER",
    label: "Joint National Convener",
    scopeHint: "NATIONAL",
  },
  {
    code: "JOINT_ZONAL_COORDINATOR",
    label: "Joint Zonal Coordinator",
    scopeHint: "ZONAL",
  },
  {
    code: "STATE_COORDINATOR",
    label: "State Coordinator (including Union Territories)",
    scopeHint: "STATE",
  },
  {
    code: "SCHOOL_CPR_PROGRAMME_COORDINATOR",
    label: "School CPR Programme Coordinator",
    scopeHint: "PROGRAMME",
  },
  {
    code: "NURSING_ALS_COORDINATOR",
    label: "Nursing ALS Coordinator",
    scopeHint: "PROGRAMME",
  },
];

/**
 * Executive Board positions accessible under the Temporary IM ID pathway.
 * National/Zonal/State operational leadership roles remain restricted unless explicitly approved.
 */
export const IM_ALLOWED_EXECUTIVE_POSITION_CODES: ReadonlyArray<ExecutivePositionCode> =
  ["SCHOOL_CPR_PROGRAMME_COORDINATOR", "NURSING_ALS_COORDINATOR"];

export const IM_DECLARATION_VALID_STATUS_LABEL =
  "I confirm that I am an Instructor under Monitoring (IM) in the IAP ALS–BLS Group and understand that this Temporary IM ID is for nomination screening purposes only and does not confer full ALS Instructor status or certification.";

/**
 * Scientific Board positions.
 * Continuing scientific membership (not a fixed two-year term).
 */
export const SCIENTIFIC_BOARD_POSITIONS: PositionOption<ScientificPositionCode>[] = [
  {
    code: "CHAIRPERSON_SCIENTIFIC_BOARD",
    label: "Chairperson, Scientific Board",
  },
  {
    code: "CO_CHAIR_BLS_TASK_FORCE",
    label: "Co-Chair, BLS Task Force",
  },
  {
    code: "CO_CHAIR_ALS_TASK_FORCE",
    label: "Co-Chair, ALS Task Force",
  },
  {
    code: "MEMBER_BLS_TASK_FORCE",
    label: "Member, BLS Task Force",
  },
  {
    code: "MEMBER_ALS_TASK_FORCE",
    label: "Member, ALS Task Force",
  },
];

export const LEADERSHIP_ROLE_OPTIONS: Array<{
  code: LeadershipRoleCode;
  label: string;
}> = [
  { code: "NATIONAL_CONVENER", label: "National Convener" },
  { code: "JOINT_NATIONAL_CONVENER", label: "Joint National Convener" },
  { code: "ZONAL_COORDINATOR", label: "Zonal Coordinator" },
  { code: "JOINT_ZONAL_COORDINATOR", label: "Joint Zonal Coordinator" },
  { code: "STATE_COORDINATOR", label: "State Coordinator" },
  {
    code: "OTHER_LEADERSHIP_RESPONSIBILITY",
    label: "Other leadership responsibility",
  },
  { code: "NONE", label: "None" },
];

export const SCIENTIFIC_PATHWAY_OPTIONS: Array<{
  code: ScientificPathwayCode;
  label: string;
}> = [
  {
    code: "LEADERSHIP_EXPERIENCE",
    label: "Previous experience as National Convener, Zonal Coordinator or State Coordinator",
  },
  {
    code: "SCIENTIFIC_ACADEMIC_CONTRIBUTION",
    label: "Scientific and academic contribution",
  },
  {
    code: "BOTH",
    label: "Both",
  },
];

export const SCIENTIFIC_CONTRIBUTION_AREAS: Array<{
  code: string;
  label: string;
}> = [
  {
    code: "RESUSCITATION_GUIDELINE_DEVELOPMENT",
    label: "Resuscitation guideline development",
  },
  {
    code: "MANUAL_DEVELOPMENT",
    label: "Provider or instructor manual development",
  },
  {
    code: "CURRICULUM_RESOURCE_DEVELOPMENT",
    label: "Curriculum and educational resource development",
  },
  {
    code: "RESEARCH_AND_PUBLICATIONS",
    label: "Resuscitation research and publications",
  },
  {
    code: "QUALITY_IMPROVEMENT_ACCREDITATION",
    label: "Quality improvement and accreditation",
  },
  {
    code: "DIGITAL_LEARNING_INNOVATION",
    label: "Digital learning and educational innovation",
  },
  {
    code: "COLLABORATIONS",
    label: "National or international scientific collaborations",
  },
  {
    code: "OTHER_SCIENTIFIC_CONTRIBUTION",
    label: "Other relevant scientific contributions",
  },
];

export const DECLARATIONS = [
  {
    key: "confirmValidInstructor",
    label: "I confirm that I am a valid IAP ALS Instructor.",
  },
  {
    key: "confirmInformationAccurate",
    label:
      "I confirm that the information provided is accurate and may be verified by the IAP ALS–BLS Group.",
  },
  {
    key: "confirmWillingToContribute",
    label:
      "If selected, I am willing to contribute actively to the responsibilities of the position.",
  },
  {
    key: "consentForScreening",
    label:
      "I consent to the use of this information for nomination screening, verification and selection by authorized representatives of the IAP ALS–BLS Group.",
  },
] as const;

/**
 * States/UTs to Zone mapping sourced from existing lib/indiaLocationMap.ts.
 * Pending official confirmation against the IAP ALS-BLS Group constitution
 * (specifically Central Zone coverage of Andhra Pradesh & Telangana and North-East grouping).
 */
export const INDIA_ZONES: ZoneName[] = [...ZONES];

export const INDIA_STATES_WITH_ZONES: Array<{ name: string; zone: ZoneName }> =
  STATES_AND_ZONES.map((item) => ({
    name: item.name,
    zone: item.zone,
  })).sort((a, b) => a.name.localeCompare(b.name));

export function getDefaultZoneForState(stateName: string): ZoneName | "" {
  const match = STATES_AND_ZONES.find(
    (item) => item.name.toLowerCase() === stateName.trim().toLowerCase()
  );
  return match ? match.zone : "";
}

