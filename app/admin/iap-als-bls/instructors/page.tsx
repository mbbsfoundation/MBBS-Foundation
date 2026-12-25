"use client";

import React, { useCallback, useEffect, useState } from "react";
import AdminHeader from "@/components/admin/AdminHeader";
import {
  AddInstructorModal,
  FastTrackZoneModal,
  InstructorDetailModal,
  type AdminInstructorRow,
} from "@/components/admin/iap-als-bls/InstructorRegistryModals";

interface CategorySummaryItem {
  category: string;
  total: number;
  finalized: number;
  pending: number;
  withheld: number;
}

interface ZoneSummaryItem {
  zone: string;
  total: number;
  alsFinalized: number;
  blsFinalized: number;
  imFinalized: number;
  pendingOrWithheld: number;
}

interface RegistrySummary {
  totalRecords: number;
  finalizedLocked: number;
  pendingProposed: number;
  withheld: number;
  deferredIp: number;
  alsActive?: number;
  alsDormant?: number;
  nominationLookupEligible: number;
  generalLookupEligible: number;
  pendingChangeRequests: number;
  stateZoneMismatchCount?: number;
}

interface ChangeRequestItem {
  id: string;
  registryId: string;
  registryKey: string;
  submittedByEmail: string;
  requestType: string;
  proposedUpdates: Record<string, unknown>;
  evidenceNote: string | null;
  status: string;
  adminNote: string | null;
  createdAt: string;
  registry: {
    id: string;
    registryKey: string;
    instructorId: string | null;
    category: string;
    idStatus: string;
    idLocked: boolean;
    certificateName: string | null;
    formName: string | null;
    legacyName: string | null;
    state: string | null;
    currentZone: string | null;
    idYear: number | null;
  };
}

