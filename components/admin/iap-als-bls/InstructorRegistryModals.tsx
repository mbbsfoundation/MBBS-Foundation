"use client";

import React, { useState } from "react";
import { STATES_AND_ZONES } from "@/lib/indiaLocationMap";

export interface AdminInstructorRow {
  id: string;
  registryKey: string;
  instructorId: string | null;
  idStatus: string;
  category: string;
  credentialTitle: string | null;
  certificateName: string | null;
  legacyName: string | null;
  formName: string | null;
  displayName: string;
  currentDesignation: string | null;
  institution: string | null;
  state: string | null;
  district: string | null;
  currentZone: string | null;
  idZone: string | null;
  derivedStateZone: string | null;
  stateZoneAudit?: {
    hasMismatch: boolean;
    hasIdZoneMismatch: boolean;
    hasCurrentZoneMismatch: boolean;
    hasUnrecognizedState: boolean;
    expectedZone: string | null;
    currentZoneNormalized: string | null;
    idZoneNormalized: string | null;
    idCodeZone: string | null;
    reasons: string[];
    summaryText: string;
  };
  idYear: number | null;
  credentialDate: string | null;
  datePrecision: string | null;
  yearBasis: string | null;
  reportedZone: string | null;
  email: string | null;
  mobile: string | null;
  idLocked: boolean;
  nominationLookupEligible: boolean;
  reviewRequired: boolean;
  reviewReason: string | null;
  approvalBasis: string | null;
  idFinalizedOn: string | null;
  temporaryInstructorId?: string | null;
  hasQualificationHistory?: boolean;
  alsQualificationSubmittedAt?: string | null;
  legacyId: string | null;
  historicalAliases: string[];
  profileUpdateRequired: boolean;
  profileUpdateFields: string | null;
  pendingBuckets: string[];
  activityStatus?: string | null;
  activityStatusNote?: string | null;
  activityCoursesLast12Months?: number;
  activityCoursesLast24Months?: number;
  userConfirmedAt: string | null;
  updatedAt: string;
}

export interface FastTrackPreviewRow {
  id: string;
  registryKey: string;
  displayName: string;
  category: string;
  idStatus: string;
  state: string | null;
  reportedZone: string | null;
  approvedZone: string | null;
  idYear: number | null;
  proposedInstructorId: string | null;
  email: string | null;
  allocationPlan: string;
}

const ZONE_CODE_LETTER: Record<string, string> = {
  North: "N",
  Central: "C",
  South: "S",
  East: "E",
  West: "W",
};

function deriveShortZoneFromStateName(stateName?: string | null): string {
  const t = (stateName || "").trim();
  if (!t) return "";
  const exact = STATES_AND_ZONES.find(
    (s) => s.name.toLowerCase() === t.toLowerCase()
  );
  if (!exact) return "";
  return exact.zone.replace(/\s+Zone$/i, "");
}

