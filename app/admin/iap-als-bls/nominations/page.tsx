"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import AdminHeader from "@/components/admin/AdminHeader";
import {
  EXECUTIVE_BOARD_POSITIONS,
  SCIENTIFIC_BOARD_POSITIONS,
  LEADERSHIP_ROLE_OPTIONS,
  SCIENTIFIC_PATHWAY_OPTIONS,
  SCIENTIFIC_CONTRIBUTION_AREAS,
  INDIA_ZONES,
  INDIA_STATES_WITH_ZONES,
} from "@/lib/iap-als-bls/nominationConfig";
import type {
  NominationSummaryMetrics,
  PositionCountItem,
  GeoBreakdownItem,
  AdminApplicantDTO,
  AdminPositionCandidateRow,
} from "@/lib/iap-als-bls/nominationAdmin";
import {
  ExecutiveComparisonTable,
  ScientificComparisonTable,
  UniqueApplicantsTable,
} from "@/components/admin/iap-als-bls/BoardComparisonTables";
import NominationProfileModal from "@/components/admin/iap-als-bls/NominationProfileModal";

type ActiveTab = "executive" | "scientific" | "applicants";

export default function IapAlsBlsNominationsAdminPage() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [passwordInput, setPasswordInput] = useState<string>("");
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Dashboard data
  const [loading, setLoading] = useState<boolean>(false);
  const [summary, setSummary] = useState<NominationSummaryMetrics | null>(null);
  const [positionCounts, setPositionCounts] = useState<PositionCountItem[]>([]);
  const [zoneBreakdown, setZoneBreakdown] = useState<GeoBreakdownItem[]>([]);
  const [stateBreakdown, setStateBreakdown] = useState<GeoBreakdownItem[]>([]);
  const [applicants, setApplicants] = useState<AdminApplicantDTO[]>([]);
  const [totalApplicantsCount, setTotalApplicantsCount] = useState<number>(0);
  const [executiveCandidates, setExecutiveCandidates] = useState<
    AdminPositionCandidateRow[]
  >([]);
  const [totalExecutiveRows, setTotalExecutiveRows] = useState<number>(0);
  const [scientificCandidates, setScientificCandidates] = useState<
    AdminPositionCandidateRow[]
  >([]);
  const [totalScientificRows, setTotalScientificRows] = useState<number>(0);

  // Active tab & modal
  const [activeTab, setActiveTab] = useState<ActiveTab>("executive");
  const [selectedNominationId, setSelectedNominationId] = useState<string | null>(
    null
  );
  const [showGeoCoverage, setShowGeoCoverage] = useState<boolean>(false);

  // Filters, sorting, pagination
  const [search, setSearch] = useState<string>("");
  const [board, setBoard] = useState<string>("ALL");
  const [position, setPosition] = useState<string>("ALL");
  const [firstPreference, setFirstPreference] = useState<string>("ALL");
  const [zone, setZone] = useState<string>("ALL");
  const [stateOrUt, setStateOrUt] = useState<string>("ALL");
  const [leadershipRole, setLeadershipRole] = useState<string>("ALL");
  const [verificationStatus, setVerificationStatus] = useState<string>("ALL");
  const [reviewStatus, setReviewStatus] = useState<string>("ALL");
  const [scientificPathway, setScientificPathway] = useState<string>("ALL");
  const [scientificArea, setScientificArea] = useState<string>("ALL");
  const [emailStatus, setEmailStatus] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<string>("submittedAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);
  const [toggleBusy, setToggleBusy] = useState<boolean>(false);
  const [showCloseConfirm, setShowCloseConfirm] = useState<boolean>(false);
  const [toggleFeedback, setToggleFeedback] = useState<string | null>(null);
  const [toggleError, setToggleError] = useState<string | null>(null);

  useEffect(() => {
    async function checkAuth() {
      try {
        const res = await fetch("/api/cprsanjeevani/auth");
        const data = await res.json();
        setIsAuthenticated(Boolean(res.ok && data.authenticated));
      } catch {
        setIsAuthenticated(false);
      }
    }
    checkAuth();
  }, []);

  const buildFilterQueryString = useCallback(
    (includePaging = true) => {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (board !== "ALL") params.set("board", board);
      if (position !== "ALL") params.set("position", position);
      if (firstPreference !== "ALL")
        params.set("firstPreference", firstPreference);
      if (zone !== "ALL") params.set("zone", zone);
      if (stateOrUt !== "ALL") params.set("stateOrUt", stateOrUt);
      if (leadershipRole !== "ALL")
        params.set("leadershipRole", leadershipRole);
      if (verificationStatus !== "ALL")
        params.set("verificationStatus", verificationStatus);
      if (reviewStatus !== "ALL") params.set("reviewStatus", reviewStatus);
      if (scientificPathway !== "ALL")
        params.set("scientificPathway", scientificPathway);
      if (scientificArea !== "ALL")
        params.set("scientificArea", scientificArea);
      if (emailStatus !== "ALL") params.set("emailStatus", emailStatus);
      params.set("sortBy", sortBy);
      params.set("sortDir", sortDir);
      if (includePaging) {
        params.set("page", String(page));
        params.set("pageSize", String(pageSize));
      }
      return params.toString();
    },
    [
      search,
      board,
      position,
      firstPreference,
      zone,
      stateOrUt,
      leadershipRole,
      verificationStatus,
      reviewStatus,
      scientificPathway,
      scientificArea,
      emailStatus,
      sortBy,
      sortDir,
      page,
      pageSize,
    ]
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = buildFilterQueryString(true);
      const res = await fetch(`/api/admin/iap-als-bls/nominations?${qs}`);
      if (res.status === 401) {
        setIsAuthenticated(false);
        return;
      }
      const data = await res.json();
      if (data.success) {
        setSummary(data.summary);
        setPositionCounts(data.positionCounts || []);
        setZoneBreakdown(data.zoneBreakdown || []);
        setStateBreakdown(data.stateBreakdown || []);
        setApplicants(data.applicants || []);
        setTotalApplicantsCount(data.totalApplicantsCount || 0);
        setExecutiveCandidates(data.executiveCandidates || []);
        setTotalExecutiveRows(data.totalExecutiveRows || 0);
        setScientificCandidates(data.scientificCandidates || []);
        setTotalScientificRows(data.totalScientificRows || 0);
      }
    } catch (err) {
      console.error("Failed to fetch IAP nominations dashboard:", err);
    } finally {
      setLoading(false);
    }
  }, [buildFilterQueryString]);

  useEffect(() => {
    if (isAuthenticated) {
      loadData();
    }
  }, [isAuthenticated, loadData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordInput.trim()) return;
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/cprsanjeevani/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: passwordInput.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setIsAuthenticated(true);
        setPasswordInput("");
      } else {
        setAuthError(data.error || "Incorrect admin password. Access denied.");
      }
    } catch {
      setAuthError("Network error during authentication.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/cprsanjeevani/auth", { method: "DELETE" });
    setIsAuthenticated(false);
  };

  const applyPortalToggle = async (nextOpen: boolean) => {
    setToggleBusy(true);
    setToggleError(null);
    setToggleFeedback(null);
    try {
      const res = await fetch("/api/admin/iap-als-bls/nominations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acceptingNominations: nextOpen }),
      });
      const data = await res.json().catch(() => null);
      if (res.status === 401) {
        setIsAuthenticated(false);
        return;
      }
      if (!res.ok || !data?.success) {
        setToggleError(
          data?.error || "Unable to update Accepting Nominations status."
        );
        return;
      }
      setSummary((prev) =>
        prev ? { ...prev, portalOpen: Boolean(data.portalOpen) } : prev
      );
      setShowCloseConfirm(false);
      setToggleFeedback(
        data.portalOpen
          ? "Accepting Nominations is now ON — public form and homepage announcement are active."
          : "Accepting Nominations is now OFF — public form shows Nomination Cycle Closed and homepage switched to Instructor Profile banner."
      );
      await loadData();
    } catch {
      setToggleError("Network error while updating Accepting Nominations setting.");
    } finally {
      setToggleBusy(false);
    }
  };

  const handleToggleSwitchClick = () => {
    if (toggleBusy) return;
    setToggleError(null);
    setToggleFeedback(null);
    if (summary?.portalOpen) {
      setShowCloseConfirm(true);
    } else {
      void applyPortalToggle(true);
    }
  };

  const clearFilters = () => {
    setSearch("");
    setBoard("ALL");
    setPosition("ALL");
    setFirstPreference("ALL");
    setZone("ALL");
    setStateOrUt("ALL");
    setLeadershipRole("ALL");
    setVerificationStatus("ALL");
    setReviewStatus("ALL");
    setScientificPathway("ALL");
    setScientificArea("ALL");
    setEmailStatus("ALL");
    setSortBy("submittedAt");
    setSortDir("desc");
    setPage(1);
  };

  const handleSelectPositionCard = (item: PositionCountItem) => {
    setBoard(item.boardType);
    setPosition(item.positionCode);
    setPage(1);
    setActiveTab(
      item.boardType === "EXECUTIVE_BOARD" ? "executive" : "scientific"
    );
    if (item.isGeographicallyRestricted) {
      setShowGeoCoverage(true);
    }
  };

  const handleSort = (field: string) => {
    if (sortBy === field) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortDir("desc");
    }
    setPage(1);
  };

  const exportApplicantsUrl = useMemo(() => {
    const qs = buildFilterQueryString(false);
    return `/api/admin/iap-als-bls/nominations/export?type=applicants&${qs}`;
  }, [buildFilterQueryString]);

  const exportPositionsUrl = useMemo(() => {
    const qs = buildFilterQueryString(false);
    return `/api/admin/iap-als-bls/nominations/export?type=positions&${qs}`;
  }, [buildFilterQueryString]);

  const execPositionCards = positionCounts.filter(
    (p) => p.boardType === "EXECUTIVE_BOARD"
  );
  const sciPositionCards = positionCounts.filter(
    (p) => p.boardType === "SCIENTIFIC_BOARD"
  );

  const activeTotalForTab =
    activeTab === "executive"
      ? totalExecutiveRows
      : activeTab === "scientific"
      ? totalScientificRows
      : totalApplicantsCount;
  const totalPages = Math.max(1, Math.ceil(activeTotalForTab / pageSize));

  // Loading / Auth Gate
  if (isAuthenticated === null) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 text-slate-300 text-sm">
        Verifying Master Admin Authorization...
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 text-slate-100 font-sans">
        <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-2xl space-y-6">
          <div className="text-center space-y-1.5">
            <h1 className="text-xl font-black text-white">
              IAP ALS–BLS Nominations Console
            </h1>
            <p className="text-xs text-slate-400">
              Protected Administrative Access &bull; Authorized Personnel Only
            </p>
          </div>
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                Master Admin Password
              </label>
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Enter password..."
                className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white"
                autoFocus
              />
            </div>
            {authError && (
              <p className="rounded-lg border border-rose-800 bg-rose-950/60 px-3 py-2 text-xs text-rose-200">
                {authError}
              </p>
            )}
            <button
              type="submit"
              disabled={authLoading}
              className="w-full rounded-xl bg-sky-700 hover:bg-sky-600 px-4 py-3 text-sm font-bold text-white transition cursor-pointer"
            >
              {authLoading ? "Verifying..." : "Unlock Nominations Console"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      <div className="print:hidden">
        <AdminHeader currentSection="iap" onLogout={handleLogout} />
      </div>

      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 print:hidden">
        {/* Top Bar: Title, Cycle Status & CSV Exports */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-teal-800 bg-teal-50 border border-teal-200 rounded px-2 py-0.5">
                Cycle: {summary?.nominationCycle || "2027-2028"}
              </span>
              <span
                className={`text-[11px] font-bold uppercase tracking-wider rounded px-2 py-0.5 border ${
                  summary?.portalOpen
                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                    : "bg-amber-50 text-amber-900 border-amber-200"
                }`}
              >
                Public Submission: {summary?.portalOpen ? "Open" : "Closed"}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-[#0f2942] tracking-tight">
              IAP ALS–BLS Group Self-Nomination Console
            </h1>
            <p className="text-xs sm:text-sm text-slate-600">
              Verify instructor credentials, compare objective experience separately across Executive and Scientific Boards, and manage position-specific shortlisting.
            </p>
          </div>

          <div className="flex flex-col items-start lg:items-end gap-3 shrink-0">
            {/* Google Forms-style Accepting Nominations Toggle */}
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2">
              <div className="text-left">
                <span className="text-xs font-bold text-[#0f2942] block leading-tight">
                  Accepting Nominations
                </span>
                <span className="text-[11px] text-slate-500">
                  {summary?.portalOpen
                    ? "ON — Accepting public submissions"
                    : "OFF — Nomination Cycle Closed"}
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(summary?.portalOpen)}
                aria-label="Accepting Nominations"
                data-testid="accepting-nominations-toggle"
                disabled={toggleBusy || summary === null}
                onClick={handleToggleSwitchClick}
                className={`relative inline-flex h-7 w-13 shrink-0 items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#0f2942] focus:ring-offset-2 cursor-pointer disabled:opacity-50 ${
                  summary?.portalOpen ? "bg-teal-600" : "bg-slate-300"
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    summary?.portalOpen ? "translate-x-6" : "translate-x-0.5"
                  }`}
                />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href={exportApplicantsUrl}
                download
                data-testid="export-applicants-csv"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-800 transition"
              >
                <span>📥</span>
                <span>Export A: Applicant Master CSV</span>
              </a>
              <a
                href={exportPositionsUrl}
                download
                data-testid="export-positions-csv"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f2942] hover:bg-teal-800 px-3.5 py-2.5 text-xs font-bold text-white transition"
              >
                <span>📥</span>
                <span>Export B: Position-Wise CSV</span>
              </a>
            </div>
          </div>
        </div>

        {/* Confirmation Prompt Before Closing Nominations */}
        {showCloseConfirm && (
          <div
            role="alertdialog"
            aria-labelledby="close-nominations-confirm-title"
            data-testid="close-nominations-confirm"
            className="rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <h2
                id="close-nominations-confirm-title"
                className="text-sm font-black text-amber-950"
              >
                Close Public Self-Nominations Portal?
              </h2>
              <p className="text-xs sm:text-sm text-amber-900 leading-relaxed">
                Switching Accepting Nominations OFF will immediately replace the public form with the &ldquo;Nomination Cycle Closed&rdquo; notice, reject new form submissions (including tabs already opened), and switch the homepage banner to Instructor Registry &amp; Credential Update. You can reopen nominations anytime.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={toggleBusy}
                onClick={() => setShowCloseConfirm(false)}
                className="rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={toggleBusy}
                data-testid="confirm-close-nominations-btn"
                onClick={() => void applyPortalToggle(false)}
                className="rounded-xl bg-rose-700 hover:bg-rose-800 px-4 py-2 text-xs font-bold text-white transition cursor-pointer disabled:opacity-50"
              >
                {toggleBusy ? "Closing..." : "Confirm Close Nominations"}
              </button>
            </div>
          </div>
        )}

        {(toggleFeedback || toggleError) && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-semibold ${
              toggleError
                ? "border-rose-200 bg-rose-50 text-rose-900"
                : "border-teal-200 bg-teal-50 text-teal-900"
            }`}
          >
            {toggleError || toggleFeedback}
          </div>
        )}

        {/* 8 Summary Metric Cards */}
        <section
          aria-label="Dashboard Summary Metrics"
          className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3"
        >
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Unique Applicants
            </span>
            <span className="mt-1 text-xl font-black text-[#0f2942] block tabular-nums">
              {summary?.totalUniqueApplicants ?? "—"}
            </span>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Executive Board
            </span>
            <span className="mt-1 text-xl font-black text-slate-900 block tabular-nums">
              {summary?.executiveBoardApplicants ?? "—"}
            </span>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Scientific Board
            </span>
            <span className="mt-1 text-xl font-black text-teal-800 block tabular-nums">
              {summary?.scientificBoardApplicants ?? "—"}
            </span>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Both Boards
            </span>
            <span className="mt-1 text-xl font-black text-slate-900 block tabular-nums">
              {summary?.bothBoardsApplicants ?? "—"}
            </span>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Pending Verif.
            </span>
            <span className="mt-1 text-xl font-black text-amber-700 block tabular-nums">
              {summary?.pendingVerification ?? "—"}
            </span>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Verified Apps
            </span>
            <span className="mt-1 text-xl font-black text-emerald-700 block tabular-nums">
              {summary?.verifiedApplications ?? "—"}
            </span>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Shortlisted
            </span>
            <span className="mt-1 text-xl font-black text-teal-700 block tabular-nums">
              {summary?.shortlistedCandidates ?? "—"}
            </span>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Pos. Nominations
            </span>
            <span className="mt-1 text-xl font-black text-sky-900 block tabular-nums">
              {summary?.totalPositionNominations ?? "—"}
            </span>
          </div>
        </section>

        {/* Acknowledgement Email Status Strip */}
        {summary && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-bold text-slate-700">
                Acknowledgement Emails:
              </span>
              <span className="text-emerald-800 font-semibold">
                Sent: {summary.emailStats.sent}
              </span>
              <span className="text-amber-800 font-semibold">
                Pending: {summary.emailStats.pending}
              </span>
              <span className="text-rose-800 font-semibold">
                Failed: {summary.emailStats.failed}
              </span>
              <span className="text-slate-600 font-semibold">
                Disabled: {summary.emailStats.disabled}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowGeoCoverage((v) => !v)}
              className="font-bold text-[#0f2942] hover:text-teal-800 underline underline-offset-2 cursor-pointer"
            >
              {showGeoCoverage
                ? "Hide Zone & State Coverage"
                : "View Zone & State/UT Coverage (Including 0-Applicant Areas)"}
            </button>
          </div>
        )}

        {/* Position-Wise Two-Board Interactive Breakdown */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Executive Board Positions */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black uppercase tracking-wider text-[#0f2942]">
                Executive Board (2027–2028)
              </h2>
              <span className="text-[11px] text-slate-500">
                Excludes succession roles
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {execPositionCards.map((item) => {
                const isActive = position === item.positionCode;
                return (
                  <button
                    key={item.positionCode}
                    type="button"
                    onClick={() => handleSelectPositionCard(item)}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-left transition cursor-pointer ${
                      isActive
                        ? "border-[#0f2942] bg-slate-900 text-white"
                        : "border-slate-200 bg-slate-50/70 hover:bg-slate-100 text-slate-800"
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold leading-snug">
                        {item.positionLabel}
                      </div>
                      <div
                        className={`text-[10px] mt-0.5 ${
                          isActive ? "text-slate-300" : "text-slate-500"
                        }`}
                      >
                        1st Pref: {item.firstPreferenceCount} &bull; Shortlisted:{" "}
                        {item.shortlistedCount}
                      </div>
                    </div>
                    <span
                      className={`rounded-lg px-2 py-1 text-xs font-black tabular-nums ${
                        isActive
                          ? "bg-white/20 text-white"
                          : item.applicantCount === 0
                          ? "bg-slate-200/70 text-slate-500"
                          : "bg-white border border-slate-200 text-[#0f2942]"
                      }`}
                    >
                      {item.applicantCount}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scientific Board Positions */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black uppercase tracking-wider text-teal-900">
                Scientific Board (Continuing)
              </h2>
              <span className="text-[11px] text-slate-500">
                Click position to compare
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {sciPositionCards.map((item) => {
                const isActive = position === item.positionCode;
                return (
                  <button
                    key={item.positionCode}
                    type="button"
                    onClick={() => handleSelectPositionCard(item)}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-left transition cursor-pointer ${
                      isActive
                        ? "border-teal-800 bg-teal-900 text-white"
                        : "border-slate-200 bg-teal-50/30 hover:bg-teal-50 text-slate-800"
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold leading-snug">
                        {item.positionLabel}
                      </div>
                      <div
                        className={`text-[10px] mt-0.5 ${
                          isActive ? "text-teal-100" : "text-slate-500"
                        }`}
                      >
                        1st Pref: {item.firstPreferenceCount} &bull; Shortlisted:{" "}
                        {item.shortlistedCount}
                      </div>
                    </div>
                    <span
                      className={`rounded-lg px-2 py-1 text-xs font-black tabular-nums ${
                        isActive
                          ? "bg-white/20 text-white"
                          : item.applicantCount === 0
                          ? "bg-slate-200/70 text-slate-500"
                          : "bg-white border border-teal-200 text-teal-900"
                      }`}
                    >
                      {item.applicantCount}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Geographical Coverage Matrix (Shows 0-applicant Zones & States/UTs) */}
        {showGeoCoverage && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 shadow-2xs">
            <h2 className="text-sm font-bold text-[#0f2942]">
              Geographical Coverage (Zones &amp; States/UTs — Click to Filter)
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {zoneBreakdown.map((z) => (
                <button
                  key={z.name}
                  type="button"
                  onClick={() => {
                    setZone(z.name);
                    setStateOrUt("ALL");
                    setPage(1);
                  }}
                  className={`rounded-xl border p-3 text-left text-xs transition cursor-pointer ${
                    zone === z.name
                      ? "border-[#0f2942] bg-[#0f2942] text-white"
                      : "border-slate-200 bg-slate-50 hover:bg-slate-100"
                  }`}
                >
                  <div className="font-bold">{z.name}</div>
                  <div className="text-[11px] opacity-85 mt-0.5">
                    Applicants: {z.applicantCount} &bull; Zonal Coord:{" "}
                    {z.zonalOrStateCoordinatorCount}
                  </div>
                </button>
              ))}
            </div>

            <div className="max-h-48 overflow-y-auto grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-1.5 pt-2 border-t border-slate-100">
              {stateBreakdown.map((st) => (
                <button
                  key={st.name}
                  type="button"
                  onClick={() => {
                    setStateOrUt(st.name);
                    setZone("ALL");
                    setPage(1);
                  }}
                  className={`rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition cursor-pointer ${
                    stateOrUt === st.name
                      ? "border-teal-800 bg-teal-800 text-white font-bold"
                      : st.applicantCount === 0
                      ? "border-slate-200 bg-slate-50/50 text-slate-400 hover:text-slate-700"
                      : "border-slate-200 bg-white text-slate-800 font-semibold hover:bg-slate-50"
                  }`}
                >
                  <div className="truncate">{st.name}</div>
                  <div className="text-[10px] opacity-80">
                    All: {st.applicantCount} &bull; SC: {st.zonalOrStateCoordinatorCount}
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Search, Multi-Filter, Sorting & Clear Toolbar */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Search &amp; Multi-Criteria Screening Filters
            </h2>
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-bold text-rose-700 hover:text-rose-900 underline cursor-pointer"
            >
              Clear All Filters
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, reference no., email..."
              data-testid="filter-search"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />

            <select
              value={board}
              onChange={(e) => {
                setBoard(e.target.value);
                setPage(1);
              }}
              data-testid="filter-board"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="ALL">All Boards</option>
              <option value="EXECUTIVE_BOARD">Executive Board</option>
              <option value="SCIENTIFIC_BOARD">Scientific Board</option>
              <option value="BOTH">Both Boards</option>
            </select>

            <select
              value={position}
              onChange={(e) => {
                setPosition(e.target.value);
                setPage(1);
              }}
              data-testid="filter-position"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="ALL">All Positions</option>
              <optgroup label="Executive Board (2027–2028)">
                {EXECUTIVE_BOARD_POSITIONS.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Scientific Board">
                {SCIENTIFIC_BOARD_POSITIONS.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
            </select>

            <select
              value={firstPreference}
              onChange={(e) => {
                setFirstPreference(e.target.value);
                setPage(1);
              }}
              data-testid="filter-first-preference"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="ALL">Any Preference Rank</option>
              <option value="FIRST_PREF_ONLY">First-Preference Only</option>
              {EXECUTIVE_BOARD_POSITIONS.map((p) => (
                <option key={`fp-${p.code}`} value={p.code}>
                  1st Pref: {p.label}
                </option>
              ))}
              {SCIENTIFIC_BOARD_POSITIONS.map((p) => (
                <option key={`fp-${p.code}`} value={p.code}>
                  1st Pref: {p.label}
                </option>
              ))}
            </select>

            <select
              value={zone}
              onChange={(e) => {
                setZone(e.target.value);
                setPage(1);
              }}
              data-testid="filter-zone"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="ALL">All 5 Zones</option>
              {INDIA_ZONES.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>

            <select
              value={stateOrUt}
              onChange={(e) => {
                setStateOrUt(e.target.value);
                setPage(1);
              }}
              data-testid="filter-state"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="ALL">All States / UTs</option>
              {INDIA_STATES_WITH_ZONES.map((s) => (
                <option key={s.name} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>

            <select
              value={leadershipRole}
              onChange={(e) => {
                setLeadershipRole(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="ALL">All Leadership Histories</option>
              {LEADERSHIP_ROLE_OPTIONS.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.label}
                </option>
              ))}
            </select>

            <select
              value={verificationStatus}
              onChange={(e) => {
                setVerificationStatus(e.target.value);
                setPage(1);
              }}
              data-testid="filter-verification"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="ALL">All Verification Statuses</option>
              <option value="PENDING_VERIFICATION">Pending verification</option>
              <option value="IM_CREDENTIAL_VERIFICATION_PENDING">
                IM — Credential Verification Pending
              </option>
              <option value="VERIFIED_VALID">Verified</option>
              <option value="CLARIFICATION_REQUIRED">Clarification required</option>
              <option value="NOT_ELIGIBLE">Not eligible</option>
            </select>

            <select
              value={reviewStatus}
              onChange={(e) => {
                setReviewStatus(e.target.value);
                setPage(1);
              }}
              data-testid="filter-review"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="ALL">All Position Review Statuses</option>
              <option value="PENDING_REVIEW">Pending review</option>
              <option value="UNDER_REVIEW">Under review</option>
              <option value="SHORTLISTED">Shortlisted</option>
              <option value="RECOMMENDED">Recommended</option>
              <option value="WAITLISTED">Waitlisted</option>
              <option value="NOT_RECOMMENDED">Not recommended</option>
              <option value="WITHDRAWN">Withdrawn</option>
            </select>

            <select
              value={scientificPathway}
              onChange={(e) => {
                setScientificPathway(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="ALL">All Scientific Pathways</option>
              {SCIENTIFIC_PATHWAY_OPTIONS.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.label}
                </option>
              ))}
            </select>

            <select
              value={scientificArea}
              onChange={(e) => {
                setScientificArea(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="ALL">All Scientific Categories</option>
              {SCIENTIFIC_CONTRIBUTION_AREAS.map((a) => (
                <option key={a.code} value={a.code}>
                  {a.label}
                </option>
              ))}
            </select>

            <select
              value={emailStatus}
              onChange={(e) => {
                setEmailStatus(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="ALL">All Email Statuses</option>
              <option value="SENT">Email: Sent</option>
              <option value="PENDING">Email: Pending</option>
              <option value="FAILED">Email: Failed</option>
              <option value="DISABLED">Email: Disabled</option>
            </select>
          </div>
        </section>

        {/* View Mode Tabs & Sort Control */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab("executive");
                setPage(1);
              }}
              data-testid="tab-executive"
              className={`rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                activeTab === "executive"
                  ? "bg-[#0f2942] text-white shadow-xs"
                  : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
              }`}
            >
              Executive Board Comparison ({totalExecutiveRows})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("scientific");
                setPage(1);
              }}
              data-testid="tab-scientific"
              className={`rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                activeTab === "scientific"
                  ? "bg-teal-800 text-white shadow-xs"
                  : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
              }`}
            >
              Scientific Board Comparison ({totalScientificRows})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("applicants");
                setPage(1);
              }}
              data-testid="tab-applicants"
              className={`rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                activeTab === "applicants"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
              }`}
            >
              Unique Applicants Directory ({totalApplicantsCount})
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500 font-medium">Sort:</span>
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="submittedAt">Submission Date</option>
              <option value="fullName">Applicant Name</option>
              <option value="isFirstPreference">First Preference</option>
              <option value="yearBecameAlsInstructor">Year Became ALS Instructor</option>
              <option value="yearsActiveAlsInstructor">Years Active Instructor</option>
              <option value="alsInstructorCoursesLifetime">ALS Instructor Courses (Lifetime)</option>
              <option value="alsInstructorCoursesLast2Years">ALS Instructor Courses (2yr)</option>
              <option value="alsDirectorCoursesLifetime">ALS Director Courses (Lifetime)</option>
              <option value="alsCoordinatorCoursesLifetime">ALS Coordinator Courses (Lifetime)</option>
              <option value="cprBlsProviderCoursesLifetime">CPR/BLS Provider Courses (Lifetime)</option>
              <option value="cprBlsProviderCoursesLast2Years">CPR/BLS Provider Courses (2yr)</option>
              <option value="cprBlsMassAwarenessCoursesLifetime">CPR/BLS Mass Awareness (Lifetime)</option>
              <option value="cprBlsMassAwarenessCoursesLast2Years">CPR/BLS Mass Awareness (2yr)</option>
              <option value="cprBlsAwarenessProgrammesLast2Years">Legacy Combined CPR/BLS (2yr)</option>
            </select>
            <button
              type="button"
              onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold cursor-pointer"
            >
              {sortDir === "asc" ? "Asc ↑" : "Desc ↓"}
            </button>
          </div>
        </div>

        {/* Active Comparison / Directory Table */}
        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            Loading nomination records...
          </div>
        ) : activeTab === "executive" ? (
          <ExecutiveComparisonTable
            rows={executiveCandidates}
            sortBy={sortBy}
            sortDir={sortDir}
            onSort={handleSort}
            onSelectApplicant={(id) => setSelectedNominationId(id)}
          />
        ) : activeTab === "scientific" ? (
          <ScientificComparisonTable
            rows={scientificCandidates}
            sortBy={sortBy}
            sortDir={sortDir}
            onSort={handleSort}
            onSelectApplicant={(id) => setSelectedNominationId(id)}
          />
        ) : (
          <UniqueApplicantsTable
            applicants={applicants}
            onSelectApplicant={(id) => setSelectedNominationId(id)}
          />
        )}

        {/* Pagination */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
          <div>
            Showing page <strong>{page}</strong> of <strong>{totalPages}</strong>{" "}
            ({activeTotalForTab} matching record(s))
          </div>
          <div className="flex items-center gap-2">
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(parseInt(e.target.value, 10));
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
            >
              <option value={10}>10 / page</option>
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
            </select>
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-bold disabled:opacity-40 cursor-pointer"
            >
              &larr; Prev
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-bold disabled:opacity-40 cursor-pointer"
            >
              Next &rarr;
            </button>
          </div>
        </div>
      </main>

      {/* Detailed Applicant Dossier Modal */}
      {selectedNominationId && (
        <NominationProfileModal
          nominationId={selectedNominationId}
          onClose={() => setSelectedNominationId(null)}
          onDataUpdated={loadData}
        />
      )}
    </div>
  );
}