export default function IapInstructorRegistryAdminPage() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [passwordInput, setPasswordInput] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<RegistrySummary | null>(null);
  const [categorySummary, setCategorySummary] = useState<CategorySummaryItem[]>([]);
  const [zoneSummary, setZoneSummary] = useState<ZoneSummaryItem[]>([]);
  const [pendingBuckets, setPendingBuckets] = useState<Record<string, number>>({});
  const [records, setRecords] = useState<AdminInstructorRow[]>([]);
  const [totalFiltered, setTotalFiltered] = useState(0);

  // Filters & selection
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("ALL");
  const [zone, setZone] = useState("ALL");
  const [statusGroup, setStatusGroup] = useState("ALL");
  const [pendingReason, setPendingReason] = useState("ALL");
  const [activityStatus, setActivityStatus] = useState("ALL");
  const [page, setPage] = useState(1);
  const pageSize = 50;

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkFeedback, setBulkFeedback] = useState<string | null>(null);

  // Modals / Queues
  const [detailId, setDetailId] = useState<string | null>(null);
  const [showFastTrack, setShowFastTrack] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showRequestsDrawer, setShowRequestsDrawer] = useState(false);
  const [changeRequests, setChangeRequests] = useState<ChangeRequestItem[]>([]);

  useEffect(() => {
    fetch("/api/cprsanjeevani/auth")
      .then((r) => r.json())
      .then((d) => setIsAuthenticated(Boolean(d?.authenticated)))
      .catch(() => setIsAuthenticated(false));
  }, []);

  const loadRegistry = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (category !== "ALL") qs.set("category", category);
      if (zone !== "ALL") qs.set("zone", zone);
      if (statusGroup !== "ALL") qs.set("statusGroup", statusGroup);
      if (pendingReason !== "ALL") qs.set("pendingReason", pendingReason);
      if (activityStatus !== "ALL") qs.set("activityStatus", activityStatus);
      qs.set("page", String(page));
      qs.set("pageSize", String(pageSize));

      const res = await fetch(`/api/admin/iap-als-bls/instructors?${qs.toString()}`);
      if (res.status === 401) {
        setIsAuthenticated(false);
        return;
      }
      const d = await res.json();
      if (d.success) {
        setSummary(d.summary);
        setCategorySummary(d.categorySummary || []);
        setZoneSummary(d.zoneSummary || []);
        setPendingBuckets(d.pendingBucketCounts || {});
        setRecords(d.records || []);
        setTotalFiltered(d.totalFiltered || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [search, category, zone, statusGroup, pendingReason, activityStatus, page]);

  const loadRequests = useCallback(async () => {
    const res = await fetch("/api/admin/iap-als-bls/instructors/requests?status=ALL");
    const d = await res.json();
    if (d.success) {
      setChangeRequests(d.requests || []);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      loadRegistry();
      loadRequests();
    }
  }, [isAuthenticated, loadRegistry, loadRequests]);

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
      const d = await res.json();
      if (res.ok && d.success) {
        setIsAuthenticated(true);
        setPasswordInput("");
      } else {
        setAuthError(d.error || "Invalid admin password.");
      }
    } catch {
      setAuthError("Network error authenticating.");
    } finally {
      setAuthLoading(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSelectiveBulkApprove = async () => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    setBulkFeedback(null);
    try {
      const res = await fetch("/api/admin/iap-als-bls/instructors/bulk-approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "SELECTIVE_BULK_APPROVE",
          recordIds: selectedIds,
        }),
      });
      const d = await res.json();
      if (res.ok && d.success) {
        setBulkFeedback(
          `Bulk approval complete: ${d.finalizedExisting?.length || 0} finalized, ${
            d.allocatedNew?.length || 0
          } newly allocated, ${d.skipped?.length || 0} skipped.`
        );
        setSelectedIds([]);
        await loadRegistry();
      } else {
        setBulkFeedback(d.error || "Bulk approval failed.");
      }
    } finally {
      setBulkBusy(false);
    }
  };

  const handleReviewChangeRequest = async (
    reqItem: ChangeRequestItem,
    decision: "APPROVE" | "REJECT",
    finalizeIdToo = false
  ) => {
    const res = await fetch(
      `/api/admin/iap-als-bls/instructors/${reqItem.registryId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "REVIEW_CHANGE_REQUEST",
          requestId: reqItem.id,
          decision,
          confirmLockedAllocation: finalizeIdToo,
        }),
      }
    );
    if (res.ok) {
      await Promise.all([loadRequests(), loadRegistry()]);
    }
  };

  if (isAuthenticated === null) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center text-sm">
        Checking Master Admin authorization...
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-7 text-white space-y-4 shadow-2xl"
        >
          <div>
            <h1 className="text-xl font-black">IAP Instructor Registry Console</h1>
            <p className="text-xs text-slate-400 mt-1">
              Master Admin authentication required.
            </p>
          </div>
          {authError && (
            <div className="rounded-lg bg-rose-950 border border-rose-800 px-3 py-2 text-xs text-rose-200">
              {authError}
            </div>
          )}
          <input
            type="password"
            value={passwordInput}
            onChange={(e) => setPasswordInput(e.target.value)}
            placeholder="Master Admin Password"
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
          />
          <button
            type="submit"
            disabled={authLoading}
            className="w-full rounded-xl bg-sky-700 hover:bg-sky-600 py-2.5 text-sm font-bold text-white cursor-pointer"
          >
            {authLoading ? "Verifying..." : "Unlock Instructor Registry"}
          </button>
        </form>
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      <AdminHeader currentSection="iap" />

      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-7 space-y-6">
        {/* Title & Backup Actions */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <span className="inline-block rounded-md bg-sky-100 text-[#0f2942] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider">
              Canonical Registry &bull; National IAP ALS–BLS
            </span>
            <h1 className="mt-1.5 text-2xl font-black text-[#0f2942]">
              Instructor Registry &amp; ID Allocation Console
            </h1>
            <p className="text-xs sm:text-sm text-slate-600">
              Preserve locked IDs, review pending discrepancies, process fast-track state-to-zone approvals, and promote verified IM instructors.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFastTrack(true)}
              className="rounded-xl bg-teal-700 hover:bg-teal-800 px-3.5 py-2 text-xs font-bold text-white cursor-pointer shadow-xs"
            >
              ⚡ Fast-Track Zone ({pendingBuckets.zone_only || 0})
            </button>
            <button
              type="button"
              onClick={() => setShowRequestsDrawer((v) => !v)}
              className="rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 px-3.5 py-2 text-xs font-bold text-amber-950 cursor-pointer"
            >
              📝 Correction Queue ({summary?.pendingChangeRequests || 0})
            </button>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="rounded-xl bg-[#0f2942] hover:bg-slate-800 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
            >
              + Add Instructor
            </button>
            <a
              href="/api/admin/iap-als-bls/instructors/backup?format=xlsx"
              download
              className="rounded-xl border border-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3.5 py-2 text-xs font-bold text-emerald-900"
            >
              📥 Excel Backup (.xlsx)
            </a>
            <a
              href="/api/admin/iap-als-bls/instructors/backup?format=csv&type=master"
              download
              className="rounded-xl border border-slate-300 bg-white hover:bg-slate-100 px-3 py-2 text-xs font-bold text-slate-800"
            >
              CSV Master
            </a>
            <a
              href="/api/admin/iap-als-bls/instructors/backup?format=csv&type=audit"
              download
              className="rounded-xl border border-slate-300 bg-white hover:bg-slate-100 px-3 py-2 text-xs font-bold text-slate-800"
            >
              CSV Audit
            </a>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {[
            { label: "Total Records", val: summary?.totalRecords, color: "text-[#0f2942]" },
            { label: "Locked / Finalized", val: summary?.finalizedLocked, color: "text-emerald-700" },
            { label: "Pending Proposed", val: summary?.pendingProposed, color: "text-amber-700" },
            { label: "Withheld", val: summary?.withheld, color: "text-rose-700" },
            { label: "Deferred IP", val: summary?.deferredIp, color: "text-slate-600" },
            { label: "ALS Nom. Lookup", val: summary?.nominationLookupEligible, color: "text-teal-700" },
            { label: "Gen. ID Lookup", val: summary?.generalLookupEligible, color: "text-sky-800" },
          ].map((k) => (
            <div
              key={k.label}
              className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs"
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                {k.label}
              </span>
              <span className={`mt-1 text-xl font-black tabular-nums block ${k.color}`}>
                {k.val ?? "—"}
              </span>
            </div>
          ))}
          <button
            type="button"
            onClick={() => {
              setStatusGroup(
                statusGroup === "state_zone_mismatch" ? "ALL" : "state_zone_mismatch"
              );
              setPage(1);
            }}
            className={`rounded-xl border p-3.5 text-left shadow-2xs transition cursor-pointer ${
              statusGroup === "state_zone_mismatch"
                ? "border-amber-600 bg-amber-100"
                : (summary?.stateZoneMismatchCount ?? 0) > 0
                ? "border-amber-300 bg-amber-50/80 hover:bg-amber-100/70"
                : "border-slate-200 bg-white hover:bg-slate-50"
            }`}
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-900 block">
              State–Zone Mismatch
            </span>
            <span className="mt-1 text-xl font-black tabular-nums block text-amber-800">
              {summary?.stateZoneMismatchCount ?? "—"}
            </span>
          </button>
        </section>

        {/* Category-Wise & Zone-Wise Breakdown */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <h2 className="text-xs font-black uppercase tracking-wider text-[#0f2942] mb-3">
              Category-Wise Breakdown
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              {categorySummary.map((c) => (
                <button
                  key={c.category}
                  type="button"
                  onClick={() => {
                    setCategory(category === c.category ? "ALL" : c.category);
                    setPage(1);
                  }}
                  className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                    category === c.category
                      ? "border-[#0f2942] bg-slate-900 text-white"
                      : "border-slate-200 bg-slate-50 hover:bg-slate-100"
                  }`}
                >
                  <div className="font-black text-sm">{c.category}</div>
                  <div className="mt-1 opacity-90">Total: {c.total}</div>
                  <div className="text-[11px] opacity-75">
                    Locked: {c.finalized} &bull; Pending: {c.pending}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <h2 className="text-xs font-black uppercase tracking-wider text-[#0f2942] mb-3">
              Zone-Wise Distribution
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
              {zoneSummary.map((z) => (
                <button
                  key={z.zone}
                  type="button"
                  onClick={() => {
                    setZone(zone === z.zone ? "ALL" : z.zone);
                    setPage(1);
                  }}
                  className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                    zone === z.zone
                      ? "border-[#0f2942] bg-slate-900 text-white"
                      : "border-slate-200 bg-slate-50 hover:bg-slate-100"
                  }`}
                >
                  <div className="font-black">{z.zone}</div>
                  <div className="mt-0.5 text-[11px] opacity-90">Total: {z.total}</div>
                  <div className="text-[10px] opacity-75">
                    ALS {z.alsFinalized} / IM {z.imFinalized}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Correction Requests Review Drawer */}
        {showRequestsDrawer && (
          <section className="rounded-2xl border border-amber-300 bg-amber-50/40 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-[#0f2942]">
                Instructor-Submitted Confirmations &amp; Correction Requests
              </h2>
              <button
                type="button"
                onClick={() => setShowRequestsDrawer(false)}
                className="text-xs font-bold text-slate-600 cursor-pointer"
              >
                Hide
              </button>
            </div>
            {changeRequests.length === 0 ? (
              <p className="text-xs text-slate-600">No correction requests submitted yet.</p>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto">
                {changeRequests.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-[#0f2942]">
                          {req.registryKey}
                        </span>
                        <span className="font-bold">
                          {req.registry.certificateName || req.registry.formName || req.submittedByEmail}
                        </span>
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold">
                          {req.requestType}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold ${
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
                      <pre className="text-[11px] bg-slate-50 rounded p-2 overflow-x-auto text-slate-700">
                        {JSON.stringify(req.proposedUpdates)}
                      </pre>
                      {req.evidenceNote && (
                        <p className="text-slate-600">Note: {req.evidenceNote}</p>
                      )}
                    </div>
                    {req.status === "PENDING_REVIEW" && (
                      <div className="flex flex-wrap gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleReviewChangeRequest(req, "APPROVE", false)}
                          className="rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                        >
                          Approve Updates
                        </button>
                        {!req.registry.idLocked && req.registry.category !== "IP" && (
                          <button
                            type="button"
                            onClick={() => handleReviewChangeRequest(req, "APPROVE", true)}
                            className="rounded-lg bg-teal-700 hover:bg-teal-800 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                          >
                            Approve &amp; Finalize ID
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleReviewChangeRequest(req, "REJECT", false)}
                          className="rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 text-xs font-bold text-rose-900 cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Filter Bar */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, ID, email, mobile..."
              className="rounded-xl border border-slate-300 px-3 py-2"
            />
            <select
              value={statusGroup}
              onChange={(e) => {
                setStatusGroup(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
            >
              <option value="ALL">All Statuses</option>
              <option value="finalized">Finalized / Locked IDs</option>
              <option value="pending">Pending Verification / Allocation</option>
              <option value="withheld">Withheld</option>
              <option value="deferred">Deferred (IP Tracking)</option>
              <option value="state_zone_mismatch">
                State–Zone Mismatches ({summary?.stateZoneMismatchCount ?? 0})
              </option>
            </select>
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
            >
              <option value="ALL">All Categories</option>
              <option value="ALS">ALS</option>
              <option value="BLS">BLS</option>
              <option value="IM">IM</option>
              <option value="IP">IP</option>
              <option value="Instructor">Instructor (Unresolved)</option>
            </select>
            <select
              value={activityStatus}
              onChange={(e) => {
                setActivityStatus(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
            >
              <option value="ALL">All Activity ({summary?.alsActive ?? 0} Active / {summary?.alsDormant ?? 0} Dormant)</option>
              <option value="ACTIVE">ALS Active ({summary?.alsActive ?? 0})</option>
              <option value="DORMANT">ALS Dormant ({summary?.alsDormant ?? 0})</option>
            </select>
            <select
              value={zone}
              onChange={(e) => {
                setZone(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
            >
              <option value="ALL">All Zones</option>
              <option value="North">North</option>
              <option value="Central">Central</option>
              <option value="South">South</option>
              <option value="East">East</option>
              <option value="West">West</option>
            </select>
            <select
              value={pendingReason}
              onChange={(e) => {
                setPendingReason(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
            >
              <option value="ALL">All Pending Issue Categories</option>
              <option value="zone_only">Fast-Track: Zone Only ({pendingBuckets.zone_only || 0})</option>
              <option value="zone">Zone Confirmation ({pendingBuckets.zone || 0})</option>
              <option value="state">State / Location ({pendingBuckets.state || 0})</option>
              <option value="year">Qualification Year ({pendingBuckets.year || 0})</option>
              <option value="category">Category / Progression ({pendingBuckets.category || 0})</option>
              <option value="duplicate">Possible Duplicate ({pendingBuckets.duplicate || 0})</option>
              <option value="monitoring">Monitoring / Tracking ({pendingBuckets.monitoring || 0})</option>
              <option value="profile">Profile / Name Missing ({pendingBuckets.profile || 0})</option>
            </select>
          </div>

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-300 bg-teal-50 px-4 py-2.5 text-xs">
              <span className="font-bold text-teal-950">
                {selectedIds.length} unlocked record(s) selected for bulk approval
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-slate-600 font-semibold cursor-pointer"
                >
                  Clear Selection
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={handleSelectiveBulkApprove}
                  className="rounded-lg bg-teal-700 hover:bg-teal-800 px-3.5 py-1.5 font-bold text-white cursor-pointer"
                >
                  {bulkBusy ? "Approving..." : `Approve & Finalize Selected (${selectedIds.length})`}
                </button>
              </div>
            </div>
          )}

          {bulkFeedback && (
            <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-semibold text-sky-950">
              {bulkFeedback}
            </div>
          )}
        </section>

        {/* Records Table */}
        <section className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
          {loading ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Loading canonical instructor registry...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-3 w-10">Sel</th>
                    <th className="px-3 py-3">Name &amp; Key</th>
                    <th className="px-3 py-3">ID &amp; Lock</th>
                    <th className="px-3 py-3">Category &amp; Status</th>
                    <th className="px-3 py-3">State &amp; Zone</th>
                    <th className="px-3 py-3">Year</th>
                    <th className="px-3 py-3">Contact</th>
                    <th className="px-3 py-3">Review / Notes</th>
                    <th className="px-3 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {records.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5">
                        {!r.idLocked && r.category !== "IP" && (
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(r.id)}
                            onChange={() => toggleSelect(r.id)}
                          />
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-bold text-slate-900">{r.displayName}</div>
                        <div className="font-mono text-[10px] text-slate-500">
                          {r.registryKey}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-mono font-bold text-[#0f2942]">
                          {r.instructorId || "—"}
                        </div>
                        {!r.instructorId && r.temporaryInstructorId && (
                          <div className="font-mono text-[10px] font-semibold text-amber-800">
                            {r.temporaryInstructorId}
                          </div>
                        )}
                        <span
                          className={`inline-block rounded px-1.5 py-0.2 text-[10px] font-bold ${
                            r.idLocked
                              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                              : "bg-amber-50 text-amber-800 border border-amber-200"
                          }`}
                        >
                          {r.idLocked ? "Locked" : "Pending"}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-bold">{r.category}</div>
                        <div className="text-[11px] text-slate-600">{r.idStatus}</div>
                        {r.category === "ALS" && r.activityStatus && (
                          <span
                            className={`mt-0.5 inline-block rounded px-1.5 py-0.2 text-[10px] font-bold ${
                              r.activityStatus === "ACTIVE"
                                ? "bg-emerald-100 text-emerald-900"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {r.activityStatus} ({r.activityCoursesLast12Months ?? 0}/{r.activityCoursesLast24Months ?? 0})
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div>{r.state || "—"}</div>
                        <div className="text-[11px] text-slate-500">
                          {r.idZone || r.currentZone || "—"}
                          {r.stateZoneAudit?.hasMismatch ? (
                            <div
                              title={r.stateZoneAudit.summaryText}
                              className="mt-0.5 inline-block rounded bg-amber-100 border border-amber-300 px-1.5 py-0.5 text-[10px] font-bold text-amber-950"
                            >
                              &Delta; Mismatch &rarr; {r.stateZoneAudit.expectedZone || "Invalid State"}
                            </div>
                          ) : (
                            r.derivedStateZone &&
                            r.currentZone &&
                            r.derivedStateZone !== r.currentZone && (
                              <span className="text-amber-700 font-semibold">
                                {" "}
                                (&rarr; {r.derivedStateZone})
                              </span>
                            )
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 tabular-nums font-semibold">
                        {r.idYear ?? "—"}
                      </td>
                      <td className="px-3 py-2.5 max-w-[190px] truncate">
                        <div>{r.email || "—"}</div>
                        <div className="text-[11px] text-slate-500">{r.mobile || "—"}</div>
                      </td>
                      <td className="px-3 py-2.5 max-w-[240px] text-[11px] text-slate-600">
                        {r.reviewReason || (r.idLocked ? "Finalized" : "—")}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setDetailId(r.id)}
                          className="rounded-lg border border-slate-300 bg-white hover:bg-[#0f2942] hover:text-white px-2.5 py-1 text-[11px] font-bold cursor-pointer transition"
                        >
                          Inspect / Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
            <span>
              Showing {records.length} of {totalFiltered} matching records
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded border border-slate-300 px-2.5 py-1 disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <span>
                Page {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded border border-slate-300 px-2.5 py-1 disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        </section>
      </main>

      {detailId && (
        <InstructorDetailModal
          recordId={detailId}
          onClose={() => setDetailId(null)}
          onChanged={loadRegistry}
        />
      )}
      {showFastTrack && (
        <FastTrackZoneModal
          onClose={() => setShowFastTrack(false)}
          onApproved={loadRegistry}
        />
      )}
      {showAddModal && (
        <AddInstructorModal
          onClose={() => setShowAddModal(false)}
          onCreated={loadRegistry}
        />
      )}
    </div>
  );
}