export function InstructorDetailModal({
  recordId,
  onClose,
  onChanged,
}: {
  recordId: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    id: string;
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
    district: string | null;
    state: string | null;
    currentZone: string | null;
    idZone: string | null;
    idYear: number | null;
    stateZoneAudit?: AdminInstructorRow["stateZoneAudit"];
    credentialDate: string | null;
    reportedZone: string | null;
    normalizedEmail: string | null;
    mobile: string | null;
    idLocked: boolean;
    nominationLookupEligible: boolean;
    reviewReason: string | null;
    reviewCorrection: string | null;
    approvalBasis: string | null;
    idFinalizedOn: string | null;
    temporaryInstructorId: string | null;
    alsQualificationHistory: {
      yearBecameFullAls?: number;
      submittedAt?: string;
      alsInstructorCourse?: {
        courseDateOrYear?: string;
        venueAndCity?: string;
        courseDirectorName?: string;
        courseId?: string | null;
      };
      firstMonitoringCourse?: {
        courseDateOrYear?: string;
        venueAndCity?: string;
        courseDirectorName?: string;
        courseId?: string | null;
      };
      secondMonitoringCourse?: {
        courseDateOrYear?: string;
        venueAndCity?: string;
        courseDirectorName?: string;
        courseId?: string | null;
      };
    } | null;
    alsQualificationSubmittedAt: string | null;
    linkedNominations?: Array<{
      id: string;
      referenceNumber: string;
      nominationCycle: string;
      fullName: string;
      alsInstructorId: string;
      temporaryAlsInstructorId: string | null;
      applicationStatus: string;
      verificationStatus: string;
      submittedAt: string;
    }>;
    legacyId: string | null;
    historicalAliases: unknown;
    activityStatus?: string | null;
    activityStatusNote?: string | null;
    activityCoursesLast12Months?: number;
    activityCoursesLast24Months?: number;
    alternateEmails?: unknown;
    courseLogs?: Array<{
      id: string;
      courseDate: string;
      venue: string;
      courseDirectorName: string;
      courseId: string | null;
      verificationStatus: string;
      reviewNote: string | null;
      createdAt: string;
    }>;
    auditLogs: Array<{
      id: string;
      actionType: string;
      previousStatus: string | null;
      newStatus: string | null;
      previousInstructorId: string | null;
      allocatedInstructorId: string | null;
      note: string | null;
      adminPrincipal: string;
      createdAt: string;
    }>;
  } | null>(null);

  // Edit form fields
  const [certificateName, setCertificateName] = useState("");
  const [currentDesignation, setCurrentDesignation] = useState("");
  const [institution, setInstitution] = useState("");
  const [district, setDistrict] = useState("");
  const [stateVal, setStateVal] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [idYear, setIdYear] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [reviewReason, setReviewReason] = useState("");
  const [note, setNote] = useState("");

  // Finalize overrides
  const [finalizeCat, setFinalizeCat] = useState("");
  const [finalizeYear, setFinalizeYear] = useState("");

  // Controlled Locked ID Correction
  const [showCorrectLockedId, setShowCorrectLockedId] = useState(false);
  const [corrState, setCorrState] = useState("");
  const [corrYear, setCorrYear] = useState("");
  const [corrCat, setCorrCat] = useState("ALS");
  const [corrReason, setCorrReason] = useState("");

  // IM-to-ALS Promotion state
  const [showPromote, setShowPromote] = useState(false);
  const [promoYear, setPromoYear] = useState(String(new Date().getFullYear()));
  const [promoDate, setPromoDate] = useState("");
  const [promoState, setPromoState] = useState("");
  const [promoNote, setPromoNote] = useState("");

  const derivedAdminZone = deriveShortZoneFromStateName(stateVal);
  const corrDerivedZone = deriveShortZoneFromStateName(corrState);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/iap-als-bls/instructors/${recordId}`);
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || "Unable to load record.");
      } else {
        const r = data.record;
        setDetail(r);
        setCertificateName(r.certificateName || r.formName || r.legacyName || "");
        setCurrentDesignation(r.currentDesignation || "");
        setInstitution(r.institution || "");
        setDistrict(r.district || "");
        setStateVal(r.state || "");
        setEmail(r.normalizedEmail || r.rawEmail || "");
        setMobile(r.mobile || "");
        setIdYear(r.idYear ? String(r.idYear) : "");
        setEditCategory(r.category || "");
        setReviewReason(r.reviewReason || "");
        setFinalizeCat(r.category);
        const claimedYear =
          r.idYear || r.alsQualificationHistory?.yearBecameFullAls || null;
        setFinalizeYear(claimedYear ? String(claimedYear) : "");
        setPromoState(r.state || "");
        setCorrState(r.state || "");
        setCorrYear(r.idYear ? String(r.idYear) : "");
        setCorrCat(["ALS", "BLS", "IM"].includes(r.category) ? r.category : "ALS");
        setCorrReason("");
        setShowCorrectLockedId(Boolean(r.stateZoneAudit?.hasIdZoneMismatch));
      }
    } catch {
      setError("Network error while loading instructor record.");
    } finally {
      setLoading(false);
    }
  }, [recordId]);

  React.useEffect(() => {
    load();
  }, [load]);

  const handleSaveEdit = async () => {
    setSaving(true);
    setError(null);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/iap-als-bls/instructors/${recordId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "EDIT_RECORD",
          certificateName,
          currentDesignation,
          institution,
          district,
          state: stateVal,
          email,
          mobile,
          category: !detail?.idLocked ? editCategory : undefined,
          currentZone: derivedAdminZone || undefined,
          idZone: !detail?.idLocked ? derivedAdminZone || undefined : undefined,
          idYear,
          reviewReason,
          note,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || "Failed to update record.");
      } else {
        setMsg("Profile updated cleanly.");
        await load();
        onChanged();
      }
    } catch {
      setError("Network error saving changes.");
    } finally {
      setSaving(false);
    }
  };

  const handleFinalize = async () => {
    setSaving(true);
    setError(null);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/iap-als-bls/instructors/${recordId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "APPROVE_FINALIZE",
          confirmedCategory: finalizeCat,
          confirmedZone:
            derivedAdminZone || detail?.stateZoneAudit?.expectedZone || undefined,
          confirmedYear: finalizeYear ? Number(finalizeYear) : undefined,
          note: note || "Finalized via Admin Registry Console",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || "Failed to finalize ID.");
      } else {
        setMsg(
          `Finalized ID: ${data.result?.instructorId} (${data.result?.outcome})`
        );
        await load();
        onChanged();
      }
    } catch {
      setError("Network error during finalization.");
    } finally {
      setSaving(false);
    }
  };

  const handleCorrectLockedId = async () => {
    if (!detail) return;
    if (corrReason.trim().length < 5) {
      setError(
        "Please provide a mandatory correction reason (minimum 5 characters) for the audit log."
      );
      return;
    }
    setSaving(true);
    setError(null);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/iap-als-bls/instructors/${recordId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CORRECT_LOCKED_ID",
          state: corrState,
          year: corrYear ? Number(corrYear) : undefined,
          category: corrCat,
          reason: corrReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || "Failed to correct locked Instructor ID.");
      } else {
        setMsg(
          `Locked ID corrected: ${data.correction?.previousInstructorId} -> ${data.correction?.newInstructorId} (${data.correction?.targetZone} Zone)`
        );
        setShowCorrectLockedId(false);
        await load();
        onChanged();
      }
    } catch {
      setError("Network error while correcting locked Instructor ID.");
    } finally {
      setSaving(false);
    }
  };

  const handlePromoteImToAls = async () => {
    setSaving(true);
    setError(null);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/iap-als-bls/instructors/${recordId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "PROMOTE_IM_TO_ALS",
          alsQualificationYear: Number(promoYear),
          alsEffectiveDate: promoDate,
          state: promoState,
          monitoringVerificationNote: promoNote,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || "Failed to promote IM to ALS.");
      } else {
        setMsg(`Promoted to ALS Instructor: ${data.record?.instructorId}`);
        setShowPromote(false);
        await load();
        onChanged();
      }
    } catch {
      setError("Network error during promotion.");
    } finally {
      setSaving(false);
    }
  };

  const handleWithholdToggle = async (targetStatus: "Withheld" | "Proposed credential" | "Proposed tracking") => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/iap-als-bls/instructors/${recordId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SET_WITHHELD_OR_PENDING",
          targetStatus,
          reason: reviewReason || note,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || "Status update failed.");
      } else {
        setMsg(`Status updated to ${targetStatus}.`);
        await load();
        onChanged();
      }
    } finally {
      setSaving(false);
    }
  };

  const aliases = Array.isArray(detail?.historicalAliases)
    ? (detail!.historicalAliases as Array<{ instructorId?: string; category?: string; reason?: string }>)
    : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-5 overflow-y-auto">
      <div className="relative w-full max-w-4xl rounded-2xl bg-white shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
          <div>
            <p className="text-[11px] font-mono text-slate-500">
              {detail?.registryKey || recordId}
            </p>
            <h2 className="text-lg font-black text-[#0f2942]">
              {detail?.certificateName || detail?.formName || detail?.legacyName || "Instructor Record"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Close
          </button>
        </div>

        <div className="p-5 space-y-5 text-xs sm:text-sm">
          {loading ? (
            <p className="text-slate-500 py-8 text-center">Loading instructor record...</p>
          ) : !detail ? (
            <p className="text-red-600">{error || "Record unavailable."}</p>
          ) : (
            <>
              {error && (
                <div className="rounded-lg border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-900 font-semibold">
                  {error}
                </div>
              )}
              {msg && (
                <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900 font-semibold">
                  {msg}
                </div>
              )}

              {/* Status Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    Instructor ID
                  </span>
                  <span className="font-mono font-bold text-[#0f2942]">
                    {detail.instructorId || "Not Allocated"}
                  </span>
                  {detail.temporaryInstructorId && (
                    <span className="block font-mono text-[11px] font-semibold text-amber-800 mt-0.5">
                      Temp: {detail.temporaryInstructorId}
                      {detail.idLocked ? " (Superseded)" : " (Pending Verification)"}
                    </span>
                  )}
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    Category &amp; Status
                  </span>
                  <span className="font-bold text-slate-900">
                    {detail.category} &bull; {detail.idStatus}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    ID Lock &amp; Lookup
                  </span>
                  <span className="font-semibold text-slate-800">
                    {detail.idLocked ? "Locked" : "Unlocked"} &bull;{" "}
                    {detail.nominationLookupEligible ? "ALS Lookup Active" : "Not Eligible"}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    Zone / Year
                  </span>
                  <span className="font-semibold text-slate-800">
                    {detail.idZone || detail.currentZone || "—"} / {detail.idYear ?? "—"}
                  </span>
                </div>
              </div>

              {detail.stateZoneAudit?.hasMismatch && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-1">
                  <p className="font-black text-amber-950">
                    State–Zone Consistency Warning
                  </p>
                  <p>
                    State: <strong>{detail.state || "—"}</strong> &bull; Current Zone:{" "}
                    <strong>{detail.currentZone || "—"}</strong> &bull; ID Zone:{" "}
                    <strong>{detail.idZone || "—"}</strong> &bull; Correct Zone:{" "}
                    <strong>{detail.stateZoneAudit.expectedZone || "Unrecognized State"}</strong>
                  </p>
                  <p className="text-[11px] text-amber-900">
                    {detail.stateZoneAudit.summaryText}
                  </p>
                </div>
              )}

              {/* Editable Profile Form */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Certificate Name
                  </label>
                  <input
                    value={certificateName}
                    onChange={(e) => setCertificateName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Registered Email
                  </label>
                  <input
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Mobile
                  </label>
                  <input
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Current Designation
                  </label>
                  <input
                    value={currentDesignation}
                    onChange={(e) => setCurrentDesignation(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Institution
                  </label>
                  <input
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    District / City
                  </label>
                  <input
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    State / UT (Auto-derives Zone)
                  </label>
                  <select
                    value={stateVal}
                    onChange={(e) => setStateVal(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
                  >
                    <option value="">-- Select State --</option>
                    {STATES_AND_ZONES.map((s) => (
                      <option key={s.name} value={s.name}>
                        {s.name} ({s.zone})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Zone (Auto-derived, Read-Only)
                  </label>
                  <input
                    type="text"
                    readOnly
                    aria-readonly="true"
                    value={derivedAdminZone ? `${derivedAdminZone} Zone` : "Select valid State / UT"}
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 cursor-not-allowed"
                  />
                </div>
                {!detail.idLocked && (
                  <>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Category (Unlocked / Provisional)
                      </label>
                      <select
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
                      >
                        <option value="ALS">ALS</option>
                        <option value="BLS">BLS</option>
                        <option value="IM">IM</option>
                        <option value="IP">IP</option>
                        <option value="Instructor">Instructor (Unresolved)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Pending Qualification Year
                      </label>
                      <input
                        type="number"
                        value={idYear}
                        onChange={(e) => setIdYear(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                  </>
                )}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Review Reason / Admin Note
                  </label>
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={detail.reviewReason || "Enter review note or edit reason"}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveEdit}
                  className="rounded-lg bg-[#0f2942] hover:bg-slate-800 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  Save Edits
                </button>

                {!detail.idLocked && detail.category !== "IP" && (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-teal-200 bg-teal-50/70 px-3 py-1.5">
                    <select
                      value={finalizeCat}
                      onChange={(e) => setFinalizeCat(e.target.value)}
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                    >
                      <option value="ALS">ALS</option>
                      <option value="BLS">BLS</option>
                      <option value="IM">IM</option>
                    </select>
                    <span className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700">
                      Zone: {derivedAdminZone || detail.stateZoneAudit?.expectedZone || "Auto"}
                    </span>
                    <input
                      type="number"
                      placeholder="Year"
                      value={finalizeYear}
                      onChange={(e) => setFinalizeYear(e.target.value)}
                      className="w-20 rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                    />
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleFinalize}
                      className="rounded-lg bg-teal-700 hover:bg-teal-800 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                    >
                      Approve &amp; Finalize ID
                    </button>
                  </div>
                )}

                {!detail.idLocked && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      handleWithholdToggle(
                        detail.idStatus === "Withheld"
                          ? detail.category === "IM" || detail.category === "IP"
                            ? "Proposed tracking"
                            : "Proposed credential"
                          : "Withheld"
                      )
                    }
                    className="rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 px-3 py-2 text-xs font-bold text-amber-900 cursor-pointer"
                  >
                    {detail.idStatus === "Withheld" ? "Move Back to Proposed" : "Mark Withheld"}
                  </button>
                )}

                {detail.idLocked && detail.instructorId && (
                  <button
                    type="button"
                    onClick={() => setShowCorrectLockedId((v) => !v)}
                    className={`rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer ${
                      detail.stateZoneAudit?.hasIdZoneMismatch
                        ? "bg-amber-600 hover:bg-amber-700 text-white"
                        : "border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950"
                    }`}
                  >
                    Controlled Locked ID Correction
                  </button>
                )}

                {detail.category === "IM" && (
                  <button
                    type="button"
                    onClick={() => setShowPromote((v) => !v)}
                    className="rounded-lg bg-indigo-700 hover:bg-indigo-800 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    Upgrade IM &rarr; ALS Instructor
                  </button>
                )}
              </div>

              {showCorrectLockedId && detail.idLocked && detail.instructorId && (
                <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-black uppercase tracking-wider text-amber-950">
                      Controlled Locked ID Correction (Preserves {detail.instructorId} in Historical Aliases)
                    </h3>
                    <span className="rounded bg-white border border-amber-200 px-2 py-0.5 text-[11px] font-mono font-bold text-amber-950">
                      Next Target Format: {corrCat}-{ZONE_CODE_LETTER[corrDerivedZone] || "?"}-{corrYear || "YYYY"}-XX
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Corrected State / UT *
                      </label>
                      <select
                        value={corrState}
                        onChange={(e) => setCorrState(e.target.value)}
                        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="">-- Select State --</option>
                        {STATES_AND_ZONES.map((s) => (
                          <option key={s.name} value={s.name}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Auto-Derived Zone (Read-Only)
                      </label>
                      <input
                        type="text"
                        readOnly
                        aria-readonly="true"
                        value={corrDerivedZone ? `${corrDerivedZone} Zone` : "Select valid State / UT"}
                        className="w-full rounded border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 cursor-not-allowed"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Qualification Year *
                      </label>
                      <input
                        type="number"
                        value={corrYear}
                        onChange={(e) => setCorrYear(e.target.value)}
                        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Category
                      </label>
                      <select
                        value={corrCat}
                        onChange={(e) => setCorrCat(e.target.value)}
                        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="ALS">ALS</option>
                        <option value="BLS">BLS</option>
                        <option value="IM">IM</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Mandatory Audit Reason for Locked ID Replacement *
                    </label>
                    <input
                      value={corrReason}
                      onChange={(e) => setCorrReason(e.target.value)}
                      placeholder={`e.g. Correct ${detail.instructorId} zone mismatch to match ${corrState || "State"} (${corrDerivedZone || "official"} Zone)`}
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleCorrectLockedId}
                    className="rounded-lg bg-amber-700 hover:bg-amber-800 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    Generate &amp; Apply Corrected Locked ID
                  </button>
                </div>
              )}

              {showPromote && detail.category === "IM" && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 space-y-3">
                  <h3 className="text-xs font-black uppercase tracking-wider text-indigo-950">
                    IM-to-ALS Progression (Preserves {detail.registryKey} &amp; Old IM ID {detail.instructorId || "None"})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Verified ALS Qualification Year *
                      </label>
                      <input
                        type="number"
                        value={promoYear}
                        onChange={(e) => setPromoYear(e.target.value)}
                        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Effective Date (Optional)
                      </label>
                      <input
                        type="date"
                        value={promoDate}
                        onChange={(e) => setPromoDate(e.target.value)}
                        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Confirmed State (Derives Zone)
                      </label>
                      <select
                        value={promoState}
                        onChange={(e) => setPromoState(e.target.value)}
                        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="">Keep existing</option>
                        {STATES_AND_ZONES.map((s) => (
                          <option key={s.name} value={s.name}>
                            {s.name} ({s.zone})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Monitoring Course Verification Note *
                    </label>
                    <input
                      value={promoNote}
                      onChange={(e) => setPromoNote(e.target.value)}
                      placeholder="Verified monitoring completion course & effective ALS date"
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handlePromoteImToAls}
                    className="rounded-lg bg-indigo-700 hover:bg-indigo-800 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    Confirm &amp; Allocate New ALS ID
                  </button>
                </div>
              )}

              {detail.alsQualificationHistory && (
                <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-black text-[#0f2942] uppercase tracking-wider text-[11px]">
                        ALS Instructor Qualification History
                      </span>
                      <div className="text-slate-700 mt-0.5">
                        Claimed Full ALS Qualification Year:{" "}
                        <strong className="text-[#0f2942]">
                          {detail.alsQualificationHistory.yearBecameFullAls ?? "—"}
                        </strong>
                        {detail.alsQualificationSubmittedAt && (
                          <span className="text-slate-500 ml-2">
                            (Submitted{" "}
                            {new Date(detail.alsQualificationSubmittedAt).toLocaleString()}
                            )
                          </span>
                        )}
                      </div>
                    </div>
                    {detail.temporaryInstructorId && (
                      <span
                        className={`rounded-lg px-2.5 py-1 font-mono font-bold text-[11px] ${
                          detail.idLocked
                            ? "bg-emerald-100 text-emerald-900"
                            : "bg-amber-100 text-amber-950 border border-amber-300"
                        }`}
                      >
                        {detail.temporaryInstructorId}
                        {detail.idLocked
                          ? ` → ${detail.instructorId}`
                          : " • Pending Admin Verification"}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {[
                      {
                        label: "A. ALS Instructor Course",
                        c: detail.alsQualificationHistory.alsInstructorCourse,
                      },
                      {
                        label: "B. First Monitoring Course",
                        c: detail.alsQualificationHistory.firstMonitoringCourse,
                      },
                      {
                        label: "C. Second Monitoring Course",
                        c: detail.alsQualificationHistory.secondMonitoringCourse,
                      },
                    ].map(({ label, c }) => (
                      <div
                        key={label}
                        className="rounded-lg border border-slate-200 bg-white p-3 space-y-1"
                      >
                        <div className="font-bold text-[#0f2942]">{label}</div>
                        <div>
                          <span className="text-slate-500">Date / Year:</span>{" "}
                          <strong>{c?.courseDateOrYear || "—"}</strong>
                        </div>
                        <div>
                          <span className="text-slate-500">Venue &amp; City:</span>{" "}
                          <span>{c?.venueAndCity || "—"}</span>
                        </div>
                        <div>
                          <span className="text-slate-500">Director:</span>{" "}
                          <span>{c?.courseDirectorName || "—"}</span>
                        </div>
                        {c?.courseId && (
                          <div>
                            <span className="text-slate-500">Course ID:</span>{" "}
                            <span className="font-mono">{c.courseId}</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {detail.linkedNominations && detail.linkedNominations.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-2">
                  <div className="font-bold uppercase tracking-wider text-[11px] text-[#0f2942]">
                    Linked Self-Nominations ({detail.linkedNominations.length})
                  </div>
                  <div className="space-y-1.5">
                    {detail.linkedNominations.map((nom) => (
                      <div
                        key={nom.id}
                        className="rounded border border-slate-200 bg-white px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-mono font-bold text-[#0f2942]">
                            {nom.referenceNumber}
                          </span>{" "}
                          <span className="text-slate-600">
                            ({nom.nominationCycle})
                          </span>
                        </div>
                        <div className="text-slate-700">
                          ID: <span className="font-mono font-semibold">{nom.alsInstructorId}</span>
                          {nom.temporaryAlsInstructorId &&
                            nom.temporaryAlsInstructorId !== nom.alsInstructorId && (
                              <span className="text-slate-500 ml-1.5 font-mono">
                                (Orig. {nom.temporaryAlsInstructorId})
                              </span>
                            )}
                          <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold">
                            {nom.verificationStatus}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ALS Activity Status & Submitted Course Participation Logs */}
              {detail.category === "ALS" && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold text-[#0f2942] mr-2">
                        ALS Activity Status:
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                          detail.activityStatus === "ACTIVE"
                            ? "bg-emerald-100 text-emerald-900"
                            : "bg-amber-100 text-amber-950"
                        }`}
                      >
                        {detail.activityStatus || "DORMANT"}
                      </span>
                      <span className="text-slate-600 ml-2">
                        {detail.activityStatusNote || ""}
                      </span>
                    </div>
                    <div className="text-slate-700 font-semibold">
                      12m: {detail.activityCoursesLast12Months ?? 0} • 24m:{" "}
                      {detail.activityCoursesLast24Months ?? 0}
                    </div>
                  </div>
                  {detail.courseLogs && detail.courseLogs.length > 0 ? (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {detail.courseLogs.map((cl) => (
                        <div
                          key={cl.id}
                          className="rounded border border-slate-200 bg-white px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-bold text-[#0f2942]">
                              {cl.courseDate.split("T")[0]} &mdash; {cl.venue}
                            </div>
                            <div className="text-slate-600">
                              Director: {cl.courseDirectorName}
                              {cl.courseId ? ` • ID: ${cl.courseId}` : ""}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                cl.verificationStatus === "VERIFIED"
                                  ? "bg-emerald-100 text-emerald-900"
                                  : cl.verificationStatus === "REJECTED"
                                  ? "bg-rose-100 text-rose-900"
                                  : "bg-amber-100 text-amber-900"
                              }`}
                            >
                              {cl.verificationStatus}
                            </span>
                            {cl.verificationStatus !== "VERIFIED" && (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={async () => {
                                  setSaving(true);
                                  try {
                                    await fetch(
                                      `/api/admin/iap-als-bls/instructors/${recordId}`,
                                      {
                                        method: "PATCH",
                                        headers: { "Content-Type": "application/json" },
                                        body: JSON.stringify({
                                          action: "VERIFY_COURSE_LOG",
                                          courseLogId: cl.id,
                                          decision: "VERIFIED",
                                        }),
                                      }
                                    );
                                    await load();
                                    onChanged();
                                  } finally {
                                    setSaving(false);
                                  }
                                }}
                                className="rounded bg-emerald-700 hover:bg-emerald-800 px-2 py-0.5 text-[10px] font-bold text-white cursor-pointer"
                              >
                                Verify
                              </button>
                            )}
                            {cl.verificationStatus !== "REJECTED" && (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={async () => {
                                  setSaving(true);
                                  try {
                                    await fetch(
                                      `/api/admin/iap-als-bls/instructors/${recordId}`,
                                      {
                                        method: "PATCH",
                                        headers: { "Content-Type": "application/json" },
                                        body: JSON.stringify({
                                          action: "VERIFY_COURSE_LOG",
                                          courseLogId: cl.id,
                                          decision: "REJECTED",
                                        }),
                                      }
                                    );
                                    await load();
                                    onChanged();
                                  } finally {
                                    setSaving(false);
                                  }
                                }}
                                className="rounded bg-rose-700 hover:bg-rose-800 px-2 py-0.5 text-[10px] font-bold text-white cursor-pointer"
                              >
                                Reject
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">
                      No ALS instructor courses submitted yet.
                    </p>
                  )}
                </div>
              )}

              {Array.isArray(detail.alternateEmails) &&
                detail.alternateEmails.length > 0 && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs">
                    <span className="font-bold text-amber-950 block mb-1">
                      Unverified / Conflicting Source Alternate Emails (Not Login-Authorized)
                    </span>
                    <div className="text-amber-900 font-mono text-[11px]">
                      {JSON.stringify(detail.alternateEmails)}
                    </div>
                  </div>
                )}

              {/* Historical Aliases & Audit Trail */}
              {(aliases.length > 0 || detail.legacyId) && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <span className="text-[11px] font-bold uppercase text-slate-600 block mb-1">
                    Historical IDs &amp; Credential Progression
                  </span>
                  <ul className="text-xs text-slate-700 space-y-1">
                    {detail.legacyId && (
                      <li className="font-mono">Legacy ID: {detail.legacyId}</li>
                    )}
                    {aliases.map((al, i) => (
                      <li key={i} className="font-mono">
                        {al.instructorId} ({al.category}) &mdash; {al.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                  Audit &amp; Allocation Trail
                </h3>
                {detail.auditLogs.length === 0 ? (
                  <p className="text-xs text-slate-500">No post-import changes recorded.</p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {detail.auditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="rounded border border-slate-200 px-3 py-2 text-xs bg-slate-50/70"
                      >
                        <div className="flex justify-between font-semibold text-slate-800">
                          <span>{log.actionType}</span>
                          <span className="text-slate-500">
                            {new Date(log.createdAt).toLocaleString()}
                          </span>
                        </div>
                        {log.allocatedInstructorId && (
                          <div className="font-mono text-[#0f2942]">
                            {log.previousInstructorId ? `${log.previousInstructorId} → ` : ""}
                            {log.allocatedInstructorId}
                          </div>
                        )}
                        {log.note && <div className="text-slate-600">{log.note}</div>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function FastTrackZoneModal({
  onClose,
  onApproved,
}: {
  onClose: () => void;
  onApproved: () => void;
}) {
  const [rows, setRows] = useState<FastTrackPreviewRow[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    fetch("/api/admin/iap-als-bls/instructors/bulk-approve")
      .then((r) => r.json())
      .then((d) => {
        if (d.success) {
          setRows(d.records || []);
          setSelected(
            (d.records || [])
              .filter(
                (r: FastTrackPreviewRow) =>
                  r.allocationPlan !== "MISSING_STATE_OR_YEAR" &&
                  r.allocationPlan !== "DEFERRED_IP_SKIP"
              )
              .map((r: FastTrackPreviewRow) => r.id)
          );
        } else {
          setError(d.error || "Unable to load preview.");
        }
      })
      .catch(() => setError("Network error loading fast-track preview."))
      .finally(() => setLoading(false));
  }, []);

  const toggle = (id: string) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleApprove = async () => {
    if (selected.length === 0) return;
    setSubmitting(true);
    setError(null);
    setResultMsg(null);
    try {
      const res = await fetch("/api/admin/iap-als-bls/instructors/bulk-approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "FAST_TRACK_ZONE_APPROVE",
          recordIds: selected,
          note: "Fast-track approved: official state-to-zone mapping verified (AP/Telangana -> Central Zone)",
        }),
      });
      const d = await res.json();
      if (!res.ok || !d.success) {
        setError(d.error || "Fast-track approval failed.");
      } else {
        setResultMsg(
          `Approved cleanly: ${d.finalizedExisting?.length || 0} kept proposed ID, ${
            d.allocatedNew?.length || 0
          } reallocated in derived zone, ${d.skipped?.length || 0} skipped.`
        );
        onApproved();
      }
    } catch {
      setError("Network error executing fast-track approval.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-4xl rounded-2xl bg-white shadow-2xl border border-slate-200 max-h-[88vh] flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base sm:text-lg font-black text-[#0f2942]">
              Fast-Track Review: State vs. Zone Discrepancy Only
            </h2>
            <p className="text-xs text-slate-600">
              Includes only pending records where the sole discrepancy is reported zone vs. official state-to-zone mapping (Andhra Pradesh &amp; Telangana &rarr; Central Zone).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold cursor-pointer"
          >
            Close
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {error && (
            <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs font-semibold text-red-900">
              {error}
            </div>
          )}
          {resultMsg && (
            <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">
              {resultMsg}
            </div>
          )}
          {loading ? (
            <p className="text-xs text-slate-500 text-center py-6">Loading fast-track candidates...</p>
          ) : rows.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-6">
              No pending zone-only discrepancy records remain.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5">Select</th>
                    <th className="px-3 py-2.5">Name / Category</th>
                    <th className="px-3 py-2.5">State</th>
                    <th className="px-3 py-2.5">Reported &rarr; Approved Zone</th>
                    <th className="px-3 py-2.5">Proposed ID</th>
                    <th className="px-3 py-2.5">Allocation Plan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {rows.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5">
                        <input
                          type="checkbox"
                          checked={selected.includes(r.id)}
                          disabled={
                            r.allocationPlan === "MISSING_STATE_OR_YEAR" ||
                            r.allocationPlan === "DEFERRED_IP_SKIP"
                          }
                          onChange={() => toggle(r.id)}
                        />
                      </td>
                      <td className="px-3 py-2.5 font-semibold">
                        <div>{r.displayName}</div>
                        <div className="text-[11px] text-slate-500">
                          {r.category} &bull; {r.idYear || "No year"}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">{r.state || "—"}</td>
                      <td className="px-3 py-2.5">
                        <span className="text-rose-700 line-through mr-1">
                          {r.reportedZone || "—"}
                        </span>
                        &rarr;{" "}
                        <span className="font-bold text-teal-800">
                          {r.approvedZone || "—"}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-mono">
                        {r.proposedInstructorId || "None"}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold">
                          {r.allocationPlan}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3.5 bg-slate-50 rounded-b-2xl">
          <span className="text-xs text-slate-600">
            Selected: <strong>{selected.length}</strong> of {rows.length}
          </span>
          <button
            type="button"
            disabled={submitting || selected.length === 0}
            onClick={handleApprove}
            className="rounded-lg bg-teal-700 hover:bg-teal-800 disabled:bg-slate-400 px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            {submitting ? "Allocating & Finalizing..." : `Approve & Finalize Selected (${selected.length})`}
          </button>
        </div>
      </div>
    </div>
  );
}

export function AddInstructorModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const [certificateName, setCertificateName] = useState("");
  const [category, setCategory] = useState("ALS");
  const [stateVal, setStateVal] = useState("");
  const [district, setDistrict] = useState("");
  const [institution, setInstitution] = useState("");
  const [currentDesignation, setCurrentDesignation] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [idYear, setIdYear] = useState(String(new Date().getFullYear()));
  const [finalizeImmediately, setFinalizeImmediately] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/iap-als-bls/instructors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          certificateName,
          category,
          state: stateVal,
          district,
          institution,
          currentDesignation,
          email,
          mobile,
          idYear: idYear ? Number(idYear) : undefined,
          finalizeImmediately,
        }),
      });
      const d = await res.json();
      if (!res.ok || !d.success) {
        setError(d.error || "Failed to add instructor.");
      } else {
        onCreated();
        onClose();
      }
    } catch {
      setError("Network error creating instructor.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <form
        onSubmit={handleCreate}
        className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200 p-5 space-y-4 text-xs"
      >
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h2 className="text-base font-black text-[#0f2942]">Add New Instructor Record</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-bold text-slate-500 cursor-pointer"
          >
            Close
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-red-300 bg-red-50 p-2.5 text-red-900 font-semibold">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-bold mb-1">Full Certificate Name *</label>
            <input
              required
              value={certificateName}
              onChange={(e) => setCertificateName(e.target.value)}
              className="w-full rounded border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">Category *</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded border border-slate-300 px-3 py-2 bg-white"
            >
              <option value="ALS">ALS Instructor</option>
              <option value="BLS">BLS Instructor</option>
              <option value="IM">IM (Monitoring)</option>
              <option value="IP">IP (Pending)</option>
            </select>
          </div>
          <div>
            <label className="block font-bold mb-1">State / UT (Derives Zone) *</label>
            <select
              required
              value={stateVal}
              onChange={(e) => setStateVal(e.target.value)}
              className="w-full rounded border border-slate-300 px-3 py-2 bg-white"
            >
              <option value="">Select State</option>
              {STATES_AND_ZONES.map((s) => (
                <option key={s.name} value={s.name}>
                  {s.name} ({s.zone})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold mb-1">Zone (Auto-derived, Read-Only)</label>
            <input
              id="addInstructorDerivedZone"
              type="text"
              readOnly
              aria-readonly="true"
              value={
                deriveShortZoneFromStateName(stateVal)
                  ? `${deriveShortZoneFromStateName(stateVal)} Zone`
                  : "Select State / UT first"
              }
              className="w-full rounded border border-slate-200 bg-slate-100 px-3 py-2 font-semibold text-slate-700 cursor-not-allowed"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">Qualification / Course Year</label>
            <input
              type="number"
              value={idYear}
              onChange={(e) => setIdYear(e.target.value)}
              className="w-full rounded border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">Mobile</label>
            <input
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              className="w-full rounded border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">Designation</label>
            <input
              value={currentDesignation}
              onChange={(e) => setCurrentDesignation(e.target.value)}
              className="w-full rounded border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">Institution</label>
            <input
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              className="w-full rounded border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">District / City</label>
            <input
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full rounded border border-slate-300 px-3 py-2"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 cursor-pointer">
          <input
            type="checkbox"
            checked={finalizeImmediately}
            disabled={category === "IP"}
            onChange={(e) => setFinalizeImmediately(e.target.checked)}
          />
          <span className="font-semibold text-slate-800">
            Allocate finalized ID immediately upon creation (not available for deferred IP)
          </span>
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 font-bold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[#0f2942] hover:bg-teal-800 px-4 py-2 font-bold text-white cursor-pointer"
          >
            {saving ? "Saving..." : "Create Record"}
          </button>
        </div>
      </form>
    </div>
  );
}
