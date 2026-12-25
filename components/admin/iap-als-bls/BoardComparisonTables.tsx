"use client";

import React from "react";
import type {
  AdminApplicantDTO,
  AdminPositionCandidateRow,
} from "@/lib/iap-als-bls/nominationAdmin";
import {
  VerificationBadge,
  ReviewStatusBadge,
  EmailStatusBadge,
} from "./StatusBadges";

interface SortHeaderProps {
  label: string;
  field: string;
  currentSortBy: string;
  currentSortDir: "asc" | "desc";
  onSort: (field: string) => void;
}

function SortButton({
  label,
  field,
  currentSortBy,
  currentSortDir,
  onSort,
}: SortHeaderProps) {
  const active = currentSortBy === field;
  return (
    <button
      type="button"
      onClick={() => onSort(field)}
      className="inline-flex items-center gap-1 font-bold text-left hover:text-[#0f2942] cursor-pointer"
    >
      <span>{label}</span>
      <span className="text-[10px]">
        {active ? (currentSortDir === "asc" ? "▲" : "▼") : "⇅"}
      </span>
    </button>
  );
}

export function ExecutiveComparisonTable({
  rows,
  sortBy,
  sortDir,
  onSort,
  onSelectApplicant,
}: {
  rows: AdminPositionCandidateRow[];
  sortBy: string;
  sortDir: "asc" | "desc";
  onSort: (field: string) => void;
  onSelectApplicant: (nominationId: string) => void;
}) {
  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        No Executive Board nominations match the active filters.
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-x-auto">
      <table
        className="min-w-full text-left text-xs divide-y divide-slate-200"
        data-testid="executive-comparison-table"
      >
        <thead className="bg-slate-50 text-slate-600 uppercase tracking-wider text-[10px]">
          <tr>
            <th className="px-3 py-3">
              <SortButton
                label="Applicant"
                field="fullName"
                currentSortBy={sortBy}
                currentSortDir={sortDir}
                onSort={onSort}
              />
            </th>
            <th className="px-3 py-3">Position / 1st Pref</th>
            <th className="px-3 py-3">State &amp; Zone</th>
            <th className="px-3 py-3">Designation &amp; Institution</th>
            <th className="px-3 py-3">IAP No.</th>
            <th className="px-3 py-3">
              <SortButton
                label="ALS Yr"
                field="yearBecameAlsInstructor"
                currentSortBy={sortBy}
                currentSortDir={sortDir}
                onSort={onSort}
              />
            </th>
            <th className="px-3 py-3">
              <SortButton
                label="Active Yrs"
                field="yearsActiveAlsInstructor"
                currentSortBy={sortBy}
                currentSortDir={sortDir}
                onSort={onSort}
              />
            </th>
            <th className="px-3 py-3">Leadership &amp; Tenure</th>
            <th className="px-3 py-3">
              <SortButton
                label="ALS Instructor (Life/2yr)"
                field="alsInstructorCoursesLifetime"
                currentSortBy={sortBy}
                currentSortDir={sortDir}
                onSort={onSort}
              />
            </th>
            <th className="px-3 py-3">
              <SortButton
                label="ALS Director (Life/2yr)"
                field="alsDirectorCoursesLifetime"
                currentSortBy={sortBy}
                currentSortDir={sortDir}
                onSort={onSort}
              />
            </th>
            <th className="px-3 py-3">
              <SortButton
                label="ALS Coord. (Life/2yr)"
                field="alsCoordinatorCoursesLifetime"
                currentSortBy={sortBy}
                currentSortDir={sortDir}
                onSort={onSort}
              />
            </th>
            <th className="px-3 py-3">
              <SortButton
                label="CPR/BLS Provider (Life/2yr)"
                field="cprBlsProviderCoursesLifetime"
                currentSortBy={sortBy}
                currentSortDir={sortDir}
                onSort={onSort}
              />
            </th>
            <th className="px-3 py-3">
              <SortButton
                label="CPR/BLS Awareness (Life/2yr)"
                field="cprBlsMassAwarenessCoursesLifetime"
                currentSortBy={sortBy}
                currentSortDir={sortDir}
                onSort={onSort}
              />
            </th>
            <th className="px-3 py-3">Verification &amp; Review</th>
            <th className="px-3 py-3 text-right">Profile</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 text-slate-800">
          {rows.map((r) => {
            const cc = r.courseContribution;
            return (
              <tr key={r.rowId} className="hover:bg-slate-50/70 transition">
                <td className="px-3 py-3 font-semibold text-slate-900">
                  <div>{r.fullName}</div>
                  <div className="font-mono text-[10px] text-slate-500">
                    {r.referenceNumber}
                  </div>
                  {r.isTemporaryImPathway && (
                    <div className="mt-0.5 font-mono text-[10px] font-bold text-amber-900">
                      {r.temporaryImInstructorId || r.alsInstructorId}
                    </div>
                  )}
                </td>
                <td className="px-3 py-3">
                  <div className="font-semibold text-[#0f2942]">
                    {r.positionLabel}
                  </div>
                  {r.isFirstPreference && (
                    <span className="inline-block mt-0.5 rounded bg-blue-50 border border-blue-200 px-1.5 py-0.2 text-[10px] font-bold text-[#0f2942]">
                      1st Preference
                    </span>
                  )}
                </td>
                <td className="px-3 py-3">
                  <div className="font-medium">{r.stateOrUt}</div>
                  <div className="text-[11px] text-slate-500">{r.zone}</div>
                </td>
                <td className="px-3 py-3 max-w-[200px]">
                  <div className="font-medium">{r.currentDesignation}</div>
                  <div className="text-[11px] text-slate-500 line-clamp-2">
                    {r.institutionName}
                  </div>
                </td>
                <td className="px-3 py-3 font-mono">
                  {r.iapMembershipNumber || "—"}
                </td>
                <td className="px-3 py-3 tabular-nums">
                  {r.yearBecameAlsInstructor}
                </td>
                <td className="px-3 py-3 tabular-nums font-semibold">
                  {cc ? cc.yearsActiveAlsInstructor : "—"}
                </td>
                <td className="px-3 py-3 max-w-[180px] text-[11px] text-slate-600">
                  {r.leadershipSummary}
                </td>
                <td className="px-3 py-3 tabular-nums font-semibold">
                  {cc
                    ? `${cc.alsInstructorCoursesLifetime} / ${cc.alsInstructorCoursesLast2Years}`
                    : "—"}
                </td>
                <td className="px-3 py-3 tabular-nums font-semibold">
                  {cc
                    ? `${cc.alsDirectorCoursesLifetime} / ${cc.alsDirectorCoursesLast2Years}`
                    : "—"}
                </td>
                <td className="px-3 py-3 tabular-nums font-semibold">
                  {cc
                    ? `${cc.alsCoordinatorCoursesLifetime} / ${cc.alsCoordinatorCoursesLast2Years}`
                    : "—"}
                </td>
                <td className="px-3 py-3 tabular-nums font-semibold">
                  {cc &&
                  cc.cprBlsProviderCoursesLifetime !== null &&
                  cc.cprBlsProviderCoursesLast2Years !== null
                    ? `${cc.cprBlsProviderCoursesLifetime} / ${cc.cprBlsProviderCoursesLast2Years}`
                    : "—"}
                </td>
                <td className="px-3 py-3 tabular-nums font-semibold">
                  {cc &&
                  cc.cprBlsMassAwarenessCoursesLifetime !== null &&
                  cc.cprBlsMassAwarenessCoursesLast2Years !== null ? (
                    `${cc.cprBlsMassAwarenessCoursesLifetime} / ${cc.cprBlsMassAwarenessCoursesLast2Years}`
                  ) : cc && cc.cprBlsAwarenessProgrammesLast2Years !== null ? (
                    <span
                      className="text-[11px] font-medium text-slate-600"
                      title="Preserved legacy combined count"
                    >
                      Legacy (2yr): {cc.cprBlsAwarenessProgrammesLast2Years}
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-3 py-3 space-y-1">
                  <div>
                    <VerificationBadge
                      status={r.verificationStatus}
                      label={r.verificationStatusLabel}
                    />
                  </div>
                  <div>
                    <ReviewStatusBadge
                      status={r.reviewStatus}
                      label={r.reviewStatusLabel}
                    />
                  </div>
                </td>
                <td className="px-3 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => onSelectApplicant(r.nominationId)}
                    className="rounded-lg border border-slate-300 bg-white hover:bg-[#0f2942] text-slate-800 hover:text-white px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer whitespace-nowrap"
                  >
                    Open Profile
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function ScientificComparisonTable({
  rows,
  sortBy,
  sortDir,
  onSort,
  onSelectApplicant,
}: {
  rows: AdminPositionCandidateRow[];
  sortBy: string;
  sortDir: "asc" | "desc";
  onSort: (field: string) => void;
  onSelectApplicant: (nominationId: string) => void;
}) {
  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        No Scientific Board nominations match the active filters.
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-x-auto">
      <table
        className="min-w-full text-left text-xs divide-y divide-slate-200"
        data-testid="scientific-comparison-table"
      >
        <thead className="bg-slate-50 text-slate-600 uppercase tracking-wider text-[10px]">
          <tr>
            <th className="px-3 py-3">
              <SortButton
                label="Applicant"
                field="fullName"
                currentSortBy={sortBy}
                currentSortDir={sortDir}
                onSort={onSort}
              />
            </th>
            <th className="px-3 py-3">Position / 1st Pref</th>
            <th className="px-3 py-3">Designation &amp; Institution</th>
            <th className="px-3 py-3">State &amp; Zone</th>
            <th className="px-3 py-3">Leadership &amp; Tenure</th>
            <th className="px-3 py-3">
              <SortButton
                label="ALS Yr"
                field="yearBecameAlsInstructor"
                currentSortBy={sortBy}
                currentSortDir={sortDir}
                onSort={onSort}
              />
            </th>
            <th className="px-3 py-3">Nomination Pathway</th>
            <th className="px-3 py-3">Scientific Categories</th>
            <th className="px-3 py-3">Contribution Statement</th>
            <th className="px-3 py-3">Verification &amp; Review</th>
            <th className="px-3 py-3 text-right">Profile</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 text-slate-800">
          {rows.map((r) => (
            <tr key={r.rowId} className="hover:bg-slate-50/70 transition">
              <td className="px-3 py-3 font-semibold text-slate-900">
                <div>{r.fullName}</div>
                <div className="font-mono text-[10px] text-slate-500">
                  {r.referenceNumber}
                </div>
                {r.isTemporaryImPathway && (
                  <div className="mt-0.5 font-mono text-[10px] font-bold text-amber-900">
                    {r.temporaryImInstructorId || r.alsInstructorId}
                  </div>
                )}
              </td>
              <td className="px-3 py-3">
                <div className="font-semibold text-teal-900">
                  {r.positionLabel}
                </div>
                {r.isFirstPreference && (
                  <span className="inline-block mt-0.5 rounded bg-teal-50 border border-teal-200 px-1.5 py-0.2 text-[10px] font-bold text-teal-900">
                    1st Preference
                  </span>
                )}
              </td>
              <td className="px-3 py-3 max-w-[190px]">
                <div className="font-medium">{r.currentDesignation}</div>
                <div className="text-[11px] text-slate-500 line-clamp-2">
                  {r.institutionName}
                </div>
              </td>
              <td className="px-3 py-3">
                <div className="font-medium">{r.stateOrUt}</div>
                <div className="text-[11px] text-slate-500">{r.zone}</div>
              </td>
              <td className="px-3 py-3 max-w-[160px] text-[11px] text-slate-600">
                {r.leadershipSummary}
              </td>
              <td className="px-3 py-3 tabular-nums">
                {r.yearBecameAlsInstructor}
              </td>
              <td className="px-3 py-3 max-w-[180px] text-[11px]">
                {r.scientificPathwayLabel || "—"}
              </td>
              <td className="px-3 py-3 max-w-[200px]">
                <div className="flex flex-wrap gap-1">
                  {r.scientificContributionAreaLabels.map((lbl) => (
                    <span
                      key={lbl}
                      className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-700"
                    >
                      {lbl}
                    </span>
                  ))}
                </div>
              </td>
              <td className="px-3 py-3 max-w-[240px] text-[11px] text-slate-700">
                <p className="line-clamp-3">
                  {r.scientificContributionSummary || "—"}
                </p>
              </td>
              <td className="px-3 py-3 space-y-1">
                <div>
                  <VerificationBadge
                    status={r.verificationStatus}
                    label={r.verificationStatusLabel}
                  />
                </div>
                <div>
                  <ReviewStatusBadge
                    status={r.reviewStatus}
                    label={r.reviewStatusLabel}
                  />
                </div>
              </td>
              <td className="px-3 py-3 text-right">
                <button
                  type="button"
                  onClick={() => onSelectApplicant(r.nominationId)}
                  className="rounded-lg border border-slate-300 bg-white hover:bg-[#0f2942] text-slate-800 hover:text-white px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer whitespace-nowrap"
                >
                  Open Profile
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function UniqueApplicantsTable({
  applicants,
  onSelectApplicant,
}: {
  applicants: AdminApplicantDTO[];
  onSelectApplicant: (nominationId: string) => void;
}) {
  if (applicants.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        No unique applicants match the active filters.
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-x-auto">
      <table
        className="min-w-full text-left text-xs divide-y divide-slate-200"
        data-testid="unique-applicants-table"
      >
        <thead className="bg-slate-50 text-slate-600 uppercase tracking-wider text-[10px]">
          <tr>
            <th className="px-4 py-3">Applicant &amp; Reference</th>
            <th className="px-4 py-3">Location &amp; Institution</th>
            <th className="px-4 py-3">Boards &amp; Applied Positions</th>
            <th className="px-4 py-3">Credentials &amp; Email Status</th>
            <th className="px-4 py-3 text-right">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 text-slate-800">
          {applicants.map((app) => (
            <tr key={app.id} className="hover:bg-slate-50/70 transition">
              <td className="px-4 py-3">
                <div className="font-bold text-slate-900">{app.fullName}</div>
                <div className="font-mono text-[11px] text-slate-500">
                  {app.referenceNumber}
                </div>
                {app.isTemporaryImPathway && (
                  <div className="font-mono text-[11px] font-bold text-amber-900">
                    {app.temporaryImInstructorId || app.alsInstructorId}
                  </div>
                )}
                <div className="text-[11px] text-slate-500">
                  {app.email}
                </div>
              </td>
              <td className="px-4 py-3 max-w-[220px]">
                <div className="font-medium">
                  {app.stateOrUt} ({app.zone})
                </div>
                <div className="text-[11px] text-slate-500 line-clamp-2">
                  {app.currentDesignation}, {app.institutionName}
                </div>
              </td>
              <td className="px-4 py-3 space-y-1.5">
                {app.positionPreferences.map((pos) => (
                  <div
                    key={pos.id}
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    <span className="font-medium text-slate-900">
                      {pos.positionLabel}
                    </span>
                    {pos.isFirstPreference && (
                      <span className="text-[10px] font-bold text-[#0f2942] bg-blue-50 border border-blue-200 rounded px-1">
                        1st
                      </span>
                    )}
                    <ReviewStatusBadge
                      status={pos.reviewStatus}
                      label={pos.reviewStatusLabel}
                    />
                  </div>
                ))}
              </td>
              <td className="px-4 py-3 space-y-1.5">
                <div>
                  <VerificationBadge
                    status={app.verificationStatus}
                    label={app.verificationStatusLabel}
                  />
                </div>
                <div>
                  <EmailStatusBadge
                    status={app.acknowledgementEmailStatus}
                    label={app.acknowledgementEmailStatusLabel}
                  />
                </div>
              </td>
              <td className="px-4 py-3 text-right">
                <button
                  type="button"
                  onClick={() => onSelectApplicant(app.id)}
                  className="rounded-lg bg-[#0f2942] hover:bg-teal-800 text-white px-3 py-1.5 text-xs font-bold transition cursor-pointer"
                >
                  Open Profile
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

