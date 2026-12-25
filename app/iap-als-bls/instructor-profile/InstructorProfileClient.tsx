"use client";

import React, { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { STATES_AND_ZONES } from "@/lib/indiaLocationMap";

interface ProfileChangeRequestDTO {
  id: string;
  requestType: string;
  status: string;
  proposedUpdates: Record<string, unknown>;
  evidenceNote: string | null;
  adminNote: string | null;
  createdAt: string;
}

interface CourseLogDTO {
  id: string;
  courseDate: string;
  venue: string;
  courseDirectorName: string;
  courseId: string | null;
  verificationStatus: string;
  reviewNote: string | null;
  createdAt: string;
}

interface AlsQualificationCourseDTO {
  courseDateOrYear: string;
  venueAndCity: string;
  courseDirectorName: string;
  courseId: string | null;
}

interface AlsQualificationHistoryDTO {
  yearBecameFullAls: number;
  alsInstructorCourse: AlsQualificationCourseDTO;
  firstMonitoringCourse: AlsQualificationCourseDTO;
  secondMonitoringCourse: AlsQualificationCourseDTO;
  submittedAt?: string;
}

interface InstructorProfileDTO {
  registryKey: string;
  instructorId: string | null;
  temporaryInstructorId?: string | null;
  eligibleForQualificationHistory?: boolean;
  alsQualificationHistory?: AlsQualificationHistoryDTO | null;
  alsQualificationSubmittedAt?: string | null;
  idStatus: string;
  idLocked: boolean;
  category: string;
  credentialTitle: string | null;
  displayName: string;
  certificateName: string;
  currentDesignation: string;
  institution: string;
  district: string;
  state: string;
  currentZone: string;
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
  idZone: string;
  idYear: number | null;
  credentialDate: string;
  datePrecision: string;
  email: string;
  mobile: string;
  reviewRequired: boolean;
  reviewReason: string | null;
  activityStatus: string | null;
  activityStatusNote: string | null;
  activityCoursesLast12Months: number;
  activityCoursesLast24Months: number;
  alternateEmails?: Array<{ email?: string; verified?: boolean }>;
  highlightedFields: string[];
  courseLogs: CourseLogDTO[];
  changeRequests: ProfileChangeRequestDTO[];
}

export default function InstructorProfileConfirmationPage() {
  const [authLoading, setAuthLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [profile, setProfile] = useState<InstructorProfileDTO | null>(null);

  // Magic link login state
  const [loginEmail, setLoginEmail] = useState("");
  const [linkSentMsg, setLinkSentMsg] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [sendingLink, setSendingLink] = useState(false);

  // Profile confirmation form state
  const [certificateName, setCertificateName] = useState("");
  const [mobile, setMobile] = useState("");
  const [currentDesignation, setCurrentDesignation] = useState("");
  const [institution, setInstitution] = useState("");
  const [district, setDistrict] = useState("");
  const [stateVal, setStateVal] = useState("");
  const [blsYear, setBlsYear] = useState("");
  const [alsCourseYear, setAlsCourseYear] = useState("");
  const [alsCourseDate, setAlsCourseDate] = useState("");
  const [monitoringDetails, setMonitoringDetails] = useState("");
  const [evidenceNote, setEvidenceNote] = useState("");

  // Locked field change request
  const [showLockedReq, setShowLockedReq] = useState(false);
  const [lockedNote, setLockedNote] = useState("");
  const [requestedId, setRequestedId] = useState("");
  const [requestedYear, setRequestedYear] = useState("");
  const [requestedEmailChange, setRequestedEmailChange] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitMsg, setSubmitMsg] = useState<string | null>(null);
  const [submitErr, setSubmitErr] = useState<string | null>(null);

  // ALS Course Participation Log state (preceding 2 years)
  const [courseDate, setCourseDate] = useState("");
  const [courseVenue, setCourseVenue] = useState("");
  const [courseDirector, setCourseDirector] = useState("");
  const [courseIdOpt, setCourseIdOpt] = useState("");
  const [courseBusy, setCourseBusy] = useState(false);
  const [courseErr, setCourseErr] = useState<string | null>(null);
  const [courseMsg, setCourseMsg] = useState<string | null>(null);

  // Return-to-nomination flow flag (non-PII, session-scoped)
  const [returnToNomination, setReturnToNomination] = useState(false);

  // Conditional ALS Instructor Qualification History state (only full ALS without verified permanent ID)
  const [qualCourseADate, setQualCourseADate] = useState("");
  const [qualCourseAVenue, setQualCourseAVenue] = useState("");
  const [qualCourseADirector, setQualCourseADirector] = useState("");
  const [qualCourseAId, setQualCourseAId] = useState("");
  const [qualCourseBDate, setQualCourseBDate] = useState("");
  const [qualCourseBVenue, setQualCourseBVenue] = useState("");
  const [qualCourseBDirector, setQualCourseBDirector] = useState("");
  const [qualCourseBId, setQualCourseBId] = useState("");
  const [qualCourseCDate, setQualCourseCDate] = useState("");
  const [qualCourseCVenue, setQualCourseCVenue] = useState("");
  const [qualCourseCDirector, setQualCourseCDirector] = useState("");
  const [qualCourseCId, setQualCourseCId] = useState("");
  const [qualBusy, setQualBusy] = useState(false);
  const [qualErr, setQualErr] = useState<string | null>(null);
  const [qualMsg, setQualMsg] = useState<string | null>(null);

  const derivedAlsQualYear = (() => {
    const matches = Array.from(
      qualCourseCDate.matchAll(/(?<!\d)(19\d{2}|20\d{2})(?!\d)/g)
    ).map((m) => Number(m[1]));
    const unique = Array.from(new Set(matches));
    if (unique.length !== 1) return null;
    const yr = unique[0];
    const currentYear = new Date().getFullYear();
    return yr >= 1980 && yr <= currentYear ? yr : null;
  })();

  const loadProfile = useCallback(async () => {
    setAuthLoading(true);
    try {
      const res = await fetch("/api/iap-als-bls/instructor-profile/me");
      if (res.status === 401) {
        setAuthenticated(false);
        setProfile(null);
        return;
      }
      const d = await res.json();
      if (d.success && d.profile) {
        const p: InstructorProfileDTO = d.profile;
        setAuthenticated(true);
        setProfile(p);
        setCertificateName(p.certificateName || "");
        setMobile(p.mobile || "");
        setCurrentDesignation(p.currentDesignation || "");
        setInstitution(p.institution || "");
        setDistrict(p.district || "");
        setStateVal(p.state || "");
        if (p.category === "BLS" && p.idYear) setBlsYear(String(p.idYear));
        if (p.category === "IM" && p.idYear) setAlsCourseYear(String(p.idYear));
        if (p.alsQualificationHistory) {
          const h = p.alsQualificationHistory;
          if (h.alsInstructorCourse) {
            setQualCourseADate(h.alsInstructorCourse.courseDateOrYear || "");
            setQualCourseAVenue(h.alsInstructorCourse.venueAndCity || "");
            setQualCourseADirector(h.alsInstructorCourse.courseDirectorName || "");
            setQualCourseAId(h.alsInstructorCourse.courseId || "");
          }
          if (h.firstMonitoringCourse) {
            setQualCourseBDate(h.firstMonitoringCourse.courseDateOrYear || "");
            setQualCourseBVenue(h.firstMonitoringCourse.venueAndCity || "");
            setQualCourseBDirector(h.firstMonitoringCourse.courseDirectorName || "");
            setQualCourseBId(h.firstMonitoringCourse.courseId || "");
          }
          if (h.secondMonitoringCourse) {
            setQualCourseCDate(h.secondMonitoringCourse.courseDateOrYear || "");
            setQualCourseCVenue(h.secondMonitoringCourse.venueAndCity || "");
            setQualCourseCDirector(h.secondMonitoringCourse.courseDirectorName || "");
            setQualCourseCId(h.secondMonitoringCourse.courseId || "");
          }
        }
      }
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sourceParam = params.get("source");
    const returnToParam = params.get("returnTo");
    const token = params.get("token");

    try {
      if (sourceParam === "nomination" || returnToParam === "nomination") {
        window.sessionStorage.setItem("iap_profile_return_source", "nomination");
        setReturnToNomination(true);
      } else if (window.sessionStorage.getItem("iap_profile_return_source") === "nomination") {
        setReturnToNomination(true);
      }
    } catch {
      if (sourceParam === "nomination" || returnToParam === "nomination") {
        setReturnToNomination(true);
      }
    }

    if (token || sourceParam || returnToParam) {
      window.history.replaceState({}, "", "/iap-als-bls/instructor-profile");
    }

    if (token) {
      fetch("/api/iap-als-bls/instructor-profile/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      })
        .then(async (r) => {
          const d = await r.json().catch(() => null);
          if (!r.ok || !d?.success) {
            setLinkError(d?.message || "Invalid or expired sign-in link.");
          }
          await loadProfile();
        })
        .catch(() => loadProfile());
    } else {
      loadProfile();
    }
  }, [loadProfile]);

  const handleSendLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingLink(true);
    setLinkError(null);
    setLinkSentMsg(null);
    try {
      const res = await fetch("/api/iap-als-bls/instructor-profile/auth/send-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: loginEmail.trim(),
          returnTo: returnToNomination ? "nomination" : undefined,
        }),
      });
      const d = await res.json().catch(() => null);
      if (!res.ok || !d?.success) {
        setLinkError(d?.message || "Unable to send sign-in link.");
      } else {
        setLinkSentMsg(d.message);
      }
    } catch {
      setLinkError("Network error requesting sign-in link.");
    } finally {
      setSendingLink(false);
    }
  };

  const handleSubmitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSubmitting(true);
    setSubmitErr(null);
    setSubmitMsg(null);

    const requestType =
      profile.category === "BLS"
        ? "BLS_YEAR_CONFIRMATION"
        : profile.category === "IM"
        ? "IM_MONITORING_CONFIRMATION"
        : "PROFILE_CORRECTION";

    try {
      const res = await fetch("/api/iap-als-bls/instructor-profile/me", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestType,
          certificateName,
          mobile,
          currentDesignation,
          institution,
          district,
          state: stateVal,
          blsQualificationYear: profile.category === "BLS" ? blsYear : undefined,
          alsCourseYear: profile.category === "IM" ? alsCourseYear : undefined,
          alsCourseDate: profile.category === "IM" ? alsCourseDate : undefined,
          monitoringDetails:
            profile.category === "IM" ? monitoringDetails : undefined,
          evidenceNote,
        }),
      });
      const d = await res.json();
      if (!res.ok || !d.success) {
        setSubmitErr(d.error || "Unable to submit updates.");
      } else {
        setSubmitMsg(d.message);
        setEvidenceNote("");
        await loadProfile();
      }
    } catch {
      setSubmitErr("Network error submitting profile updates.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitLockedChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitErr(null);
    setSubmitMsg(null);
    try {
      const res = await fetch("/api/iap-als-bls/instructor-profile/me", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestType: "LOCKED_CREDENTIAL_REQUEST",
          requestedInstructorId: requestedId,
          requestedIdYear: requestedYear,
          requestedEmailChange,
          evidenceNote: lockedNote,
        }),
      });
      const d = await res.json();
      if (!res.ok || !d.success) {
        setSubmitErr(d.error || "Unable to submit credential change request.");
      } else {
        setSubmitMsg(d.message);
        setShowLockedReq(false);
        setLockedNote("");
        await loadProfile();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddCourseLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setCourseBusy(true);
    setCourseErr(null);
    setCourseMsg(null);
    try {
      const res = await fetch("/api/iap-als-bls/instructor-profile/courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseDate,
          venue: courseVenue,
          courseDirectorName: courseDirector,
          courseId: courseIdOpt,
        }),
      });
      const d = await res.json().catch(() => null);
      if (!res.ok || !d?.success) {
        setCourseErr(d?.error || "Unable to save ALS course participation.");
      } else {
        setCourseDate("");
        setCourseVenue("");
        setCourseDirector("");
        setCourseIdOpt("");
        setCourseMsg("Course entry saved and ALS activity status recalculated.");
        await loadProfile();
      }
    } catch {
      setCourseErr("Network error saving course entry.");
    } finally {
      setCourseBusy(false);
    }
  };

  const handleDeleteCourseLog = async (courseLogId: string) => {
    setCourseBusy(true);
    setCourseErr(null);
    setCourseMsg(null);
    try {
      const res = await fetch(
        `/api/iap-als-bls/instructor-profile/courses?id=${encodeURIComponent(courseLogId)}`,
        { method: "DELETE" }
      );
      const d = await res.json().catch(() => null);
      if (!res.ok || !d?.success) {
        setCourseErr(d?.error || "Unable to delete course entry.");
      } else {
        await loadProfile();
      }
    } finally {
      setCourseBusy(false);
    }
  };

  const handleSubmitQualificationHistory = async (e: React.FormEvent) => {
    e.preventDefault();
    setQualBusy(true);
    setQualErr(null);
    setQualMsg(null);
    if (!derivedAlsQualYear) {
      setQualErr(
        `Please include a valid 4-digit year (1980–${new Date().getFullYear()}) in C. Second Monitoring Course (Course date or year) so your full ALS qualification year can be derived automatically.`
      );
      setQualBusy(false);
      return;
    }
    try {
      const res = await fetch("/api/iap-als-bls/instructor-profile/qualification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          alsInstructorCourse: {
            courseDateOrYear: qualCourseADate,
            venueAndCity: qualCourseAVenue,
            courseDirectorName: qualCourseADirector,
            courseId: qualCourseAId || null,
          },
          firstMonitoringCourse: {
            courseDateOrYear: qualCourseBDate,
            venueAndCity: qualCourseBVenue,
            courseDirectorName: qualCourseBDirector,
            courseId: qualCourseBId || null,
          },
          secondMonitoringCourse: {
            courseDateOrYear: qualCourseCDate,
            venueAndCity: qualCourseCVenue,
            courseDirectorName: qualCourseCDirector,
            courseId: qualCourseCId || null,
          },
        }),
      });
      const d = await res.json().catch(() => null);
      if (!res.ok || !d?.success) {
        setQualErr(
          d?.message ||
            "Unable to save ALS Instructor Qualification History. Please check all required fields."
        );
      } else {
        setQualMsg(
          `Temporary ALS Instructor ID generated: ${d.temporaryInstructorId}. Status: Pending administrative verification.`
        );
        await loadProfile();
      }
    } catch {
      setQualErr("Network error saving qualification history.");
    } finally {
      setQualBusy(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/iap-als-bls/instructor-profile/auth/logout", {
      method: "POST",
    });
    setAuthenticated(false);
    setProfile(null);
  };

  const isHighlighted = (f: string) =>
    Boolean(profile?.highlightedFields.includes(f));

  const fieldCls = (f: string) =>
    `w-full rounded-xl border px-3 py-2 text-sm bg-white ${
      isHighlighted(f)
        ? "border-amber-500 ring-2 ring-amber-200/70"
        : "border-slate-300"
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 py-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Image
              src="/IAP%20ALS%20BLS%20Logo.jpg"
              alt="IAP ALS–BLS Group Emblem"
              width={532}
              height={364}
              className="h-14 w-auto object-contain shrink-0"
              priority
            />
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.15em] text-teal-800">
                Indian Academy of Pediatrics
              </p>
              <h1 className="text-lg sm:text-xl font-black text-[#0f2942]">
                Instructor Registry Confirmation Portal
              </h1>
            </div>
          </div>
          {authenticated && (
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              Sign Out
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-4xl px-4 sm:px-6 py-8 space-y-6">
        {authLoading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            Loading instructor session...
          </div>
        ) : !authenticated || !profile ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-2xs space-y-5 max-w-xl mx-auto">
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-[#0f2942]">
                Verify Registered Email to Access Your Profile
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Enter your registered IAP ALS–BLS email address. We will send an expiring one-time sign-in link to confirm missing profile fields or submit corrections for administrative review.
              </p>
            </div>

            {linkError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900 font-semibold">
                {linkError}
              </div>
            )}
            {linkSentMsg && (
              <div className="rounded-xl border border-teal-300 bg-teal-50 px-4 py-3 text-xs text-teal-950 font-medium">
                {linkSentMsg}
              </div>
            )}

            <form onSubmit={handleSendLink} className="space-y-3">
              <div>
                <label
                  htmlFor="instructorAuthEmail"
                  className="block text-sm font-semibold text-slate-800 mb-1"
                >
                  Registered email address
                </label>
                <input
                  id="instructorAuthEmail"
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={sendingLink}
                className="w-full rounded-xl bg-[#0f2942] hover:bg-teal-800 py-2.5 text-sm font-bold text-white cursor-pointer"
              >
                {sendingLink ? "Preparing Sign-In Link..." : "Send One-Time Login Link"}
              </button>
            </form>

            <p className="text-xs text-slate-500 border-t border-slate-200 pt-3">
              <strong>Historical ALS records without registered email:</strong> Please contact your Zonal Coordinator or National Secretariat for admin-mediated manual verification and email addition.
            </p>
            <div className="text-xs font-bold text-[#0f2942]">
              <Link href="/iap-als-bls/instructor-lookup" className="underline underline-offset-2">
                &larr; Back to General Instructor ID Lookup
              </Link>
            </div>
          </section>
        ) : (
          <>
            {/* Credential Summary Card (Locked Fields) */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-mono text-slate-500">
                    Registry Key: {profile.registryKey}
                  </span>
                  <h2 className="text-lg font-black text-[#0f2942]">
                    {profile.displayName}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLockedReq((v) => !v)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-[#0f2942] hover:bg-slate-50 cursor-pointer"
                >
                  Request Change to Locked Fields
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50 rounded-xl p-3.5 border border-slate-200">
                <div>
                  <span className="text-slate-500 block">
                    {profile.instructorId
                      ? "Instructor ID (Locked)"
                      : profile.temporaryInstructorId
                      ? "Temporary Instructor ID"
                      : "Instructor ID"}
                  </span>
                  <span className="font-mono font-bold text-[#0f2942]">
                    {profile.instructorId ||
                      profile.temporaryInstructorId ||
                      "Pending Allocation"}
                  </span>
                  {!profile.instructorId && profile.temporaryInstructorId && (
                    <span className="block text-[10px] font-semibold text-amber-800 mt-0.5">
                      Pending administrative verification
                    </span>
                  )}
                </div>
                <div>
                  <span className="text-slate-500 block">Credential Category</span>
                  <span className="font-bold">{profile.category} ({profile.idStatus})</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Approved ID Zone</span>
                  <span className="font-bold">{profile.idZone || "Pending"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Approved ID Year</span>
                  <span className="font-bold">{profile.idYear ?? "Pending"}</span>
                </div>
              </div>

              {profile.stateZoneAudit?.hasMismatch && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
                  <p className="font-bold">
                    State–Zone Consistency Warning
                  </p>
                  <p className="mt-1">
                    State: <strong>{profile.state || "—"}</strong> &bull; Current Zone:{" "}
                    <strong>{profile.currentZone || "—"}</strong> &bull; Expected Official Zone:{" "}
                    <strong>{profile.stateZoneAudit.expectedZone || "Unrecognized State"}</strong>
                  </p>
                  <p className="mt-1 text-amber-900">
                    {profile.stateZoneAudit.summaryText}. Zone is automatically derived from your State / UT. Ensure your State / UT below is accurate; locked Instructor IDs with zonal discrepancies are reviewed and corrected by the administrator.
                  </p>
                </div>
              )}

              {profile.category === "ALS" && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-[#0f2942] flex items-center gap-2">
                      <span>ALS Instructor Activity Status:</span>
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                          profile.activityStatus === "ACTIVE"
                            ? "bg-emerald-100 text-emerald-900"
                            : "bg-amber-100 text-amber-950"
                        }`}
                      >
                        {profile.activityStatus === "ACTIVE" ? "ACTIVE" : "DORMANT"}
                      </span>
                    </div>
                    <p className="text-slate-600 mt-0.5">
                      {profile.activityStatusNote ||
                        "Pending Profile and Course Activity Verification"}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Tracked separately from ID allocation: dormant status never invalidates assigned Instructor IDs.
                    </p>
                  </div>
                  <div className="text-left sm:text-right shrink-0">
                    <div className="font-semibold text-slate-800">
                      Distinct ALS Courses: {profile.activityCoursesLast12Months} (12m) /{" "}
                      {profile.activityCoursesLast24Months} (24m)
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Active criterion: &ge;2 in 12m or &ge;3 in 24m
                    </div>
                  </div>
                </div>
              )}

              {profile.category === "BLS" && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-700">
                  <strong>Standalone BLS Instructor:</strong> ALS course activity criteria do not apply.
                </div>
              )}

              {(profile.reviewReason || profile.highlightedFields.length > 0) && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 space-y-1">
                  <div className="font-bold">Attention Required (Highlighted Below):</div>
                  {profile.reviewReason && <div>Registry Note: {profile.reviewReason}</div>}
                  <div>
                    Please confirm or complete highlighted fields:{" "}
                    <strong>{profile.highlightedFields.join(", ")}</strong>
                  </div>
                </div>
              )}

              {showLockedReq && (
                <form
                  onSubmit={handleSubmitLockedChange}
                  className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 space-y-3 text-xs"
                >
                  <div className="font-bold text-[#0f2942]">
                    Request Change to Locked Credential / Verified Email (Admin Reviewed)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      value={requestedId}
                      onChange={(e) => setRequestedId(e.target.value)}
                      placeholder="Requested ID correction (if any)"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2"
                    />
                    <input
                      type="number"
                      value={requestedYear}
                      onChange={(e) => setRequestedYear(e.target.value)}
                      placeholder="Requested year (YYYY)"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2"
                    />
                    <input
                      type="email"
                      value={requestedEmailChange}
                      onChange={(e) => setRequestedEmailChange(e.target.value)}
                      placeholder="New email (admin verified)"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2"
                    />
                  </div>
                  <textarea
                    required
                    rows={3}
                    value={lockedNote}
                    onChange={(e) => setLockedNote(e.target.value)}
                    placeholder="Provide clarification or supporting course/certificate details for administrative approval..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-[#0f2942] px-4 py-2 font-bold text-white cursor-pointer"
                  >
                    Submit Locked-Field Request
                  </button>
                </form>
              )}
            </section>

            {/* Editable Profile & Category-Specific Confirmation Form */}
            <form
              onSubmit={handleSubmitProfile}
              className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs space-y-5"
            >
              <h3 className="text-base font-bold text-[#0f2942] border-b border-slate-200 pb-2">
                Confirm / Correct Profile Details
              </h3>

              {submitErr && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900 font-semibold">
                  {submitErr}
                </div>
              )}
              {submitMsg && (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-950 font-semibold">
                  {submitMsg}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Full Name for Certificate
                  </label>
                  <input
                    value={certificateName}
                    onChange={(e) => setCertificateName(e.target.value)}
                    className={fieldCls("certificateName")}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Mobile Number
                  </label>
                  <input
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    className={fieldCls("mobile")}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Current Designation
                  </label>
                  <input
                    value={currentDesignation}
                    onChange={(e) => setCurrentDesignation(e.target.value)}
                    className={fieldCls("currentDesignation")}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Institution / Hospital
                  </label>
                  <input
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    className={fieldCls("institution")}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    District / City
                  </label>
                  <input
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className={fieldCls("district")}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    State / UT
                  </label>
                  <select
                    value={stateVal}
                    onChange={(e) => setStateVal(e.target.value)}
                    className={fieldCls("state")}
                  >
                    <option value="">Select State / UT</option>
                    {STATES_AND_ZONES.map((s) => (
                      <option key={s.name} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="profileDerivedZone"
                    className="block font-semibold text-slate-800 mb-1"
                  >
                    Zone (Auto-derived from State / UT)
                  </label>
                  <input
                    id="profileDerivedZone"
                    type="text"
                    readOnly
                    aria-readonly="true"
                    value={
                      STATES_AND_ZONES.find((s) => s.name === stateVal)?.zone ||
                      profile.derivedStateZone ||
                      profile.currentZone ||
                      ""
                    }
                    placeholder="Select State / UT first"
                    className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 cursor-not-allowed"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Read-only official IAP ALS–BLS zonal classification.
                  </p>
                </div>

                {/* BLS Specific Confirmation */}
                {profile.category === "BLS" && (
                  <div className="sm:col-span-2 rounded-xl border border-amber-200 bg-amber-50/50 p-4">
                    <label className="block font-bold text-[#0f2942] mb-1">
                      Standalone BLS Confirmation: Year of Attaining BLS Instructor Status
                    </label>
                    <input
                      type="number"
                      min={1980}
                      max={new Date().getFullYear()}
                      value={blsYear}
                      onChange={(e) => setBlsYear(e.target.value)}
                      placeholder="YYYY (e.g., 2023)"
                      className={fieldCls("blsQualificationYear")}
                    />
                  </div>
                )}

                {/* IM Specific Confirmation */}
                {profile.category === "IM" && (
                  <div className="sm:col-span-2 rounded-xl border border-sky-200 bg-sky-50/50 p-4 space-y-3">
                    <p className="text-xs font-bold text-[#0f2942]">
                      Instructor under Monitoring (IM) Confirmation
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          ALS Instructor Course Year
                        </label>
                        <input
                          type="number"
                          min={1980}
                          max={new Date().getFullYear()}
                          value={alsCourseYear}
                          onChange={(e) => setAlsCourseYear(e.target.value)}
                          placeholder="YYYY"
                          className={fieldCls("alsCourseYear")}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          ALS Instructor Course Date (Optional)
                        </label>
                        <input
                          type="date"
                          value={alsCourseDate}
                          onChange={(e) => setAlsCourseDate(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Monitoring Course / Stream Details
                      </label>
                      <input
                        value={monitoringDetails}
                        onChange={(e) => setMonitoringDetails(e.target.value)}
                        placeholder="Course venue, batch, or monitoring completion status"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-800 mb-1">
                    Supporting Clarification / Note (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={evidenceNote}
                    onChange={(e) => setEvidenceNote(e.target.value)}
                    placeholder="Add any helpful clarification for the registry administrator..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200">
                <p className="text-xs text-slate-500">
                  Submitted updates are reviewed by the IAP ALS–BLS Registry Administrator before credential finalization.
                </p>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#0f2942] hover:bg-teal-800 px-5 py-2.5 text-sm font-bold text-white cursor-pointer shrink-0"
                >
                  {submitting ? "Submitting..." : "Submit for Admin Review"}
                </button>
              </div>
            </form>

            {profile.eligibleForQualificationHistory && (
              <section
                id="als-qualification-history"
                className="rounded-2xl border border-teal-200 bg-white p-5 sm:p-6 shadow-2xs space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-teal-900 bg-teal-50 border border-teal-200 rounded px-2 py-0.5 mb-1">
                      Temporary ALS Instructor ID Pathway
                    </span>
                    <h3 className="text-base font-bold text-[#0f2942]">
                      ALS Instructor Qualification History
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Complete your qualification course and both monitoring courses below to obtain a unique temporary ALS Instructor ID (<span className="font-mono font-semibold">TMP-ALS-XXXXXX</span>) pending administrative verification. This section is separate from your preceding two-year ALS course activity log.
                    </p>
                  </div>
                  {profile.temporaryInstructorId && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs">
                      <div className="text-[10px] font-bold uppercase text-amber-900">
                        Temporary ID Assigned
                      </div>
                      <div className="font-mono text-sm font-black text-[#0f2942]">
                        {profile.temporaryInstructorId}
                      </div>
                      <div className="text-[10px] text-amber-900">
                        Pending administrative verification
                      </div>
                    </div>
                  )}
                </div>

                {qualErr && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900 font-semibold">
                    {qualErr}
                  </div>
                )}
                {qualMsg && (
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-950 font-semibold">
                    {qualMsg}
                  </div>
                )}

                <form
                  onSubmit={handleSubmitQualificationHistory}
                  className="space-y-4 text-xs"
                >
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                    <div className="font-bold text-[#0f2942]">
                      A. ALS Instructor Course
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Course date or year <span className="text-red-600">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={qualCourseADate}
                          onChange={(e) => setQualCourseADate(e.target.value)}
                          placeholder="YYYY-MM-DD or YYYY"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Course venue and city <span className="text-red-600">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={qualCourseAVenue}
                          onChange={(e) => setQualCourseAVenue(e.target.value)}
                          placeholder="Institution / City"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Name of Course Director <span className="text-red-600">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={qualCourseADirector}
                          onChange={(e) => setQualCourseADirector(e.target.value)}
                          placeholder="Dr. Full Name"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Course ID (Optional)
                        </label>
                        <input
                          type="text"
                          value={qualCourseAId}
                          onChange={(e) => setQualCourseAId(e.target.value)}
                          placeholder="If available"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                    <div className="font-bold text-[#0f2942]">
                      B. First Monitoring Course
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Course date or year <span className="text-red-600">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={qualCourseBDate}
                          onChange={(e) => setQualCourseBDate(e.target.value)}
                          placeholder="YYYY-MM-DD or YYYY"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Course venue and city <span className="text-red-600">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={qualCourseBVenue}
                          onChange={(e) => setQualCourseBVenue(e.target.value)}
                          placeholder="Institution / City"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Name of Course Director <span className="text-red-600">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={qualCourseBDirector}
                          onChange={(e) => setQualCourseBDirector(e.target.value)}
                          placeholder="Dr. Full Name"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Course ID (Optional)
                        </label>
                        <input
                          type="text"
                          value={qualCourseBId}
                          onChange={(e) => setQualCourseBId(e.target.value)}
                          placeholder="If available"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                    <div className="font-bold text-[#0f2942]">
                      C. Second Monitoring Course
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Course date or year <span className="text-red-600">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={qualCourseCDate}
                          onChange={(e) => setQualCourseCDate(e.target.value)}
                          placeholder="YYYY-MM-DD or YYYY"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Course venue and city <span className="text-red-600">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={qualCourseCVenue}
                          onChange={(e) => setQualCourseCVenue(e.target.value)}
                          placeholder="Institution / City"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Name of Course Director <span className="text-red-600">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={qualCourseCDirector}
                          onChange={(e) => setQualCourseCDirector(e.target.value)}
                          placeholder="Dr. Full Name"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Course ID (Optional)
                        </label>
                        <input
                          type="text"
                          value={qualCourseCId}
                          onChange={(e) => setQualCourseCId(e.target.value)}
                          placeholder="If available"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                        />
                      </div>
                    </div>
                  </div>

                  <div
                    data-testid="derived-als-qualification-year"
                    className="rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-bold text-[#0f2942] block">
                        Year of Qualification as a Full ALS Instructor (Derived Automatically)
                      </span>
                      <span className="text-slate-600">
                        Automatically derived from the year of your Second Monitoring Course.
                      </span>
                    </div>
                    <span className="font-mono text-sm font-black text-[#0f2942] bg-white border border-teal-200 rounded-lg px-3 py-1">
                      {derivedAlsQualYear ?? "Enter Second Monitoring Course Year (YYYY)"}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <button
                      type="submit"
                      disabled={qualBusy}
                      className="rounded-xl bg-[#0f2942] hover:bg-teal-800 px-5 py-2.5 text-xs sm:text-sm font-bold text-white cursor-pointer"
                    >
                      {qualBusy
                        ? "Saving Qualification History..."
                        : profile.temporaryInstructorId
                        ? "Update Qualification History"
                        : "Save History & Generate Temporary ALS ID"}
                    </button>

                    {(profile.temporaryInstructorId || profile.instructorId) &&
                      returnToNomination && (
                        <Link
                          href="/iap-als-bls/self-nomination?profileReturn=1"
                          onClick={() => {
                            try {
                              window.sessionStorage.removeItem(
                                "iap_profile_return_source"
                              );
                            } catch {
                              // ignore storage errors
                            }
                          }}
                          className="rounded-xl bg-teal-700 hover:bg-teal-800 px-5 py-2.5 text-xs sm:text-sm font-bold text-white"
                        >
                          Return to Self-Nomination Form with ID &rarr;
                        </Link>
                      )}
                  </div>
                </form>
              </section>
            )}

            {!profile.eligibleForQualificationHistory &&
              returnToNomination &&
              profile.instructorId &&
              profile.category === "ALS" && (
                <div className="rounded-2xl border border-teal-200 bg-teal-50 px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="text-teal-950">
                    <strong className="block text-sm">
                      Verified Permanent ALS Instructor ID Available:{" "}
                      <span className="font-mono">{profile.instructorId}</span>
                    </strong>
                    Return directly to the Self-Nomination Form to populate your verified ID.
                  </div>
                  <Link
                    href="/iap-als-bls/self-nomination?profileReturn=1"
                    onClick={() => {
                      try {
                        window.sessionStorage.removeItem("iap_profile_return_source");
                      } catch {
                        // ignore storage errors
                      }
                    }}
                    className="rounded-xl bg-teal-700 hover:bg-teal-800 px-4 py-2 text-xs font-bold text-white"
                  >
                    Return to Self-Nomination Form &rarr;
                  </Link>
                </div>
              )}

            {/* Repeatable ALS Course Participation Section (Preceding 2 Years) */}
            {profile.category === "ALS" && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
                <div>
                  <h3 className="text-base font-bold text-[#0f2942]">
                    ALS Courses Attended as Instructor (Preceding 2 Years)
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Add each distinct ALS provider course where you served as instructor in the preceding 24 months. Activity status is computed immediately from distinct submitted courses while administrative verification is retained per entry.
                  </p>
                </div>

                {courseErr && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900 font-semibold">
                    {courseErr}
                  </div>
                )}
                {courseMsg && (
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-950 font-semibold">
                    {courseMsg}
                  </div>
                )}

                <form
                  onSubmit={handleAddCourseLog}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs"
                >
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      Course Date <span className="text-red-600">*</span>
                    </label>
                    <input
                      type="date"
                      required
                      value={courseDate}
                      onChange={(e) => setCourseDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      Venue <span className="text-red-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={courseVenue}
                      onChange={(e) => setCourseVenue(e.target.value)}
                      placeholder="Hospital / City"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      Name of Course Director <span className="text-red-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={courseDirector}
                      onChange={(e) => setCourseDirector(e.target.value)}
                      placeholder="Dr. Full Name"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      Course ID (Optional)
                    </label>
                    <input
                      type="text"
                      value={courseIdOpt}
                      onChange={(e) => setCourseIdOpt(e.target.value)}
                      placeholder="If available"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
                    <button
                      type="submit"
                      disabled={courseBusy}
                      className="rounded-lg bg-teal-700 hover:bg-teal-800 px-4 py-2 font-bold text-white cursor-pointer"
                    >
                      {courseBusy ? "Saving..." : "+ Add Course Participation"}
                    </button>
                  </div>
                </form>

                {profile.courseLogs && profile.courseLogs.length > 0 ? (
                  <div className="space-y-2 text-xs">
                    {profile.courseLogs.map((cl) => (
                      <div
                        key={cl.id}
                        className="rounded-xl border border-slate-200 bg-white p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-bold text-[#0f2942]">
                            {cl.courseDate} &mdash; {cl.venue}
                          </div>
                          <div className="text-slate-600">
                            Course Director: {cl.courseDirectorName}
                            {cl.courseId ? ` • Course ID: ${cl.courseId}` : ""}
                          </div>
                          {cl.reviewNote && (
                            <div className="text-slate-500 mt-0.5">
                              Review Note: {cl.reviewNote}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-2 self-start sm:self-center">
                          <span
                            className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                              cl.verificationStatus === "VERIFIED"
                                ? "bg-emerald-100 text-emerald-900"
                                : cl.verificationStatus === "REJECTED"
                                ? "bg-rose-100 text-rose-900"
                                : "bg-amber-100 text-amber-900"
                            }`}
                          >
                            {cl.verificationStatus}
                          </span>
                          {cl.verificationStatus === "SUBMITTED" && (
                            <button
                              type="button"
                              disabled={courseBusy}
                              onClick={() => handleDeleteCourseLog(cl.id)}
                              className="text-[11px] font-semibold text-rose-700 hover:underline cursor-pointer"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    No ALS instructor courses recorded yet in the preceding 24 months.
                  </p>
                )}
              </section>
            )}

            {/* Submitted Requests History */}
            {profile.changeRequests.length > 0 && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Your Submitted Confirmation / Correction Requests
                </h3>
                <div className="space-y-2 text-xs">
                  {profile.changeRequests.map((req) => (
                    <div
                      key={req.id}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-bold text-[#0f2942]">{req.requestType}</span>
                        <span className="text-slate-500 ml-2">
                          {new Date(req.createdAt).toLocaleString()}
                        </span>
                        {req.adminNote && (
                          <div className="text-slate-700 mt-1">
                            Admin Note: {req.adminNote}
                          </div>
                        )}
                      </div>
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-bold self-start sm:self-center ${
                          req.status === "APPROVED"
                            ? "bg-emerald-100 text-emerald-900"
                            : req.status === "REJECTED"
                            ? "bg-rose-100 text-rose-900"
                            : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
