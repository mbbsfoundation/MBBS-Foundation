"use client";

import React, { useEffect, useState } from "react";
import type {
  AdminApplicantDTO,
  AdminAuditLogDTO,
  AdminPositionPreferenceDTO,
} from "@/lib/iap-als-bls/nominationAdmin";
import {
  VerificationBadge,
  ReviewStatusBadge,
  EmailStatusBadge,
} from "./StatusBadges";

const VERIFICATION_OPTIONS = [
  { value: "PENDING_VERIFICATION", label: "Pending verification" },
  {
    value: "IM_CREDENTIAL_VERIFICATION_PENDING",
    label: "IM — Credential Verification Pending",
  },
  { value: "VERIFIED_VALID", label: "Verified" },
  { value: "CLARIFICATION_REQUIRED", label: "Clarification required" },
  { value: "NOT_ELIGIBLE", label: "Not eligible" },
];

const REVIEW_OPTIONS = [
  { value: "PENDING_REVIEW", label: "Pending review" },
  { value: "UNDER_REVIEW", label: "Under review" },
  { value: "SHORTLISTED", label: "Shortlisted" },
  { value: "RECOMMENDED", label: "Recommended" },
  { value: "WAITLISTED", label: "Waitlisted" },
  { value: "NOT_RECOMMENDED", label: "Not recommended" },
  { value: "WITHDRAWN", label: "Withdrawn" },
];

interface NominationProfileModalProps {
  nominationId: string;
  onClose: () => void;
  onDataUpdated: () => void;
}

