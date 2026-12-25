"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  NOMINATION_CYCLE_CONFIG,
  WORD_LIMITS,
  EXECUTIVE_BOARD_POSITIONS,
  SCIENTIFIC_BOARD_POSITIONS,
  LEADERSHIP_ROLE_OPTIONS,
  SCIENTIFIC_PATHWAY_OPTIONS,
  SCIENTIFIC_CONTRIBUTION_AREAS,
  DECLARATIONS,
  INDIA_STATES_WITH_ZONES,
  getDefaultZoneForState,
  IM_ALLOWED_EXECUTIVE_POSITION_CODES,
  IM_DECLARATION_VALID_STATUS_LABEL,
  type ExecutivePositionCode,
  type ScientificPositionCode,
  type LeadershipRoleCode,
} from "@/lib/iap-als-bls/nominationConfig";
import {
  countWords,
  validateNominationPayload,
  type NominationFormPayload,
  type LeadershipSelectionInput,
} from "@/lib/iap-als-bls/nominationValidation";

const INITIAL_FORM_STATE: NominationFormPayload = {
  fullName: "",
  dateOfBirth: "",
  currentDesignation: "",
  institutionName: "",
  city: "",
  stateOrUt: "",
  zone: "",
  email: "",
  mobileWhatsapp: "",
  iapMembershipNumber: "",
  alsInstructorId: "",
  yearBecameAlsInstructor: "",
  imPathway: false,
  imAlsCourseVenue: "",
  imAlsCourseDirector: "",

  appliedExecutiveBoard: false,
  appliedScientificBoard: false,
  executivePositions: [],
  executiveFirstPreference: "",
  scientificPositions: [],
  scientificFirstPreference: "",

  leadershipSelectedNone: false,
  leadershipExperiences: [],

  yearsActiveAlsInstructor: "",
  alsInstructorCoursesLifetime: "",
  alsInstructorCoursesLast2Years: "",
  alsDirectorCoursesLifetime: "",
  alsDirectorCoursesLast2Years: "",
  alsCoordinatorCoursesLifetime: "",
  alsCoordinatorCoursesLast2Years: "",
  cprBlsProviderCoursesLifetime: "",
  cprBlsProviderCoursesLast2Years: "",
  cprBlsMassAwarenessCoursesLifetime: "",
  cprBlsMassAwarenessCoursesLast2Years: "",
  otherOrganizationalContributions: "",

  scientificPathway: "",
  scientificContributionAreas: [],
  scientificContributionSummary: "",

  proposedContribution: "",

  confirmValidInstructor: false,
  confirmInformationAccurate: false,
  confirmWillingToContribute: false,
  consentForScreening: false,
};

function SectionHeader({
  badge,
  title,
  subtitle,
}: {
  badge: string;
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="border-b border-slate-200 pb-3.5 mb-5">
      <span className="inline-block text-[11px] font-bold uppercase tracking-[0.14em] text-teal-800 bg-teal-50 border border-teal-200/80 rounded px-2 py-0.5 mb-1.5">
        {badge}
      </span>
      <h2 className="text-lg sm:text-xl font-bold text-[#0f2942]">{title}</h2>
      {subtitle && (
        <p className="mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">
          {subtitle}
        </p>
      )}
    </div>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-1.5 text-xs font-medium text-red-700">
      {message}
    </p>
  );
}

function WordCounter({ text, maxWords }: { text: string; maxWords: number }) {
  const words = countWords(text);
  const isOver = words > maxWords;
  const isNear = !isOver && words >= Math.floor(maxWords * 0.85);

  return (
    <div className="mt-1.5 flex items-center justify-between text-xs">
      <span className="text-slate-500">Maximum {maxWords} words</span>
      <span
        className={`font-semibold tabular-nums ${
          isOver
            ? "text-red-700"
            : isNear
            ? "text-amber-700"
            : "text-slate-600"
        }`}
      >
        {words} / {maxWords} words
      </span>
    </div>
  );
}

function inputClasses(hasError: boolean): string {
  return `w-full rounded-lg border px-3.5 py-2.5 text-sm text-slate-900 bg-white placeholder:text-slate-400 transition focus:outline-none focus:ring-2 ${
    hasError
      ? "border-red-500 focus:border-red-600 focus:ring-red-200"
      : "border-slate-300 focus:border-[#0f2942] focus:ring-teal-700/20"
  }`;
}

const NOMINATION_DRAFT_STORAGE_KEY = "iap_nomination_return_draft_v1";

interface SubmissionReceipt {
  referenceNumber: string;
  nominationCycle: string;
  submittedAt: string;
  boardsApplied: string[];
  positionsApplied: string[];
  executiveFirstPreferenceLabel: string | null;
  scientificFirstPreferenceLabel: string | null;
  acknowledgementEmailSent: boolean;
  isTemporaryImPathway?: boolean;
  temporaryImInstructorId?: string | null;
  verificationStatusLabel?: string | null;
}