export default function NominationProfileModal({
  nominationId,
  onClose,
  onDataUpdated,
}: NominationProfileModalProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [applicant, setApplicant] = useState<AdminApplicantDTO | null>(null);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogDTO[]>([]);

  // Verification edit state
  const [verifStatus, setVerifStatus] = useState<string>("PENDING_VERIFICATION");
  const [verifNote, setVerifNote] = useState<string>("");
  const [savingVerif, setSavingVerif] = useState(false);

  // Per-position edit states keyed by positionPreferenceId
  const [posEdits, setPosEdits] = useState<
    Record<string, { reviewStatus: string; note: string }>
  >({});
  const [savingPosId, setSavingPosId] = useState<string | null>(null);
  const [retryingEmail, setRetryingEmail] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  const syncStateFromDetail = (
    app: AdminApplicantDTO,
    logs: AdminAuditLogDTO[]
  ) => {
    setApplicant(app);
    setAuditLogs(logs);
    setVerifStatus(app.verificationStatus);
    setVerifNote(app.adminRemarks || "");
    const nextPosEdits: Record<string, { reviewStatus: string; note: string }> =
      {};
    for (const p of app.positionPreferences) {
      nextPosEdits[p.id] = {
        reviewStatus: p.reviewStatus,
        note: p.reviewerNotes || "",
      };
    }
    setPosEdits(nextPosEdits);
  };

  useEffect(() => {
    let active = true;
    async function loadDetail() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/admin/iap-als-bls/nominations/${nominationId}`
        );
        const data = await res.json();
        if (!active) return;
        if (!res.ok || !data.success) {
          setError(data.error || "Unable to load applicant profile.");
          return;
        }
        syncStateFromDetail(data.applicant, data.auditLogs || []);
      } catch {
        if (active) setError("Network error while loading applicant profile.");
      } finally {
        if (active) setLoading(false);
      }
    }
    loadDetail();
    return () => {
      active = false;
    };
  }, [nominationId]);

  const handleSaveVerification = async () => {
    if (!applicant) return;
    setSavingVerif(true);
    setFeedbackBanner(null);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/iap-als-bls/nominations/${applicant.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "UPDATE_VERIFICATION",
            verificationStatus: verifStatus,
            note: verifNote,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || "Failed to update verification status.");
        return;
      }
      syncStateFromDetail(data.applicant, data.auditLogs || []);
      setFeedbackBanner("Credential verification status saved and logged.");
      onDataUpdated();
    } catch {
      setError("Network error saving verification status.");
    } finally {
      setSavingVerif(false);
    }
  };

  const handleSavePositionReview = async (pos: AdminPositionPreferenceDTO) => {
    if (!applicant) return;
    const edit = posEdits[pos.id];
    if (!edit) return;
    setSavingPosId(pos.id);
    setFeedbackBanner(null);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/iap-als-bls/nominations/${applicant.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "UPDATE_POSITION_REVIEW",
            positionPreferenceId: pos.id,
            reviewStatus: edit.reviewStatus,
            note: edit.note,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || "Failed to update position review.");
        return;
      }
      syncStateFromDetail(data.applicant, data.auditLogs || []);
      setFeedbackBanner(
        `Saved independent review status for "${pos.positionLabel}".`
      );
      onDataUpdated();
    } catch {
      setError("Network error updating position review.");
    } finally {
      setSavingPosId(null);
    }
  };

  const handleRetryEmail = async () => {
    if (!applicant) return;
    setRetryingEmail(true);
    setFeedbackBanner(null);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/iap-als-bls/nominations/${applicant.id}/retry-email`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || "Unable to retry acknowledgement email.");
        return;
      }
      syncStateFromDetail(data.applicant, data.auditLogs || []);
      setFeedbackBanner(
        `Acknowledgement email retry completed (status: ${data.applicant.acknowledgementEmailStatusLabel}).`
      );
      onDataUpdated();
    } catch {
      setError("Network error retrying acknowledgement email.");
    } finally {
      setRetryingEmail(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-start justify-center overflow-y-auto p-3 sm:p-6 print:static print:bg-white print:p-0"
      data-testid="nomination-detail-modal"
    >
      <div className="relative w-full max-w-5xl rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden my-4 print:my-0 print:border-0 print:shadow-none">
        {/* Top Modal Header */}
        <div className="sticky top-0 z-20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 bg-[#0f2942] px-5 py-4 text-white print:static print:bg-white print:text-slate-900">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-teal-200 print:text-teal-800">
              IAP ALS–BLS Group &bull; Detailed Applicant Dossier
            </p>
            <h2 className="text-lg sm:text-xl font-bold">
              {applicant ? applicant.fullName : "Loading Candidate Profile..."}
            </h2>
            {applicant && (
              <p className="text-xs text-slate-200 print:text-slate-600 font-mono">
                Ref: {applicant.referenceNumber} &bull; Cycle:{" "}
                {applicant.nominationCycle}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-lg border border-white/30 bg-white/10 hover:bg-white/20 px-3.5 py-2 text-xs font-bold text-white transition cursor-pointer"
            >
              Print Committee Review
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-white text-slate-900 hover:bg-slate-100 px-3.5 py-2 text-xs font-bold transition cursor-pointer"
            >
              Close &times;
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-7 space-y-6 text-sm text-slate-800">
          {loading && (
            <div className="py-10 text-center text-slate-500">
              Loading full nomination record...
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-900 print:hidden"
            >
              {error}
            </div>
          )}

          {feedbackBanner && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm font-semibold text-emerald-900 print:hidden">
              {feedbackBanner}
            </div>
          )}

          {applicant && !loading && (
            <>
              {/* Overview Status Badges */}
              <div className="flex flex-wrap items-center gap-2 pb-4 border-b border-slate-200">
                <VerificationBadge
                  status={applicant.verificationStatus}
                  label={`Credentials: ${applicant.verificationStatusLabel}`}
                />
                <EmailStatusBadge
                  status={applicant.acknowledgementEmailStatus}
                  label={applicant.acknowledgementEmailStatusLabel}
                />
                <span className="text-xs text-slate-500 ml-auto">
                  Submitted:{" "}
                  {new Date(applicant.submittedAt).toLocaleString("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </span>
              </div>

              {/* 1. Basic & Instructor Info */}
              <section className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#0f2942] border-b border-slate-200 pb-1.5">
                  Basic Personal, Professional &amp; Instructor Credentials
                </h3>
                <dl className="grid grid-cols-1 sm:grid-cols-3 gap-x-5 gap-y-3 text-xs sm:text-sm">
                  <div>
                    <dt className="text-slate-500 text-xs">Full Name</dt>
                    <dd className="font-semibold text-slate-900">{applicant.fullName}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 text-xs">Date of Birth</dt>
                    <dd className="font-semibold text-slate-900">{applicant.dateOfBirth}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 text-xs">Designation</dt>
                    <dd className="font-semibold text-slate-900">{applicant.currentDesignation}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-slate-500 text-xs">Institution / Organization</dt>
                    <dd className="font-semibold text-slate-900">{applicant.institutionName}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 text-xs">City, State / UT &amp; Zone</dt>
                    <dd className="font-semibold text-slate-900">
                      {applicant.city}, {applicant.stateOrUt} ({applicant.zone})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 text-xs">Email</dt>
                    <dd className="font-semibold text-slate-900 break-all">{applicant.email}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 text-xs">Mobile / WhatsApp</dt>
                    <dd className="font-semibold text-slate-900">{applicant.mobileWhatsapp}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 text-xs">IAP Membership No.</dt>
                    <dd className="font-semibold text-slate-900">
                      {applicant.iapMembershipNumber || "Not supplied (Scientific Board only)"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 text-xs">
                      {applicant.isTemporaryImPathway
                        ? "Temporary IM ID"
                        : "ALS Instructor ID"}
                    </dt>
                    <dd className="font-semibold text-slate-900">
                      <span className="font-mono">{applicant.alsInstructorId}</span>
                      {applicant.isTemporaryImPathway && (
                        <span className="block text-[11px] font-semibold text-amber-900 mt-0.5">
                          IM — Credential Verification Pending (Nomination screening only)
                        </span>
                      )}
                      {applicant.temporaryAlsInstructorId &&
                        applicant.temporaryAlsInstructorId !== applicant.alsInstructorId && (
                          <span className="block text-[11px] font-normal text-slate-600 mt-0.5 font-mono">
                            Submitted Temporary ID: {applicant.temporaryAlsInstructorId}
                          </span>
                        )}
                      {applicant.temporaryAlsInstructorId &&
                        applicant.temporaryAlsInstructorId === applicant.alsInstructorId && (
                          <span className="block text-[11px] font-semibold text-amber-800 mt-0.5">
                            Temporary ID — Pending Admin Verification
                          </span>
                        )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 text-xs">
                      {applicant.isTemporaryImPathway
                        ? "Year Attended ALS Instructor Course (IM)"
                        : "Year Certified as ALS Instructor"}
                    </dt>
                    <dd className="font-semibold text-slate-900">{applicant.yearBecameAlsInstructor}</dd>
                  </div>
                  {applicant.isTemporaryImPathway && (
                    <>
                      <div>
                        <dt className="text-slate-500 text-xs">
                          ALS Instructor Course Venue (IM Pathway)
                        </dt>
                        <dd className="font-semibold text-slate-900">
                          {applicant.imAlsCourseVenue || "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500 text-xs">
                          Course Director (IM Pathway)
                        </dt>
                        <dd className="font-semibold text-slate-900">
                          {applicant.imAlsCourseDirector || "—"}
                        </dd>
                      </div>
                    </>
                  )}
                </dl>
              </section>

              {/* 2. Separate Credential Verification Control */}
              <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-3 print:border-slate-300 print:bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#0f2942]">
                      Credential &amp; Eligibility Verification (Application-Level)
                    </h3>
                    <p className="text-xs text-slate-600">
                      Distinct from position selection. Confirming ALS Instructor &amp; IAP membership eligibility does not change position review status.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start print:hidden">
                  <div className="sm:col-span-4">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Verification Status
                    </label>
                    <select
                      value={verifStatus}
                      onChange={(e) => setVerifStatus(e.target.value)}
                      data-testid="modal-verification-select"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                    >
                      {VERIFICATION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-6">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Verification Remarks (Confidential)
                    </label>
                    <input
                      type="text"
                      value={verifNote}
                      onChange={(e) => setVerifNote(e.target.value)}
                      placeholder="Credential check notes..."
                      data-testid="modal-verification-note"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-2 sm:pt-5">
                    <button
                      type="button"
                      disabled={savingVerif}
                      onClick={handleSaveVerification}
                      data-testid="modal-save-verification-btn"
                      className="w-full rounded-lg bg-[#0f2942] hover:bg-teal-800 px-3 py-2 text-xs font-bold text-white transition cursor-pointer disabled:opacity-50"
                    >
                      {savingVerif ? "Saving..." : "Save Verification"}
                    </button>
                  </div>
                </div>
              </section>

              {/* 3. Applied Positions & Independent Review Controls */}
              <section className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#0f2942] border-b border-slate-200 pb-1.5">
                  Applied Positions &amp; Independent Position Review Workflow
                </h3>
                <div className="space-y-3">
                  {applicant.positionPreferences.map((pos) => {
                    const editState = posEdits[pos.id] || {
                      reviewStatus: pos.reviewStatus,
                      note: pos.reviewerNotes || "",
                    };

                    return (
                      <div
                        key={pos.id}
                        data-testid={`modal-position-card-${pos.positionCode}`}
                        className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                              {pos.boardType === "EXECUTIVE_BOARD"
                                ? "Executive Board (2027–2028)"
                                : "Scientific Board (Continuing)"}
                            </span>
                            <span className="font-bold text-slate-900 text-sm">
                              {pos.positionLabel}
                            </span>
                            {pos.isFirstPreference && (
                              <span className="text-[11px] font-bold text-[#0f2942] bg-blue-50 border border-blue-200 rounded px-2 py-0.5">
                                1st Preference
                              </span>
                            )}
                            {pos.applicableZone && (
                              <span className="text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded px-2 py-0.5">
                                {pos.applicableZone}
                              </span>
                            )}
                            {pos.applicableStateOrUt && (
                              <span className="text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded px-2 py-0.5">
                                {pos.applicableStateOrUt}
                              </span>
                            )}
                          </div>
                          <ReviewStatusBadge
                            status={pos.reviewStatus}
                            label={pos.reviewStatusLabel}
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start print:hidden">
                          <div className="sm:col-span-4">
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Position Review Status
                            </label>
                            <select
                              value={editState.reviewStatus}
                              onChange={(e) =>
                                setPosEdits((prev) => ({
                                  ...prev,
                                  [pos.id]: {
                                    ...editState,
                                    reviewStatus: e.target.value,
                                  },
                                }))
                              }
                              data-testid={`modal-pos-select-${pos.positionCode}`}
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                            >
                              {REVIEW_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="sm:col-span-6">
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Confidential Position Notes
                            </label>
                            <input
                              type="text"
                              value={editState.note}
                              onChange={(e) =>
                                setPosEdits((prev) => ({
                                  ...prev,
                                  [pos.id]: {
                                    ...editState,
                                    note: e.target.value,
                                  },
                                }))
                              }
                              placeholder="Confidential committee note for this position only..."
                              data-testid={`modal-pos-note-${pos.positionCode}`}
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                            />
                          </div>
                          <div className="sm:col-span-2 sm:pt-5">
                            <button
                              type="button"
                              disabled={savingPosId === pos.id}
                              onClick={() => handleSavePositionReview(pos)}
                              data-testid={`modal-pos-save-${pos.positionCode}`}
                              className="w-full rounded-lg bg-teal-800 hover:bg-teal-900 px-3 py-2 text-xs font-bold text-white transition cursor-pointer disabled:opacity-50"
                            >
                              {savingPosId === pos.id ? "Saving..." : "Save Review"}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* 4. Leadership History */}
              <section className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#0f2942] border-b border-slate-200 pb-1.5">
                  Previous IAP ALS–BLS Leadership History
                </h3>
                {applicant.leadershipHistory.length === 0 ? (
                  <p className="text-xs sm:text-sm text-slate-600">None reported</p>
                ) : (
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs sm:text-sm">
                    {applicant.leadershipHistory.map((item) => (
                      <li
                        key={item.id}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                      >
                        <span className="font-semibold text-slate-900">
                          {item.roleLabel}
                          {item.customRoleTitle ? ` (${item.customRoleTitle})` : ""}
                        </span>
                        <span className="block text-xs text-slate-600">
                          Tenure: {item.tenureText}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* 5. Training & Organizational Contributions */}
              {applicant.courseContribution && (
                <section className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#0f2942] border-b border-slate-200 pb-1.5">
                    Training &amp; Organizational Contributions (Overlapping Roles Kept Separate)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                    <div className="rounded-lg border border-slate-200 p-2.5">
                      <span className="text-slate-500 block">
                        Years of Active ALS Instructor Contribution
                      </span>
                      <span className="font-bold text-slate-900 text-sm">
                        {applicant.courseContribution.yearsActiveAlsInstructor} yrs
                      </span>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-2.5">
                      <span className="text-slate-500 block">
                        ALS Courses Conducted (as Instructor)
                      </span>
                      <span className="font-bold text-slate-900 text-sm">
                        Lifetime: {applicant.courseContribution.alsInstructorCoursesLifetime} &bull; 2yr:{" "}
                        {applicant.courseContribution.alsInstructorCoursesLast2Years}
                      </span>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-2.5">
                      <span className="text-slate-500 block">
                        ALS Courses Conducted (as Course Director)
                      </span>
                      <span className="font-bold text-slate-900 text-sm">
                        Lifetime: {applicant.courseContribution.alsDirectorCoursesLifetime} &bull; 2yr:{" "}
                        {applicant.courseContribution.alsDirectorCoursesLast2Years}
                      </span>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-2.5">
                      <span className="text-slate-500 block">
                        ALS Courses Conducted (as Course Coordinator)
                      </span>
                      <span className="font-bold text-slate-900 text-sm">
                        Lifetime: {applicant.courseContribution.alsCoordinatorCoursesLifetime} &bull; 2yr:{" "}
                        {applicant.courseContribution.alsCoordinatorCoursesLast2Years}
                      </span>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-2.5">
                      <span className="text-slate-500 block">
                        CPR/BLS Provider Courses Conducted (as Course Coordinator)
                      </span>
                      <span className="font-bold text-slate-900 text-sm">
                        {applicant.courseContribution.cprBlsProviderCoursesLifetime !== null &&
                        applicant.courseContribution.cprBlsProviderCoursesLast2Years !== null
                          ? `Lifetime: ${applicant.courseContribution.cprBlsProviderCoursesLifetime} • 2yr: ${applicant.courseContribution.cprBlsProviderCoursesLast2Years}`
                          : "—"}
                      </span>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-2.5">
                      <span className="text-slate-500 block">
                        CPR/BLS Mass Awareness Courses Conducted (as Course Coordinator)
                      </span>
                      <span className="font-bold text-slate-900 text-sm">
                        {applicant.courseContribution.cprBlsMassAwarenessCoursesLifetime !== null &&
                        applicant.courseContribution.cprBlsMassAwarenessCoursesLast2Years !== null
                          ? `Lifetime: ${applicant.courseContribution.cprBlsMassAwarenessCoursesLifetime} • 2yr: ${applicant.courseContribution.cprBlsMassAwarenessCoursesLast2Years}`
                          : "—"}
                      </span>
                    </div>
                  </div>
                  {applicant.courseContribution.cprBlsAwarenessProgrammesLast2Years !== null && (
                    <p className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
                      <strong>Legacy Combined CPR/BLS Programmes (Preceding 2 Years):</strong>{" "}
                      {applicant.courseContribution.cprBlsAwarenessProgrammesLast2Years}
                    </p>
                  )}
                  {applicant.courseContribution.otherOrganizationalContributions && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800">
                      <strong className="block text-slate-600 mb-1">
                        Other Organizational Contributions:
                      </strong>
                      {applicant.courseContribution.otherOrganizationalContributions}
                    </div>
                  )}
                </section>
              )}

              {/* 6. Scientific Contributions */}
              {(applicant.scientificPathway ||
                applicant.scientificContributionAreaLabels.length > 0 ||
                applicant.scientificContributionSummary) && (
                <section className="space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#0f2942] border-b border-slate-200 pb-1.5">
                    Scientific &amp; Academic Contributions
                  </h3>
                  {applicant.scientificPathwayLabel && (
                    <p className="text-xs sm:text-sm">
                      <strong>Nomination Pathway:</strong>{" "}
                      {applicant.scientificPathwayLabel}
                    </p>
                  )}
                  {applicant.scientificContributionAreaLabels.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {applicant.scientificContributionAreaLabels.map((lbl) => (
                        <span
                          key={lbl}
                          className="rounded-md bg-teal-50 border border-teal-200 px-2 py-0.5 text-xs text-teal-900 font-medium"
                        >
                          {lbl}
                        </span>
                      ))}
                    </div>
                  )}
                  {applicant.scientificContributionSummary && (
                    <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs sm:text-sm leading-relaxed whitespace-pre-line">
                      {applicant.scientificContributionSummary}
                    </p>
                  )}
                </section>
              )}

              {/* 7. Proposed Contribution & Declarations */}
              <section className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#0f2942] border-b border-slate-200 pb-1.5">
                  Proposed Contribution &amp; Applicant Declarations
                </h3>
                <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs sm:text-sm leading-relaxed whitespace-pre-line">
                  {applicant.proposedContribution}
                </p>
                <p className="text-xs text-slate-600">
                  All 4 mandatory instructor eligibility &amp; screening declarations confirmed on{" "}
                  {new Date(applicant.declaredAt).toLocaleString("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                  .
                </p>
              </section>

              {/* 8. Email Acknowledgement Management */}
              <section className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
                <div className="space-y-1 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">
                      Acknowledgement Email Status:
                    </span>
                    <EmailStatusBadge
                      status={applicant.acknowledgementEmailStatus}
                      label={applicant.acknowledgementEmailStatusLabel}
                    />
                  </div>
                  <p className="text-slate-600">
                    Attempts: {applicant.acknowledgementEmailAttempts}
                    {applicant.acknowledgementEmailSentAt
                      ? ` • Sent at ${new Date(
                          applicant.acknowledgementEmailSentAt
                        ).toLocaleString("en-IN")}`
                      : ""}
                    {applicant.acknowledgementEmailError
                      ? ` • Error: ${applicant.acknowledgementEmailError}`
                      : ""}
                  </p>
                </div>

                {applicant.acknowledgementEmailStatus !== "SENT" && (
                  <button
                    type="button"
                    disabled={retryingEmail}
                    onClick={handleRetryEmail}
                    data-testid="modal-retry-email-btn"
                    className="rounded-lg border border-[#0f2942] bg-white hover:bg-[#0f2942] text-[#0f2942] hover:text-white px-3.5 py-2 text-xs font-bold transition cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {retryingEmail
                      ? "Retrying..."
                      : "Retry Acknowledgement Email"}
                  </button>
                )}
              </section>

              {/* 9. Administrative Verification & Review Audit History */}
              <section className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-1.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#0f2942]">
                    Verification &amp; Review Audit History
                  </h3>
                  <span className="text-[11px] text-slate-500">
                    Principal recorded from shared Master Admin session (no per-reviewer accounts)
                  </span>
                </div>
                {auditLogs.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No administrative verification or review changes recorded yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {auditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="space-y-0.5">
                          <div className="font-semibold text-slate-900">
                            {log.targetLabel || log.auditType}:{" "}
                            <span className="text-slate-600">{log.oldStatus}</span>{" "}
                            &rarr;{" "}
                            <span className="text-teal-800">{log.newStatus}</span>
                          </div>
                          {log.note && (
                            <p className="text-slate-600">Note: {log.note}</p>
                          )}
                        </div>
                        <div className="text-slate-500 sm:text-right shrink-0">
                          <span className="block font-medium">{log.adminPrincipal}</span>
                          <span>
                            {new Date(log.createdAt).toLocaleString("en-IN", {
                              dateStyle: "short",
                              timeStyle: "short",
                            })}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