export default function SelfNominationForm({
  portalOpen = false,
}: {
  portalOpen?: boolean;
}) {
  const [form, setForm] = useState<NominationFormPayload>(INITIAL_FORM_STATE);
  const [honeypotWebsite, setHoneypotWebsite] = useState<string>("");
  const [showOptionalScientificForExecOnly, setShowOptionalScientificForExecOnly] =
    useState<boolean>(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [summaryErrors, setSummaryErrors] = useState<string[]>([]);
  const [isReviewMode, setIsReviewMode] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<SubmissionReceipt | null>(null);
  const [copiedRef, setCopiedRef] = useState<boolean>(false);
  const submittingRef = useRef<boolean>(false);

  // Eligible ALS Instructor ID lookup disclosure state (does not authenticate/grant profile access)
  const [lookupOpen, setLookupOpen] = useState<boolean>(false);
  const [lookupQuery, setLookupQuery] = useState<string>("");
  const [lookupLoading, setLookupLoading] = useState<boolean>(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupNotFoundMsg, setLookupNotFoundMsg] = useState<string | null>(null);
  const [lookupMatches, setLookupMatches] = useState<
    Array<{
      instructorName: string;
      instructorId: string;
      state: string;
      zone: string;
      qualificationYear: number;
    }>
  >([]);
  const [lookupTotalMatches, setLookupTotalMatches] = useState<number>(0);
  const [lookupHasMore, setLookupHasMore] = useState<boolean>(false);
  const [profilePopulateNotice, setProfilePopulateNotice] = useState<string | null>(
    null
  );

  // Restore nomination draft if returning from Instructor Profile Confirmation without PII in URLs
  useEffect(() => {
    try {
      const savedRaw = window.sessionStorage.getItem(NOMINATION_DRAFT_STORAGE_KEY);
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw) as {
          form?: Partial<NominationFormPayload>;
          showOptionalScientificForExecOnly?: boolean;
        };
        if (parsed?.form && typeof parsed.form === "object") {
          setForm((prev) => ({ ...prev, ...parsed.form }));
        }
        if (typeof parsed?.showOptionalScientificForExecOnly === "boolean") {
          setShowOptionalScientificForExecOnly(
            parsed.showOptionalScientificForExecOnly
          );
        }
      }
    } catch {
      // Ignore unavailable/corrupted session storage
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get("profileReturn") === "1") {
      window.history.replaceState({}, "", "/iap-als-bls/self-nomination");
      fetch("/api/iap-als-bls/instructor-profile/me")
        .then(async (res) => {
          if (!res.ok) return null;
          return res.json().catch(() => null);
        })
        .then((d) => {
          if (d?.success && d?.profile) {
            const p = d.profile as {
              category?: string;
              instructorId?: string | null;
              temporaryInstructorId?: string | null;
              idYear?: number | null;
              email?: string | null;
            };
            if (p.category === "ALS") {
              const returnedId = p.instructorId || p.temporaryInstructorId || "";
              if (returnedId) {
                setForm((prev) => ({
                  ...prev,
                  alsInstructorId: returnedId,
                  ...(!p.instructorId && p.email
                    ? { email: p.email }
                    : !prev.email.trim() && p.email
                    ? { email: p.email }
                    : {}),
                  ...(p.idYear && p.idYear > 0
                    ? { yearBecameAlsInstructor: String(p.idYear) }
                    : {}),
                }));
                setProfilePopulateNotice(
                  p.instructorId
                    ? `Populated verified ALS Instructor ID (${returnedId}) from your Instructor Profile.`
                    : `Populated temporary ALS Instructor ID (${returnedId} — pending administrative verification) issued to your verified email (${p.email || ""}). Please ensure your Email Address in Section A matches your verified email.`
                );
              }
            }
          }
        })
        .catch(() => {});
    }
  }, []);

  const handleGoToInstructorProfileUpdate = () => {
    try {
      window.sessionStorage.setItem(
        NOMINATION_DRAFT_STORAGE_KEY,
        JSON.stringify({
          form,
          showOptionalScientificForExecOnly,
        })
      );
      window.sessionStorage.setItem("iap_profile_return_source", "nomination");
    } catch {
      // Proceed even if sessionStorage is unavailable
    }
    window.location.href = "/iap-als-bls/instructor-profile?source=nomination";
  };

  const imAllowedExecSet = useMemo(
    () => new Set<ExecutivePositionCode>(IM_ALLOWED_EXECUTIVE_POSITION_CODES),
    []
  );

  const handleActivateTemporaryImPathway = () => {
    setLookupOpen(false);
    setProfilePopulateNotice(null);
    setForm((prev) => {
      const filteredExec = prev.executivePositions.filter((c) =>
        imAllowedExecSet.has(c)
      );
      const filteredPref =
        prev.executiveFirstPreference &&
        imAllowedExecSet.has(prev.executiveFirstPreference)
          ? prev.executiveFirstPreference
          : filteredExec.length === 1
          ? filteredExec[0]
          : "";
      return {
        ...prev,
        imPathway: true,
        alsInstructorId: "",
        executivePositions: filteredExec,
        executiveFirstPreference: filteredPref,
      };
    });
    clearFieldError("alsInstructorId");
    clearFieldError("executivePositions");
    clearFieldError("executiveFirstPreference");
    clearFieldError("confirmValidInstructor");
  };

  const handleExitTemporaryImPathway = () => {
    setForm((prev) => ({
      ...prev,
      imPathway: false,
      imAlsCourseVenue: "",
      imAlsCourseDirector: "",
    }));
    clearFieldError("imAlsCourseVenue");
    clearFieldError("imAlsCourseDirector");
    clearFieldError("confirmValidInstructor");
  };

  const openInstructorLookup = () => {
    setLookupOpen((prev) => {
      const next = !prev;
      if (next) {
        setLookupError(null);
        setLookupNotFoundMsg(null);
      }
      return next;
    });
  };

  const handleInstructorLookup = async () => {
    const trimmed = lookupQuery.trim();
    if (!trimmed) {
      setLookupError(
        "Please enter an Instructor Name, 10-digit Mobile Number, or Email address."
      );
      setLookupNotFoundMsg(null);
      setLookupMatches([]);
      setLookupTotalMatches(0);
      setLookupHasMore(false);
      return;
    }

    if (trimmed.includes("@") && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
      setLookupError(
        "Please enter a valid email address, 10-digit mobile number, or instructor name."
      );
      setLookupNotFoundMsg(null);
      setLookupMatches([]);
      setLookupTotalMatches(0);
      setLookupHasMore(false);
      return;
    }

    setLookupLoading(true);
    setLookupError(null);
    setLookupNotFoundMsg(null);
    setLookupMatches([]);
    setLookupTotalMatches(0);
    setLookupHasMore(false);

    try {
      const res = await fetch("/api/iap-als-bls/instructor-lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: trimmed }),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok || !data?.success) {
        setLookupError(
          data?.message ||
            "Unable to complete lookup right now. Please enter your ALS Instructor ID manually."
        );
        return;
      }

      if (data.found && Array.isArray(data.matches) && data.matches.length > 0) {
        setLookupMatches(
          data.matches.map((m: Record<string, unknown>) => ({
            instructorName: String(m.instructorName || ""),
            instructorId: String(m.instructorId || ""),
            state: String(m.state || ""),
            zone: String(m.zone || ""),
            qualificationYear: Number(m.qualificationYear || 0),
          }))
        );
        setLookupTotalMatches(Number(data.totalMatches || data.matches.length));
        setLookupHasMore(Boolean(data.hasMore));
      } else {
        setLookupNotFoundMsg(
          data.message ||
            "No matching confirmed ALS Instructor record was found. Please check the Name, Mobile Number, or Email entered, or enter your existing ALS Instructor ID manually."
        );
      }
    } catch {
      setLookupError(
        "Network error while looking up your ALS Instructor ID. You may enter your ID manually."
      );
    } finally {
      setLookupLoading(false);
    }
  };

  const handleSelectLookedUpInstructor = (match: {
    instructorName: string;
    instructorId: string;
    state: string;
    zone: string;
    qualificationYear: number;
  }) => {
    setForm((prev) => ({
      ...prev,
      alsInstructorId: match.instructorId,
      ...(match.qualificationYear > 0
        ? { yearBecameAlsInstructor: String(match.qualificationYear) }
        : {}),
    }));
    clearFieldError("alsInstructorId");
    if (match.qualificationYear > 0) {
      clearFieldError("yearBecameAlsInstructor");
    }
    setLookupOpen(false);
  };

  const isExecutiveOnly =
    form.appliedExecutiveBoard && !form.appliedScientificBoard;
  const showSectionD = form.appliedExecutiveBoard;
  const showSectionE =
    form.appliedScientificBoard ||
    (isExecutiveOnly && showOptionalScientificForExecOnly);

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const updateField = <K extends keyof NominationFormPayload>(
    key: K,
    value: NominationFormPayload[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    clearFieldError(String(key));
  };

  const handleStateChange = (newState: string) => {
    const autoZone = getDefaultZoneForState(newState);
    setForm((prev) => ({
      ...prev,
      stateOrUt: newState,
      zone: autoZone || prev.zone,
    }));
    clearFieldError("stateOrUt");
    if (autoZone) clearFieldError("zone");
  };

  const handleBoardToggle = (board: "executive" | "scientific", checked: boolean) => {
    setForm((prev) => {
      if (board === "executive") {
        return {
          ...prev,
          appliedExecutiveBoard: checked,
          executivePositions: checked ? prev.executivePositions : [],
          executiveFirstPreference: checked ? prev.executiveFirstPreference : "",
        };
      }
      return {
        ...prev,
        appliedScientificBoard: checked,
        scientificPositions: checked ? prev.scientificPositions : [],
        scientificFirstPreference: checked ? prev.scientificFirstPreference : "",
      };
    });
    clearFieldError("boardSelection");
    if (!checked && board === "executive") {
      clearFieldError("iapMembershipNumber");
      clearFieldError("executivePositions");
      clearFieldError("executiveFirstPreference");
    }
    if (!checked && board === "scientific") {
      clearFieldError("scientificPositions");
      clearFieldError("scientificFirstPreference");
      clearFieldError("scientificPathway");
      clearFieldError("scientificContributionAreas");
      clearFieldError("scientificContributionSummary");
    }
  };

  const toggleExecutivePosition = (code: ExecutivePositionCode) => {
    setForm((prev) => {
      const exists = prev.executivePositions.includes(code);
      const nextPositions = exists
        ? prev.executivePositions.filter((c) => c !== code)
        : [...prev.executivePositions, code];

      let nextPref = prev.executiveFirstPreference;
      if (nextPositions.length === 1) {
        nextPref = nextPositions[0];
      } else if (!nextPositions.includes(nextPref as ExecutivePositionCode)) {
        nextPref = "";
      }

      return {
        ...prev,
        executivePositions: nextPositions,
        executiveFirstPreference: nextPref,
      };
    });
    clearFieldError("executivePositions");
    clearFieldError("executiveFirstPreference");
  };

  const toggleScientificPosition = (code: ScientificPositionCode) => {
    setForm((prev) => {
      const exists = prev.scientificPositions.includes(code);
      const nextPositions = exists
        ? prev.scientificPositions.filter((c) => c !== code)
        : [...prev.scientificPositions, code];

      let nextPref = prev.scientificFirstPreference;
      if (nextPositions.length === 1) {
        nextPref = nextPositions[0];
      } else if (!nextPositions.includes(nextPref as ScientificPositionCode)) {
        nextPref = "";
      }

      return {
        ...prev,
        scientificPositions: nextPositions,
        scientificFirstPreference: nextPref,
      };
    });
    clearFieldError("scientificPositions");
    clearFieldError("scientificFirstPreference");
  };

  const toggleLeadershipNone = (checked: boolean) => {
    setForm((prev) => ({
      ...prev,
      leadershipSelectedNone: checked,
      leadershipExperiences: checked ? [] : prev.leadershipExperiences,
    }));
    clearFieldError("leadershipSection");
  };

  const toggleLeadershipRole = (roleCode: LeadershipRoleCode) => {
    if (roleCode === "NONE") {
      toggleLeadershipNone(!form.leadershipSelectedNone);
      return;
    }

    setForm((prev) => {
      const exists = prev.leadershipExperiences.some(
        (item) => item.roleCode === roleCode
      );
      let nextList: LeadershipSelectionInput[];
      if (exists) {
        nextList = prev.leadershipExperiences.filter(
          (item) => item.roleCode !== roleCode
        );
      } else {
        nextList = [
          ...prev.leadershipExperiences,
          {
            roleCode,
            customRoleTitle: "",
            tenures: [
              {
                id: `${roleCode}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                tenureText: "",
              },
            ],
          },
        ];
      }

      return {
        ...prev,
        leadershipSelectedNone: false,
        leadershipExperiences: nextList,
      };
    });
    clearFieldError("leadershipSection");
    clearFieldError(`leadership_tenure_${roleCode}`);
    clearFieldError(`leadership_custom_${roleCode}`);
  };

  const addTenureRow = (roleCode: LeadershipRoleCode) => {
    setForm((prev) => ({
      ...prev,
      leadershipExperiences: prev.leadershipExperiences.map((item) =>
        item.roleCode === roleCode
          ? {
              ...item,
              tenures: [
                ...item.tenures,
                {
                  id: `${roleCode}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  tenureText: "",
                },
              ],
            }
          : item
      ),
    }));
  };

  const updateTenureText = (
    roleCode: LeadershipRoleCode,
    tenureId: string,
    text: string
  ) => {
    setForm((prev) => ({
      ...prev,
      leadershipExperiences: prev.leadershipExperiences.map((item) =>
        item.roleCode === roleCode
          ? {
              ...item,
              tenures: item.tenures.map((t) =>
                t.id === tenureId ? { ...t, tenureText: text } : t
              ),
            }
          : item
      ),
    }));
    clearFieldError(`leadership_tenure_${roleCode}`);
  };

  const removeTenureRow = (roleCode: LeadershipRoleCode, tenureId: string) => {
    setForm((prev) => ({
      ...prev,
      leadershipExperiences: prev.leadershipExperiences.map((item) =>
        item.roleCode === roleCode && item.tenures.length > 1
          ? {
              ...item,
              tenures: item.tenures.filter((t) => t.id !== tenureId),
            }
          : item
      ),
    }));
  };

  const updateCustomLeadershipTitle = (
    roleCode: LeadershipRoleCode,
    title: string
  ) => {
    setForm((prev) => ({
      ...prev,
      leadershipExperiences: prev.leadershipExperiences.map((item) =>
        item.roleCode === roleCode ? { ...item, customRoleTitle: title } : item
      ),
    }));
    clearFieldError(`leadership_custom_${roleCode}`);
  };

  const toggleScientificArea = (areaCode: string) => {
    setForm((prev) => {
      const exists = prev.scientificContributionAreas.includes(areaCode);
      return {
        ...prev,
        scientificContributionAreas: exists
          ? prev.scientificContributionAreas.filter((a) => a !== areaCode)
          : [...prev.scientificContributionAreas, areaCode],
      };
    });
    clearFieldError("scientificContributionAreas");
  };

  const selectedExecutivePositionObjects = useMemo(
    () =>
      EXECUTIVE_BOARD_POSITIONS.filter((pos) =>
        form.executivePositions.includes(pos.code)
      ),
    [form.executivePositions]
  );

  const selectedScientificPositionObjects = useMemo(
    () =>
      SCIENTIFIC_BOARD_POSITIONS.filter((pos) =>
        form.scientificPositions.includes(pos.code)
      ),
    [form.scientificPositions]
  );

  const handleReviewApplication = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const validation = validateNominationPayload(form, {
      includeOptionalScientificForExecOnly:
        isExecutiveOnly && showOptionalScientificForExecOnly,
    });

    if (!validation.isValid) {
      setFieldErrors(validation.fieldErrors);
      setSummaryErrors(validation.errors);
      setIsReviewMode(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    setFieldErrors({});
    setSummaryErrors([]);
    setIsReviewMode(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleFinalSubmit = async () => {
    if (!portalOpen || submittingRef.current || isSubmitting) {
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const response = await fetch("/api/iap-als-bls/self-nomination", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...form,
          _hpWebsite: honeypotWebsite,
        }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok || !data?.success) {
        if (data?.fieldErrors && typeof data.fieldErrors === "object") {
          setFieldErrors(data.fieldErrors);
          setSummaryErrors(
            Array.isArray(data.errors) ? data.errors : [data.message || "Validation failed."]
          );
          setIsReviewMode(false);
        }
        setSubmitError(
          data?.message ||
            "Unable to submit your application right now. Your entered information has been preserved."
        );
        return;
      }

      setReceipt(data.receipt);
      try {
        window.sessionStorage.removeItem(NOMINATION_DRAFT_STORAGE_KEY);
        window.sessionStorage.removeItem("iap_profile_return_source");
      } catch {
        // ignore storage errors
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setSubmitError(
        "A network error occurred while submitting your application. Your entered details have been preserved—please try again."
      );
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleCopyReference = async () => {
    if (!receipt?.referenceNumber) return;
    try {
      await navigator.clipboard.writeText(receipt.referenceNumber);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2500);
    } catch {
      // Clipboard API unavailable
    }
  };

  // ---------------------------------------------------------------------------
  // SUBMITTED ACKNOWLEDGEMENT RECEIPT VIEW
  // ---------------------------------------------------------------------------
  if (receipt) {
    return (
      <div
        className="rounded-xl border border-teal-200 bg-white p-6 sm:p-8 shadow-2xs space-y-6"
        data-testid="nomination-acknowledgement-panel"
      >
        <div className="space-y-2 border-b border-slate-200 pb-5">
          <span className="inline-block text-[11px] font-bold uppercase tracking-[0.14em] text-teal-900 bg-teal-50 border border-teal-200 rounded px-2.5 py-0.5">
            Submission Confirmed
          </span>
          <h2 className="text-xl sm:text-2xl font-bold text-[#0f2942]">
            Thank you for submitting your Expression of Interest to the IAP ALS–BLS Group.
          </h2>
          <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
            Your self-nomination has been successfully received and will be reviewed by the authorized selection committee.
          </p>
          <p className="text-xs sm:text-sm font-medium text-slate-600">
            Submission of an Expression of Interest does not guarantee selection.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <span className="text-xs font-medium text-slate-500 block">
                  {receipt.isTemporaryImPathway
                    ? "Temporary IM ID (Generated for Nomination)"
                    : ""}
                </span>
                {receipt.isTemporaryImPathway && receipt.temporaryImInstructorId && (
                  <div className="mb-2">
                    <span
                      data-testid="temporary-im-id-badge"
                      className="inline-block font-mono text-base sm:text-lg font-black text-amber-950 bg-amber-100 border border-amber-300 rounded-md px-3 py-1"
                    >
                      {receipt.temporaryImInstructorId}
                    </span>
                    <span className="mt-1.5 block text-xs font-bold text-amber-900">
                      Status: {receipt.verificationStatusLabel || "IM — Credential Verification Pending"}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-slate-600">
                      This temporary IM ID is for nomination screening purposes only and does not confer certified full ALS Instructor status or certification.
                    </span>
                  </div>
                )}
              </div>
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">
                  Nomination Reference Number
                </span>
              <span
                className="mt-1 inline-block font-mono text-lg sm:text-xl font-bold text-[#0f2942]"
                data-testid="nomination-reference-number"
              >
                {receipt.referenceNumber}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <button
                type="button"
                onClick={handleCopyReference}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition cursor-pointer"
              >
                {copiedRef ? "Copied Reference" : "Copy Reference"}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-lg border border-[#0f2942] bg-[#0f2942] px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 hover:border-teal-800 transition cursor-pointer"
              >
                Print Acknowledgement
              </button>
            </div>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-xs font-medium text-slate-500">
                Board(s) Applied For
              </dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {receipt.boardsApplied.join(", ")}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">
                Submitted On
              </dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {new Date(receipt.submittedAt).toLocaleString("en-IN", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs font-medium text-slate-500">
                Position(s) Applied For
              </dt>
              <dd className="mt-1">
                <ul className="list-disc pl-5 space-y-1 text-slate-800 font-medium">
                  {receipt.positionsApplied.map((pos) => (
                    <li key={pos}>{pos}</li>
                  ))}
                </ul>
              </dd>
            </div>
          </dl>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">
          {receipt.acknowledgementEmailSent
            ? "An acknowledgement email containing your nomination reference has been dispatched to your registered email address."
            : "Please retain or print your Nomination Reference Number above for your records."}
        </p>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // PRE-SUBMISSION COMPLETE REVIEW MODE
  // ---------------------------------------------------------------------------
  if (isReviewMode) {
    const pathwayLabel =
      SCIENTIFIC_PATHWAY_OPTIONS.find(
        (p) => p.code === form.scientificPathway
      )?.label || "Not provided";

    const selectedAreaLabels = SCIENTIFIC_CONTRIBUTION_AREAS.filter((area) =>
      form.scientificContributionAreas.includes(area.code)
    ).map((a) => a.label);

    return (
      <div className="space-y-6" data-testid="nomination-review-panel">
        {/* Review Banner */}
        <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-teal-900 bg-teal-100 border border-teal-300 rounded px-2 py-0.5 mb-1">
                Application Review
              </span>
              <h2 className="text-lg sm:text-xl font-bold text-[#0f2942]">
                Review Your Complete Expression of Interest
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-700">
                Please verify all entered information carefully. You may return to edit any section before final submission.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsReviewMode(false)}
              className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 transition cursor-pointer shrink-0"
            >
              &larr; Edit Application
            </button>
          </div>
        </div>

        {/* Summary Sections */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-7 space-y-6 shadow-2xs">
          {/* Basic Information */}
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#0f2942] border-b border-slate-200 pb-2 mb-3">
              Section A &mdash; Basic Information
            </h3>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
              <div>
                <dt className="text-xs font-medium text-slate-500">Full Name</dt>
                <dd className="font-semibold text-slate-900">{form.fullName}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Date of Birth</dt>
                <dd className="font-semibold text-slate-900">{form.dateOfBirth}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Current Designation</dt>
                <dd className="font-semibold text-slate-900">{form.currentDesignation}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Institution / Organization</dt>
                <dd className="font-semibold text-slate-900">{form.institutionName}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">City &amp; State / UT</dt>
                <dd className="font-semibold text-slate-900">
                  {form.city}, {form.stateOrUt}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Zone</dt>
                <dd className="font-semibold text-slate-900">{form.zone}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Email Address</dt>
                <dd className="font-semibold text-slate-900">{form.email}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Mobile / WhatsApp</dt>
                <dd className="font-semibold text-slate-900">{form.mobileWhatsapp}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">IAP Membership Number</dt>
                <dd className="font-semibold text-slate-900">
                  {form.iapMembershipNumber.trim() || "Not provided (Optional for Scientific Board only)"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  {form.imPathway
                    ? "Temporary IM ID & Course Year (IM Pathway)"
                    : "ALS Instructor ID & Year Certified"}
                </dt>
                <dd className="font-semibold text-slate-900">
                  {form.imPathway ? (
                    <>
                      <span>TMP-IM-XXXXXX (Generated on submission)</span> &bull;{" "}
                      <span>Attended ALS Instructor Course: {form.yearBecameAlsInstructor}</span>
                      <div className="text-xs font-normal text-slate-600 mt-0.5">
                        Venue: {form.imAlsCourseVenue} &bull; Director: {form.imAlsCourseDirector}
                      </div>
                      <div className="text-xs font-semibold text-amber-900 mt-0.5">
                        Status: IM — Credential Verification Pending
                      </div>
                    </>
                  ) : (
                    <>
                      {form.alsInstructorId} (Since {form.yearBecameAlsInstructor})
                    </>
                  )}
                </dd>
              </div>
            </dl>
          </div>

          {/* Board & Position Preferences */}
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#0f2942] border-b border-slate-200 pb-2 mb-3">
              Section B &mdash; Board &amp; Position Preferences
            </h3>
            <div className="space-y-4 text-sm">
              {form.appliedExecutiveBoard && (
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
                    <span className="font-bold text-[#0f2942]">
                      Executive Board ({NOMINATION_CYCLE_CONFIG.executiveBoardTenure})
                    </span>
                    <span className="text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded px-2 py-0.5">
                      Fixed Two-Year Term
                    </span>
                  </div>
                  <ul className="space-y-1.5">
                    {selectedExecutivePositionObjects.map((pos) => (
                      <li key={pos.code} className="flex items-center justify-between gap-2">
                        <span className="text-slate-800">
                          {pos.label}
                          {pos.scopeHint === "ZONAL" && form.zone ? ` (${form.zone})` : ""}
                          {pos.scopeHint === "STATE" && form.stateOrUt ? ` (${form.stateOrUt})` : ""}
                        </span>
                        {form.executiveFirstPreference === pos.code && (
                          <span className="text-[11px] font-bold text-[#0f2942] bg-blue-50 border border-blue-200 rounded px-2 py-0.5">
                            1st Preference
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {form.appliedScientificBoard && (
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
                    <span className="font-bold text-[#0f2942]">Scientific Board</span>
                    <span className="text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded px-2 py-0.5">
                      {NOMINATION_CYCLE_CONFIG.scientificBoardMembershipLabel}
                    </span>
                  </div>
                  <ul className="space-y-1.5">
                    {selectedScientificPositionObjects.map((pos) => (
                      <li key={pos.code} className="flex items-center justify-between gap-2">
                        <span className="text-slate-800">{pos.label}</span>
                        {form.scientificFirstPreference === pos.code && (
                          <span className="text-[11px] font-bold text-[#0f2942] bg-blue-50 border border-blue-200 rounded px-2 py-0.5">
                            1st Preference
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* Section C */}
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#0f2942] border-b border-slate-200 pb-2 mb-3">
              Section C &mdash; Previous Leadership Experience
            </h3>
            {form.leadershipSelectedNone || form.leadershipExperiences.length === 0 ? (
              <p className="text-sm text-slate-600">None declared</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {form.leadershipExperiences.map((exp) => {
                  const roleLabel =
                    LEADERSHIP_ROLE_OPTIONS.find((r) => r.code === exp.roleCode)
                      ?.label || exp.roleCode;
                  return (
                    <li
                      key={exp.roleCode}
                      className="rounded-lg border border-slate-200 bg-slate-50/60 px-3.5 py-2.5"
                    >
                      <span className="font-semibold text-slate-900">
                        {roleLabel}
                        {exp.customRoleTitle ? `: ${exp.customRoleTitle}` : ""}
                      </span>
                      <div className="mt-1 text-xs text-slate-600">
                        Tenure(s):{" "}
                        {exp.tenures.map((t) => t.tenureText.trim()).join(", ")}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Section D */}
          {showSectionD && (
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-[#0f2942] border-b border-slate-200 pb-2 mb-3">
                Section D &mdash; Executive Board Experience
              </h3>
              <div className="mb-3 max-w-sm">
                <div className="rounded-lg border border-slate-200 p-3">
                  <span className="text-xs text-slate-500 block">
                    Years of active contribution as ALS instructor
                  </span>
                  <span className="font-bold text-slate-900">
                    {form.yearsActiveAlsInstructor} years
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="min-w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-3.5 py-2.5 font-semibold">Course / Role</th>
                      <th className="px-3.5 py-2.5 font-semibold">Total Lifetime</th>
                      <th className="px-3.5 py-2.5 font-semibold">Preceding 2 Years</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-slate-800">
                    <tr>
                      <td className="px-3.5 py-2.5 font-medium">
                        ALS Courses Conducted (as Instructor)
                      </td>
                      <td className="px-3.5 py-2.5">{form.alsInstructorCoursesLifetime}</td>
                      <td className="px-3.5 py-2.5">{form.alsInstructorCoursesLast2Years}</td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2.5 font-medium">
                        ALS Courses Conducted (as Course Director)
                      </td>
                      <td className="px-3.5 py-2.5">{form.alsDirectorCoursesLifetime}</td>
                      <td className="px-3.5 py-2.5">{form.alsDirectorCoursesLast2Years}</td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2.5 font-medium">
                        ALS Courses Conducted (as Course Coordinator)
                      </td>
                      <td className="px-3.5 py-2.5">{form.alsCoordinatorCoursesLifetime}</td>
                      <td className="px-3.5 py-2.5">{form.alsCoordinatorCoursesLast2Years}</td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2.5 font-medium">
                        CPR/BLS Provider Courses Conducted (as Course Coordinator)
                      </td>
                      <td className="px-3.5 py-2.5">{form.cprBlsProviderCoursesLifetime}</td>
                      <td className="px-3.5 py-2.5">{form.cprBlsProviderCoursesLast2Years}</td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2.5 font-medium">
                        CPR/BLS Mass Awareness Courses Conducted (as Course Coordinator)
                      </td>
                      <td className="px-3.5 py-2.5">{form.cprBlsMassAwarenessCoursesLifetime}</td>
                      <td className="px-3.5 py-2.5">{form.cprBlsMassAwarenessCoursesLast2Years}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {form.otherOrganizationalContributions.trim() && (
                <div className="mt-3 text-sm">
                  <span className="text-xs font-medium text-slate-500 block">
                    Other significant organizational contributions
                  </span>
                  <p className="mt-1 text-slate-800 whitespace-pre-line">
                    {form.otherOrganizationalContributions}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Section E */}
          {(form.appliedScientificBoard ||
            (isExecutiveOnly &&
              showOptionalScientificForExecOnly &&
              (form.scientificPathway ||
                selectedAreaLabels.length > 0 ||
                form.scientificContributionSummary.trim()))) && (
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-[#0f2942] border-b border-slate-200 pb-2 mb-3">
                Section E &mdash; Scientific Board Experience
              </h3>
              <div className="space-y-3 text-sm">
                <div>
                  <span className="text-xs font-medium text-slate-500 block">
                    Nomination Pathway
                  </span>
                  <p className="font-semibold text-slate-900">{pathwayLabel}</p>
                </div>
                {selectedAreaLabels.length > 0 && (
                  <div>
                    <span className="text-xs font-medium text-slate-500 block mb-1">
                      Relevant Scientific Contributions
                    </span>
                    <ul className="list-disc pl-5 text-slate-800 space-y-0.5">
                      {selectedAreaLabels.map((label) => (
                        <li key={label}>{label}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {form.scientificContributionSummary.trim() && (
                  <div>
                    <span className="text-xs font-medium text-slate-500 block">
                      Summary of Scientific &amp; Academic Contributions
                    </span>
                    <p className="mt-1 text-slate-800 whitespace-pre-line leading-relaxed">
                      {form.scientificContributionSummary}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Section F */}
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#0f2942] border-b border-slate-200 pb-2 mb-3">
              Section F &mdash; Proposed Contribution
            </h3>
            <p className="text-sm text-slate-800 whitespace-pre-line leading-relaxed">
              {form.proposedContribution}
            </p>
          </div>

          {/* Section G */}
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#0f2942] border-b border-slate-200 pb-2 mb-3">
              Section G &mdash; Confirmed Declarations
            </h3>
            <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700">
              {DECLARATIONS.map((dec) => (
                <li key={dec.key} className="flex items-start gap-2">
                  <span className="text-teal-700 font-bold">&#10003;</span>
                  <span>{dec.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Submission Control Panel */}
        <div
          className={`rounded-xl border p-5 sm:p-6 space-y-4 ${
            portalOpen
              ? "border-slate-200 bg-white shadow-2xs"
              : "border-amber-200 bg-amber-50/80"
          }`}
        >
          {submitError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-red-900 font-medium"
            >
              {submitError}
            </div>
          )}

          {!portalOpen && (
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-amber-950">
                Nomination Portal Currently Closed for Online Submission
              </h3>
              <p className="text-xs sm:text-sm text-amber-900 leading-relaxed">
                Online submissions are disabled pending final portal activation. No personal information has been stored or transmitted.
              </p>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                setSubmitError(null);
                setIsReviewMode(false);
              }}
              className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition cursor-pointer disabled:opacity-50"
            >
              &larr; Edit Application
            </button>

            {portalOpen ? (
              <button
                type="button"
                onClick={handleFinalSubmit}
                disabled={isSubmitting}
                data-testid="final-submit-button"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0f2942] hover:bg-teal-800 px-6 py-2.5 text-sm font-bold text-white transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed shadow-xs"
              >
                {isSubmitting && (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                )}
                <span>
                  {isSubmitting
                    ? "Submitting Expression of Interest..."
                    : "Submit Expression of Interest"}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled
                aria-disabled="true"
                className="inline-flex items-center justify-center rounded-lg bg-slate-300 px-6 py-2.5 text-sm font-bold text-slate-600 cursor-not-allowed"
              >
                Submission Closed Pending Activation
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // FORM EDIT MODE
  // ---------------------------------------------------------------------------
  return (
    <form
      onSubmit={handleReviewApplication}
      noValidate
      className="space-y-6 sm:space-y-8"
      data-testid="nomination-form"
    >
      {/* Anti-spam honeypot field (hidden from genuine applicants) */}
      <div className="sr-only" aria-hidden="true">
        <label htmlFor="_hpWebsite">Website</label>
        <input
          id="_hpWebsite"
          name="_hpWebsite"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={honeypotWebsite}
          onChange={(e) => setHoneypotWebsite(e.target.value)}
        />
      </div>

      {/* Validation Error Summary */}
      {summaryErrors.length > 0 && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 sm:p-5 text-sm text-red-900"
        >
          <p className="font-bold">
            Please review the following {summaryErrors.length} item(s) before proceeding:
          </p>
          <ul className="mt-2 list-disc pl-5 space-y-1 text-xs sm:text-sm">
            {summaryErrors.slice(0, 8).map((err, idx) => (
              <li key={idx}>{err}</li>
            ))}
            {summaryErrors.length > 8 && (
              <li>...and {summaryErrors.length - 8} additional field(s) highlighted below.</li>
            )}
          </ul>
        </div>
      )}

      {/* ================================================================= */}
      {/* SECTION A — BASIC INFORMATION                                     */}
      {/* ================================================================= */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-7 shadow-2xs">
        <SectionHeader
          badge="Section A"
          title="Basic Information"
          subtitle="All applicants must be valid IAP ALS Instructors. Basic details are captured once and apply across your selected board(s)."
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
          {/* Full Name */}
          <div className="sm:col-span-2">
            <label
              htmlFor="fullName"
              className="block text-sm font-semibold text-slate-800 mb-1.5"
            >
              Full Name <span className="text-red-600">*</span>
            </label>
            <input
              id="fullName"
              name="fullName"
              type="text"
              value={form.fullName}
              onChange={(e) => updateField("fullName", e.target.value)}
              placeholder="e.g., Dr. Ananya Sharma"
              className={inputClasses(Boolean(fieldErrors.fullName))}
            />
            <FieldError message={fieldErrors.fullName} />
          </div>

          {/* Date of Birth */}
          <div>
            <label
              htmlFor="dateOfBirth"
              className="block text-sm font-semibold text-slate-800 mb-1.5"
            >
              Date of Birth <span className="text-red-600">*</span>
            </label>
            <input
              id="dateOfBirth"
              name="dateOfBirth"
              type="date"
              value={form.dateOfBirth}
              onChange={(e) => updateField("dateOfBirth", e.target.value)}
              className={inputClasses(Boolean(fieldErrors.dateOfBirth))}
            />
            <FieldError message={fieldErrors.dateOfBirth} />
          </div>

          {/* Current Designation */}
          <div>
            <label
              htmlFor="currentDesignation"
              className="block text-sm font-semibold text-slate-800 mb-1.5"
            >
              Current Designation <span className="text-red-600">*</span>
            </label>
            <input
              id="currentDesignation"
              name="currentDesignation"
              type="text"
              value={form.currentDesignation}
              onChange={(e) => updateField("currentDesignation", e.target.value)}
              placeholder="e.g., Professor / Consultant Pediatrician"
              className={inputClasses(Boolean(fieldErrors.currentDesignation))}
            />
            <FieldError message={fieldErrors.currentDesignation} />
          </div>

          {/* Institution or Organization */}
          <div className="sm:col-span-2">
            <label
              htmlFor="institutionName"
              className="block text-sm font-semibold text-slate-800 mb-1.5"
            >
              Institution or Organization <span className="text-red-600">*</span>
            </label>
            <input
              id="institutionName"
              name="institutionName"
              type="text"
              value={form.institutionName}
              onChange={(e) => updateField("institutionName", e.target.value)}
              placeholder="Hospital, Medical College, or Clinical Institution"
              className={inputClasses(Boolean(fieldErrors.institutionName))}
            />
            <FieldError message={fieldErrors.institutionName} />
          </div>

          {/* City */}
          <div>
            <label
              htmlFor="city"
              className="block text-sm font-semibold text-slate-800 mb-1.5"
            >
              City <span className="text-red-600">*</span>
            </label>
            <input
              id="city"
              name="city"
              type="text"
              value={form.city}
              onChange={(e) => updateField("city", e.target.value)}
              placeholder="City"
              className={inputClasses(Boolean(fieldErrors.city))}
            />
            <FieldError message={fieldErrors.city} />
          </div>

          {/* State or Union Territory */}
          <div>
            <label
              htmlFor="stateOrUt"
              className="block text-sm font-semibold text-slate-800 mb-1.5"
            >
              State or Union Territory <span className="text-red-600">*</span>
            </label>
            <select
              id="stateOrUt"
              name="stateOrUt"
              value={form.stateOrUt}
              onChange={(e) => handleStateChange(e.target.value)}
              className={inputClasses(Boolean(fieldErrors.stateOrUt))}
            >
              <option value="">Select State or Union Territory</option>
              {INDIA_STATES_WITH_ZONES.map((st) => (
                <option key={st.name} value={st.name}>
                  {st.name}
                </option>
              ))}
            </select>
            <FieldError message={fieldErrors.stateOrUt} />
          </div>

          {/* Zone (Derived strictly from State/UT mapping) */}
          <div>
            <label
              htmlFor="zone"
              className="block text-sm font-semibold text-slate-800 mb-1.5"
            >
              Zone <span className="text-red-600">*</span>
            </label>
            <input
              id="zone"
              name="zone"
              type="text"
              readOnly
              aria-readonly="true"
              value={form.zone}
              placeholder="Derived automatically from State / UT"
              className={`${inputClasses(Boolean(fieldErrors.zone))} bg-slate-50 cursor-default`}
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Automatically derived from the selected State or Union Territory.
            </p>
            <FieldError message={fieldErrors.zone} />
          </div>

          {/* Email */}
          <div>
            <label
              htmlFor="email"
              className="block text-sm font-semibold text-slate-800 mb-1.5"
            >
              Email Address <span className="text-red-600">*</span>
            </label>
            <input
              id="email"
              name="email"
              type="email"
              value={form.email}
              onChange={(e) => updateField("email", e.target.value)}
              placeholder="name@example.com"
              className={inputClasses(Boolean(fieldErrors.email))}
            />
            <FieldError message={fieldErrors.email} />
          </div>

          {/* Mobile / WhatsApp */}
          <div>
            <label
              htmlFor="mobileWhatsapp"
              className="block text-sm font-semibold text-slate-800 mb-1.5"
            >
              Mobile / WhatsApp Number <span className="text-red-600">*</span>
            </label>
            <input
              id="mobileWhatsapp"
              name="mobileWhatsapp"
              type="tel"
              value={form.mobileWhatsapp}
              onChange={(e) => updateField("mobileWhatsapp", e.target.value)}
              placeholder="10-digit mobile number"
              className={inputClasses(Boolean(fieldErrors.mobileWhatsapp))}
            />
            <FieldError message={fieldErrors.mobileWhatsapp} />
          </div>

          {/* IAP Membership Number */}
          <div>
            <label
              htmlFor="iapMembershipNumber"
              className="block text-sm font-semibold text-slate-800 mb-1.5"
            >
              IAP Membership Number{" "}
              {form.appliedExecutiveBoard ? (
                <span className="text-red-600">*</span>
              ) : (
                <span className="text-xs font-normal text-slate-500">
                  (Mandatory for Executive Board; optional for Scientific Board only)
                </span>
              )}
            </label>
            <input
              id="iapMembershipNumber"
              name="iapMembershipNumber"
              type="text"
              value={form.iapMembershipNumber}
              onChange={(e) => updateField("iapMembershipNumber", e.target.value)}
              placeholder="e.g., L-12345"
              className={inputClasses(Boolean(fieldErrors.iapMembershipNumber))}
            />
            <FieldError message={fieldErrors.iapMembershipNumber} />
          </div>

          {/* Instructor ID, Year & Action Panel Grid */}
          <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5 items-start">
            {/* ALS Instructor ID or Temporary IM Pathway */}
            <div className="order-1 sm:col-start-1 sm:row-start-1 sm:row-span-2">
              {!form.imPathway ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="alsInstructorId"
                      className="block text-sm font-semibold text-slate-800"
                    >
                      ALS Instructor Identification / Registration Number{" "}
                      <span className="text-red-600">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={openInstructorLookup}
                      aria-expanded={lookupOpen}
                      className="text-xs font-semibold text-[#0f2942] hover:text-teal-800 underline underline-offset-2 cursor-pointer"
                    >
                      Find my Instructor ID
                    </button>
                  </div>
                  <input
                    id="alsInstructorId"
                    name="alsInstructorId"
                    type="text"
                    value={form.alsInstructorId}
                    onChange={(e) => {
                      updateField("alsInstructorId", e.target.value);
                      setProfilePopulateNotice(null);
                    }}
                    placeholder="Enter ALS Instructor ID"
                    className={inputClasses(Boolean(fieldErrors.alsInstructorId))}
                  />
                  <FieldError message={fieldErrors.alsInstructorId} />

                  {profilePopulateNotice && (
                    <p className="mt-1.5 rounded-md border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs font-medium text-teal-900">
                      {profilePopulateNotice}
                    </p>
                  )}
                </>
              ) : (
                <div
                  data-testid="temporary-im-active-panel"
                  className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block rounded bg-amber-100 border border-amber-300 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-950">
                        IM — Credential Verification Pending
                      </span>
                      <h3 className="mt-1 text-sm font-bold text-[#0f2942]">
                        Temporary IM ID Pathway Active
                      </h3>
                      <p className="text-xs text-slate-700 mt-0.5">
                        A unique identifier (<span className="font-mono font-bold">TMP-IM-XXXXXX</span>) will be generated automatically upon submission for nomination screening only. No email-link login is required.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleExitTemporaryImPathway}
                      className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline shrink-0 cursor-pointer"
                    >
                      Use ALS ID Instead
                    </button>
                  </div>

                  <div>
                    <label
                      htmlFor="imAlsCourseVenue"
                      className="block text-xs font-semibold text-slate-800 mb-1"
                    >
                      ALS Instructor Course Venue <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="imAlsCourseVenue"
                      name="imAlsCourseVenue"
                      type="text"
                      value={form.imAlsCourseVenue || ""}
                      onChange={(e) => updateField("imAlsCourseVenue", e.target.value)}
                      placeholder="Hospital / Institution / City"
                      className={inputClasses(Boolean(fieldErrors.imAlsCourseVenue))}
                    />
                    <FieldError message={fieldErrors.imAlsCourseVenue} />
                  </div>

                  <div>
                    <label
                      htmlFor="imAlsCourseDirector"
                      className="block text-xs font-semibold text-slate-800 mb-1"
                    >
                      Name of Course Director <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="imAlsCourseDirector"
                      name="imAlsCourseDirector"
                      type="text"
                      value={form.imAlsCourseDirector || ""}
                      onChange={(e) => updateField("imAlsCourseDirector", e.target.value)}
                      placeholder="Dr. Full Name"
                      className={inputClasses(Boolean(fieldErrors.imAlsCourseDirector))}
                    />
                    <FieldError message={fieldErrors.imAlsCourseDirector} />
                  </div>
                </div>
              )}

              {!form.imPathway && lookupOpen && (
                <div
                  role="region"
                  aria-label="Find my ALS Instructor ID"
                  className="mt-2.5 rounded-lg border border-sky-200 bg-sky-50/70 p-3.5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <label
                        htmlFor="lookupInstructorQuery"
                        className="block text-xs font-bold text-[#0f2942]"
                      >
                        Search Eligible ALS Instructor Records
                      </label>
                      <p className="text-[11px] text-slate-600">
                        Search confirmed ALS instructors by full or partial name, complete 10-digit mobile number, or registered email.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLookupOpen(false)}
                      className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer shrink-0"
                    >
                      Close
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      id="lookupInstructorQuery"
                      type="text"
                      value={lookupQuery}
                      onChange={(e) => {
                        setLookupQuery(e.target.value);
                        setLookupError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleInstructorLookup();
                        }
                      }}
                      placeholder="Search by Name, Mobile Number or Email"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                    />
                    <button
                      type="button"
                      onClick={handleInstructorLookup}
                      disabled={lookupLoading}
                      className="rounded-lg bg-[#0f2942] hover:bg-teal-800 disabled:bg-slate-400 px-3.5 py-2 text-xs font-bold text-white transition whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {lookupLoading ? "Searching..." : "Search"}
                    </button>
                  </div>

                  {lookupError && (
                    <p className="text-xs text-red-700 font-medium">{lookupError}</p>
                  )}

                  {lookupNotFoundMsg && (
                    <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950 leading-relaxed">
                      {lookupNotFoundMsg}
                    </p>
                  )}

                  {lookupMatches.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold text-slate-700">
                        {lookupMatches.length > 1
                          ? `Found ${lookupTotalMatches} matching records. Please select your record below:`
                          : "Matching confirmed ALS instructor record:"}
                      </p>

                      <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
                        {lookupMatches.map((match) => (
                          <div
                            key={match.instructorId}
                            className="rounded-md border border-teal-300 bg-white px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                          >
                            <div className="text-xs text-slate-800 space-y-0.5">
                              <p className="font-bold text-[#0f2942] text-sm">
                                {match.instructorName}
                              </p>
                              <p>
                                <span className="font-semibold text-slate-600">
                                  Instructor ID:{" "}
                                </span>
                                <span className="font-mono font-bold text-[#0f2942]">
                                  {match.instructorId}
                                </span>
                              </p>
                              <p className="text-[11px] text-slate-600">
                                <span>
                                  <strong className="text-slate-700">State:</strong>{" "}
                                  {match.state || "—"}
                                </span>
                                <span className="mx-2 text-slate-300">|</span>
                                <span>
                                  <strong className="text-slate-700">Zone:</strong>{" "}
                                  {match.zone || "—"}
                                </span>
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleSelectLookedUpInstructor(match)}
                              className="rounded-lg bg-teal-700 hover:bg-teal-800 px-3.5 py-1.5 text-xs font-bold text-white transition whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
                            >
                              Select Instructor
                            </button>
                          </div>
                        ))}
                      </div>

                      {lookupHasMore && (
                        <p className="text-[11px] text-slate-600">
                          Showing top 10 matches. Refine your search with full name, 10-digit mobile number, or email to narrow down results.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Year Became ALS Instructor / Year Attended ALS Course */}
            <div className="order-3 sm:order-2 sm:col-start-2 sm:row-start-1">
              <label
                htmlFor="yearBecameAlsInstructor"
                className="block text-sm font-semibold text-slate-800 mb-1.5"
              >
                {form.imPathway
                  ? "Year of Attending ALS Instructor Course"
                  : "Year of Becoming an IAP ALS Instructor"}{" "}
                <span className="text-red-600">*</span>
              </label>
              <input
                id="yearBecameAlsInstructor"
                name="yearBecameAlsInstructor"
                type="number"
                min={1980}
                max={new Date().getFullYear()}
                value={form.yearBecameAlsInstructor}
                onChange={(e) =>
                  updateField("yearBecameAlsInstructor", e.target.value)
                }
                placeholder="e.g., 2019"
                className={inputClasses(Boolean(fieldErrors.yearBecameAlsInstructor))}
              />
              <FieldError message={fieldErrors.yearBecameAlsInstructor} />
            </div>

            {/* Prominent Action Panel for Instructor Profile / Temporary ID */}
            {!form.imPathway && (
              <div
                data-testid="instructor-id-action-panel"
                className="order-2 sm:order-3 sm:col-start-2 sm:row-start-2 rounded-xl border border-teal-200 bg-teal-50/60 p-4 space-y-3 shadow-2xs"
              >
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-[#0f2942]">
                    Unable to find your Instructor ID?
                  </h3>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Update your instructor profile and obtain a temporary ID, if eligible.
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={handleGoToInstructorProfileUpdate}
                    className="w-full inline-flex items-center justify-center rounded-lg bg-teal-700 hover:bg-teal-800 px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-xs transition cursor-pointer"
                  >
                    Update Profile / Get Temporary ID
                  </button>
                  <div className="border-t border-teal-200/80 pt-2.5 space-y-1.5">
                    <p className="text-[11px] text-slate-600 leading-snug">
                      For Instructors under Monitoring (IM) without an Instructor ID or registered email access:
                    </p>
                    <button
                      type="button"
                      onClick={handleActivateTemporaryImPathway}
                      className="w-full inline-flex items-center justify-center rounded-lg bg-[#0f2942] hover:bg-slate-800 px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-xs transition cursor-pointer"
                    >
                      Continue with Temporary IM ID
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* SECTION B — BOARD AND POSITION PREFERENCES                        */}
      {/* ================================================================= */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-7 shadow-2xs space-y-6">
        <SectionHeader
          badge="Section B"
          title="Board and Position Preferences"
          subtitle="Select one or both boards. Scientific Board membership does not prevent an applicant from seeking an Executive Board position."
        />

        {/* Board Selection Checkboxes */}
        <div>
          <p className="text-sm font-semibold text-slate-800 mb-3">
            Select Board(s) to Apply For <span className="text-red-600">*</span>
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label
              className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer transition ${
                form.appliedExecutiveBoard
                  ? "border-[#0f2942] bg-slate-50 ring-1 ring-[#0f2942]/20"
                  : "border-slate-300 bg-white hover:border-slate-400"
              }`}
            >
              <input
                type="checkbox"
                name="boardExecutive"
                checked={form.appliedExecutiveBoard}
                onChange={(e) => handleBoardToggle("executive", e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0f2942] focus:ring-[#0f2942]"
              />
              <div>
                <span className="block text-sm font-bold text-[#0f2942]">
                  Executive Board ({NOMINATION_CYCLE_CONFIG.executiveBoardTenure})
                </span>
                <span className="mt-0.5 block text-xs text-slate-600">
                  Governance and operational leadership for the 2027&ndash;2028 term.
                </span>
              </div>
            </label>

            <label
              className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer transition ${
                form.appliedScientificBoard
                  ? "border-teal-700 bg-teal-50/40 ring-1 ring-teal-700/20"
                  : "border-slate-300 bg-white hover:border-slate-400"
              }`}
            >
              <input
                type="checkbox"
                name="boardScientific"
                checked={form.appliedScientificBoard}
                onChange={(e) => handleBoardToggle("scientific", e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
              />
              <div>
                <span className="block text-sm font-bold text-[#0f2942]">
                  Scientific Board
                </span>
                <span className="mt-0.5 block text-xs text-slate-600">
                  Guidelines, manuals, curriculum, quality improvement and research.
                </span>
              </div>
            </label>
          </div>
          <FieldError message={fieldErrors.boardSelection} />
        </div>

        {/* Conditional Executive Board Positions */}
        {form.appliedExecutiveBoard && (
          <div
            className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5 space-y-4"
            data-testid="executive-board-positions-panel"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <h3 className="text-base font-bold text-[#0f2942]">
                Executive Board ({NOMINATION_CYCLE_CONFIG.executiveBoardTenure})
              </h3>
              <span className="text-xs font-medium text-slate-600">
                National Convener &amp; Zonal Coordinator follow succession rules
              </span>
            </div>

            {form.imPathway && (
              <p className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950 font-medium">
                Temporary IM ID Pathway: Applicants may apply for School CPR Programme Coordinator, Nursing ALS Coordinator, or Scientific Board positions. Other Executive Board leadership roles remain restricted unless explicitly approved.
              </p>
            )}

            <div>
              <p className="text-sm font-semibold text-slate-800 mb-2.5">
                Select Position(s) <span className="text-red-600">*</span>
              </p>
              <div className="space-y-2.5">
                {EXECUTIVE_BOARD_POSITIONS.map((pos) => {
                  const isChecked = form.executivePositions.includes(pos.code);
                  const isRestrictedForIm =
                    Boolean(form.imPathway) && !imAllowedExecSet.has(pos.code);
                  const scopeLabel =
                    pos.scopeHint === "ZONAL"
                      ? form.zone
                        ? `Zone: ${form.zone}`
                        : "Uses your selected Zone"
                      : pos.scopeHint === "STATE"
                      ? form.stateOrUt
                        ? `State/UT: ${form.stateOrUt}`
                        : "Uses your selected State/UT"
                      : null;

                  return (
                    <label
                      key={pos.code}
                      className={`flex items-start sm:items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 transition ${
                        isRestrictedForIm
                          ? "border-slate-200 bg-slate-100/80 opacity-60 cursor-not-allowed"
                          : isChecked
                          ? "border-[#0f2942] bg-white cursor-pointer"
                          : "border-slate-200 bg-white/70 hover:bg-white cursor-pointer"
                      }`}
                    >
                      <span className="flex items-start sm:items-center gap-2.5 text-sm text-slate-800">
                        <input
                          type="checkbox"
                          disabled={isRestrictedForIm}
                          checked={isChecked}
                          onChange={() => toggleExecutivePosition(pos.code)}
                          className="mt-0.5 sm:mt-0 h-4 w-4 rounded border-slate-300 text-[#0f2942] focus:ring-[#0f2942] disabled:cursor-not-allowed"
                        />
                        <span className="font-medium">{pos.label}</span>
                      </span>

                      {isRestrictedForIm ? (
                        <span className="text-[11px] font-semibold text-amber-900 bg-amber-100 border border-amber-300 rounded px-2 py-0.5 shrink-0">
                          Restricted (IM Pathway)
                        </span>
                      ) : (
                        scopeLabel && (
                          <span className="text-[11px] font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded px-2 py-0.5 shrink-0">
                            {scopeLabel}
                          </span>
                        )
                      )}
                    </label>
                  );
                })}
              </div>
              <FieldError message={fieldErrors.executivePositions} />
            </div>

            {selectedExecutivePositionObjects.length > 0 && (
              <div>
                <label
                  htmlFor="executiveFirstPreference"
                  className="block text-sm font-semibold text-slate-800 mb-1.5"
                >
                  First-Preference Executive Board Position{" "}
                  <span className="text-red-600">*</span>
                </label>
                <select
                  id="executiveFirstPreference"
                  value={form.executiveFirstPreference}
                  onChange={(e) =>
                    updateField(
                      "executiveFirstPreference",
                      e.target.value as ExecutivePositionCode | ""
                    )
                  }
                  className={inputClasses(
                    Boolean(fieldErrors.executiveFirstPreference)
                  )}
                >
                  <option value="">Select your first preference</option>
                  {selectedExecutivePositionObjects.map((pos) => (
                    <option key={pos.code} value={pos.code}>
                      {pos.label}
                    </option>
                  ))}
                </select>
                <FieldError message={fieldErrors.executiveFirstPreference} />
              </div>
            )}
          </div>
        )}

        {/* Conditional Scientific Board Positions */}
        {form.appliedScientificBoard && (
          <div
            className="rounded-xl border border-teal-200/80 bg-teal-50/30 p-4 sm:p-5 space-y-4"
            data-testid="scientific-board-positions-panel"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <h3 className="text-base font-bold text-[#0f2942]">
                Scientific Board
              </h3>
              <span className="text-xs font-medium text-teal-900">
                {NOMINATION_CYCLE_CONFIG.scientificBoardMembershipLabel}
              </span>
            </div>

            <div>
              <p className="text-sm font-semibold text-slate-800 mb-2.5">
                Select Position(s) <span className="text-red-600">*</span>
              </p>
              <div className="space-y-2.5">
                {SCIENTIFIC_BOARD_POSITIONS.map((pos) => {
                  const isChecked = form.scientificPositions.includes(pos.code);
                  return (
                    <label
                      key={pos.code}
                      className={`flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 cursor-pointer transition ${
                        isChecked
                          ? "border-teal-700 bg-white"
                          : "border-slate-200 bg-white/70 hover:bg-white"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleScientificPosition(pos.code)}
                        className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                      />
                      <span className="text-sm font-medium text-slate-800">
                        {pos.label}
                      </span>
                    </label>
                  );
                })}
              </div>
              <FieldError message={fieldErrors.scientificPositions} />
            </div>

            {selectedScientificPositionObjects.length > 0 && (
              <div>
                <label
                  htmlFor="scientificFirstPreference"
                  className="block text-sm font-semibold text-slate-800 mb-1.5"
                >
                  First-Preference Scientific Board Position{" "}
                  <span className="text-red-600">*</span>
                </label>
                <select
                  id="scientificFirstPreference"
                  value={form.scientificFirstPreference}
                  onChange={(e) =>
                    updateField(
                      "scientificFirstPreference",
                      e.target.value as ScientificPositionCode | ""
                    )
                  }
                  className={inputClasses(
                    Boolean(fieldErrors.scientificFirstPreference)
                  )}
                >
                  <option value="">Select your first preference</option>
                  {selectedScientificPositionObjects.map((pos) => (
                    <option key={pos.code} value={pos.code}>
                      {pos.label}
                    </option>
                  ))}
                </select>
                <FieldError message={fieldErrors.scientificFirstPreference} />
              </div>
            )}
          </div>
        )}
      </section>

      {/* ================================================================= */}
      {/* SECTION C — PREVIOUS LEADERSHIP EXPERIENCE                        */}
      {/* ================================================================= */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-7 shadow-2xs space-y-4">
        <SectionHeader
          badge="Section C"
          title="Previous Leadership Experience"
          subtitle="Have you previously held a leadership position in the IAP ALS–BLS Group?"
        />

        {!form.appliedExecutiveBoard && form.appliedScientificBoard && (
          <p className="rounded-lg border border-teal-200 bg-teal-50/60 px-3.5 py-2.5 text-xs text-teal-900">
            Note: Previous leadership experience is not mandatory for Scientific Board applicants.
          </p>
        )}

        <div className="space-y-3">
          {LEADERSHIP_ROLE_OPTIONS.map((role) => {
            const isNone = role.code === "NONE";
            const selectedItem = form.leadershipExperiences.find(
              (item) => item.roleCode === role.code
            );
            const isChecked = isNone
              ? form.leadershipSelectedNone
              : Boolean(selectedItem);

            return (
              <div
                key={role.code}
                className={`rounded-lg border p-3.5 transition ${
                  isChecked
                    ? "border-[#0f2942]/50 bg-slate-50/70"
                    : "border-slate-200 bg-white"
                }`}
              >
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => toggleLeadershipRole(role.code)}
                    className="h-4 w-4 rounded border-slate-300 text-[#0f2942] focus:ring-[#0f2942]"
                  />
                  <span className="text-sm font-medium text-slate-800">
                    {role.label}
                  </span>
                </label>

                {selectedItem && !isNone && (
                  <div className="mt-3 pl-6 space-y-3 border-l-2 border-teal-600/30">
                    {role.code === "OTHER_LEADERSHIP_RESPONSIBILITY" && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Specify Leadership Role / Responsibility{" "}
                          <span className="text-red-600">*</span>
                        </label>
                        <input
                          type="text"
                          value={selectedItem.customRoleTitle || ""}
                          onChange={(e) =>
                            updateCustomLeadershipTitle(
                              role.code,
                              e.target.value
                            )
                          }
                          placeholder="e.g., Task Force Member / Workshop Lead"
                          className={inputClasses(
                            Boolean(fieldErrors[`leadership_custom_${role.code}`])
                          )}
                        />
                        <FieldError
                          message={fieldErrors[`leadership_custom_${role.code}`]}
                        />
                      </div>
                    )}

                    <div className="space-y-2">
                      <label className="block text-xs font-semibold text-slate-700">
                        Year(s) / Tenure <span className="text-red-600">*</span>
                      </label>
                      {selectedItem.tenures.map((tenure, tIdx) => (
                        <div key={tenure.id} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={tenure.tenureText}
                            onChange={(e) =>
                              updateTenureText(
                                role.code,
                                tenure.id,
                                e.target.value
                              )
                            }
                            placeholder={`Tenure ${tIdx + 1} (e.g., 2021–2023 or 2024)`}
                            className={inputClasses(
                              Boolean(fieldErrors[`leadership_tenure_${role.code}`])
                            )}
                          />
                          {selectedItem.tenures.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeTenureRow(role.code, tenure.id)}
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      ))}

                      <FieldError
                        message={fieldErrors[`leadership_tenure_${role.code}`]}
                      />

                      <button
                        type="button"
                        onClick={() => addTenureRow(role.code)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:text-teal-950 cursor-pointer pt-0.5"
                      >
                        + Add another tenure
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <FieldError message={fieldErrors.leadershipSection} />
      </section>

      {/* ================================================================= */}
      {/* SECTION D — EXECUTIVE BOARD EXPERIENCE (CONDITIONAL)              */}
      {/* ================================================================= */}
      {showSectionD && (
        <section
          className="rounded-xl border border-slate-200 bg-white p-5 sm:p-7 shadow-2xs space-y-5"
          data-testid="section-d-executive"
        >
          <SectionHeader
            badge="Section D"
            title="Executive Board Experience"
            subtitle="Provide numerical counts of your ALS instruction, direction, coordination, and CPR/BLS awareness activities. Enter 0 where not applicable."
          />

          <div className="max-w-sm">
            <label
              htmlFor="yearsActiveAlsInstructor"
              className="block text-sm font-semibold text-slate-800 mb-1.5"
            >
              Years of active contribution as an ALS instructor{" "}
              <span className="text-red-600">*</span>
            </label>
            <input
              id="yearsActiveAlsInstructor"
              type="number"
              min={0}
              value={form.yearsActiveAlsInstructor}
              onChange={(e) =>
                updateField("yearsActiveAlsInstructor", e.target.value)
              }
              placeholder="0"
              className={inputClasses(
                Boolean(fieldErrors.yearsActiveAlsInstructor)
              )}
            />
            <FieldError message={fieldErrors.yearsActiveAlsInstructor} />
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-4">
            {(
              [
                {
                  label: "ALS Courses Conducted (as Instructor)",
                  lifeKey: "alsInstructorCoursesLifetime",
                  last2Key: "alsInstructorCoursesLast2Years",
                },
                {
                  label: "ALS Courses Conducted (as Course Director)",
                  lifeKey: "alsDirectorCoursesLifetime",
                  last2Key: "alsDirectorCoursesLast2Years",
                },
                {
                  label: "ALS Courses Conducted (as Course Coordinator)",
                  lifeKey: "alsCoordinatorCoursesLifetime",
                  last2Key: "alsCoordinatorCoursesLast2Years",
                },
                {
                  label: "CPR/BLS Provider Courses Conducted (as Course Coordinator)",
                  lifeKey: "cprBlsProviderCoursesLifetime",
                  last2Key: "cprBlsProviderCoursesLast2Years",
                },
                {
                  label: "CPR/BLS Mass Awareness Courses Conducted (as Course Coordinator)",
                  lifeKey: "cprBlsMassAwarenessCoursesLifetime",
                  last2Key: "cprBlsMassAwarenessCoursesLast2Years",
                },
              ] as const
            ).map((item, idx) => (
              <div
                key={item.lifeKey}
                className={`grid grid-cols-1 sm:grid-cols-12 gap-3 items-start ${
                  idx > 0 ? "pt-3 border-t border-slate-200/80" : ""
                }`}
              >
                <div className="sm:col-span-6">
                  <p className="text-sm font-semibold text-slate-800">
                    {item.label} <span className="text-red-600">*</span>
                  </p>
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Total lifetime
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form[item.lifeKey]}
                    onChange={(e) => updateField(item.lifeKey, e.target.value)}
                    placeholder="0"
                    className={inputClasses(Boolean(fieldErrors[item.lifeKey]))}
                  />
                  <FieldError message={fieldErrors[item.lifeKey]} />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Preceding 2 years
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form[item.last2Key]}
                    onChange={(e) => updateField(item.last2Key, e.target.value)}
                    placeholder="0"
                    className={inputClasses(Boolean(fieldErrors[item.last2Key]))}
                  />
                  <FieldError message={fieldErrors[item.last2Key]} />
                </div>
              </div>
            ))}
          </div>

          <div>
            <label
              htmlFor="otherOrganizationalContributions"
              className="block text-sm font-semibold text-slate-800 mb-1.5"
            >
              Other significant organizational contributions{" "}
              <span className="text-xs font-normal text-slate-500">
                (Optional)
              </span>
            </label>
            <textarea
              id="otherOrganizationalContributions"
              rows={3}
              value={form.otherOrganizationalContributions}
              onChange={(e) =>
                updateField("otherOrganizationalContributions", e.target.value)
              }
              placeholder="Briefly mention any additional organizational initiatives..."
              className={inputClasses(
                Boolean(fieldErrors.otherOrganizationalContributions)
              )}
            />
            <WordCounter
              text={form.otherOrganizationalContributions}
              maxWords={WORD_LIMITS.otherOrganizationalContributions}
            />
            <FieldError
              message={fieldErrors.otherOrganizationalContributions}
            />
          </div>
        </section>
      )}

      {/* ================================================================= */}
      {/* SECTION E — SCIENTIFIC BOARD EXPERIENCE (CONDITIONAL / OPTIONAL)  */}
      {/* ================================================================= */}
      {isExecutiveOnly && !showOptionalScientificForExecOnly && (
        <div className="rounded-xl border border-dashed border-teal-300 bg-teal-50/30 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-[#0f2942]">
              Section E &mdash; Scientific &amp; Academic Contributions (Optional)
            </p>
            <p className="text-xs text-slate-600 mt-0.5">
              Executive Board-only applicants may optionally share scientific, curriculum, or publication contributions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowOptionalScientificForExecOnly(true)}
            className="rounded-lg border border-teal-700 bg-white px-3.5 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-50 transition cursor-pointer shrink-0"
          >
            + Add Scientific Details (Optional)
          </button>
        </div>
      )}

      {showSectionE && (
        <section
          className="rounded-xl border border-slate-200 bg-white p-5 sm:p-7 shadow-2xs space-y-5"
          data-testid="section-e-scientific"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1">
              <SectionHeader
                badge="Section E"
                title="Scientific Board Experience"
                subtitle={
                  form.appliedScientificBoard
                    ? "Open to early-career and experienced instructors alike without any age cutoff or prior leadership prerequisite."
                    : "Optional scientific and academic contribution details for Executive Board-only applicants."
                }
              />
            </div>
            {isExecutiveOnly && (
              <button
                type="button"
                onClick={() => setShowOptionalScientificForExecOnly(false)}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 underline cursor-pointer shrink-0"
              >
                Hide Optional Section
              </button>
            )}
          </div>

          {/* Nomination Pathway */}
          {form.appliedScientificBoard && (
            <div>
              <p className="text-sm font-semibold text-slate-800 mb-2.5">
                Nomination Pathway <span className="text-red-600">*</span>
              </p>
              <div className="space-y-2">
                {SCIENTIFIC_PATHWAY_OPTIONS.map((opt) => (
                  <label
                    key={opt.code}
                    className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 cursor-pointer transition ${
                      form.scientificPathway === opt.code
                        ? "border-teal-700 bg-teal-50/40"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="scientificPathway"
                      value={opt.code}
                      checked={form.scientificPathway === opt.code}
                      onChange={() => updateField("scientificPathway", opt.code)}
                      className="mt-0.5 h-4 w-4 border-slate-300 text-teal-700 focus:ring-teal-700"
                    />
                    <span className="text-sm text-slate-800 font-medium">
                      {opt.label}
                    </span>
                  </label>
                ))}
              </div>
              <FieldError message={fieldErrors.scientificPathway} />
            </div>
          )}

          {/* Relevant Scientific Contributions Checkboxes */}
          <div>
            <p className="text-sm font-semibold text-slate-800 mb-2.5">
              Relevant Scientific Contributions{" "}
              {form.appliedScientificBoard ? (
                <span className="text-red-600">*</span>
              ) : (
                <span className="text-xs font-normal text-slate-500">
                  (Optional)
                </span>
              )}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {SCIENTIFIC_CONTRIBUTION_AREAS.map((area) => {
                const isChecked = form.scientificContributionAreas.includes(
                  area.code
                );
                return (
                  <label
                    key={area.code}
                    className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 cursor-pointer transition ${
                      isChecked
                        ? "border-teal-700 bg-teal-50/30"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleScientificArea(area.code)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                    />
                    <span className="text-sm text-slate-800">{area.label}</span>
                  </label>
                );
              })}
            </div>
            <FieldError message={fieldErrors.scientificContributionAreas} />
          </div>

          {/* Summary Text Area */}
          <div>
            <label
              htmlFor="scientificContributionSummary"
              className="block text-sm font-semibold text-slate-800 mb-1.5"
            >
              Briefly describe your most significant scientific and academic contributions, including relevant publications, guideline development or educational work.{" "}
              {form.appliedScientificBoard ? (
                <span className="text-red-600">*</span>
              ) : (
                <span className="text-xs font-normal text-slate-500">
                  (Optional)
                </span>
              )}
            </label>
            <textarea
              id="scientificContributionSummary"
              rows={5}
              value={form.scientificContributionSummary}
              onChange={(e) =>
                updateField("scientificContributionSummary", e.target.value)
              }
              placeholder="Summarize key resuscitation research, guidelines, manuals, or educational contributions..."
              className={inputClasses(
                Boolean(fieldErrors.scientificContributionSummary)
              )}
            />
            <WordCounter
              text={form.scientificContributionSummary}
              maxWords={WORD_LIMITS.scientificContributionSummary}
            />
            <FieldError message={fieldErrors.scientificContributionSummary} />
          </div>
        </section>
      )}

      {/* ================================================================= */}
      {/* SECTION F — PROPOSED CONTRIBUTION                                 */}
      {/* ================================================================= */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-7 shadow-2xs space-y-4">
        <SectionHeader
          badge="Section F"
          title="Proposed Contribution"
        />

        <div>
          <label
            htmlFor="proposedContribution"
            className="block text-sm font-semibold text-slate-800 mb-1.5"
          >
            How do you propose to contribute to the IAP ALS–BLS Group in the position(s) for which you are applying?{" "}
            <span className="text-red-600">*</span>
          </label>
          <textarea
            id="proposedContribution"
            rows={4}
            value={form.proposedContribution}
            onChange={(e) => updateField("proposedContribution", e.target.value)}
            placeholder="Outline your planned priorities and practical contributions..."
            className={inputClasses(Boolean(fieldErrors.proposedContribution))}
          />
          <WordCounter
            text={form.proposedContribution}
            maxWords={WORD_LIMITS.proposedContribution}
          />
          <FieldError message={fieldErrors.proposedContribution} />
        </div>
      </section>

      {/* ================================================================= */}
      {/* SECTION G — DECLARATION                                           */}
      {/* ================================================================= */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-7 shadow-2xs space-y-4">
        <SectionHeader
          badge="Section G"
          title="Declaration"
          subtitle="All confirmations below are mandatory prior to review and submission."
        />

        <div className="space-y-3">
          {DECLARATIONS.map((dec) => {
            const key = dec.key;
            const checked = form[key];
            const errorMsg = fieldErrors[dec.key];

            return (
              <div key={dec.key}>
                <label
                  className={`flex items-start gap-3 rounded-lg border p-3.5 cursor-pointer transition ${
                    errorMsg
                      ? "border-red-400 bg-red-50/40"
                      : checked
                      ? "border-teal-700/60 bg-teal-50/30"
                      : "border-slate-200 bg-white hover:bg-slate-50"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => updateField(key, e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                  />
                  <span className="text-sm text-slate-800 leading-relaxed">
                    {dec.key === "confirmValidInstructor" && form.imPathway
                      ? IM_DECLARATION_VALID_STATUS_LABEL
                      : dec.label}{" "}
                    <span className="text-red-600">*</span>
                  </span>
                </label>
                <FieldError message={errorMsg} />
              </div>
            );
          })}
        </div>

        <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
          Please note: Submission of an Expression of Interest does not guarantee selection.
        </p>
      </section>

      {/* Action Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <p className="text-xs text-slate-600">
          You will be able to review your complete application on the next screen.
        </p>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0f2942] hover:bg-teal-800 text-white font-bold px-6 py-3 text-sm transition cursor-pointer shadow-xs"
        >
          <span>Review Complete Application</span>
          <span>&rarr;</span>
        </button>
      </div>
    </form>
  );
}
