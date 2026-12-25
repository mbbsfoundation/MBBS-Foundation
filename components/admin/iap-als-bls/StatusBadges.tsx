import React from "react";

export function VerificationBadge({
  status,
  label,
}: {
  status: string;
  label: string;
}) {
  let cls = "bg-slate-100 text-slate-700 border-slate-300";
  if (status === "VERIFIED_VALID") {
    cls = "bg-emerald-50 text-emerald-800 border-emerald-200";
  } else if (status === "IM_CREDENTIAL_VERIFICATION_PENDING") {
    cls = "bg-amber-100 text-amber-950 border-amber-300";
  } else if (status === "CLARIFICATION_REQUIRED" || status === "FLAGGED_FOR_CLARIFICATION") {
    cls = "bg-amber-50 text-amber-900 border-amber-200";
  } else if (status === "NOT_ELIGIBLE" || status === "NOT_VERIFIED") {
    cls = "bg-rose-50 text-rose-800 border-rose-200";
  }
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${cls}`}
    >
      {label}
    </span>
  );
}

export function ReviewStatusBadge({
  status,
  label,
}: {
  status: string;
  label: string;
}) {
  let cls = "bg-slate-100 text-slate-700 border-slate-300";
  if (status === "UNDER_REVIEW") {
    cls = "bg-sky-50 text-sky-900 border-sky-200";
  } else if (status === "SHORTLISTED") {
    cls = "bg-teal-50 text-teal-900 border-teal-300";
  } else if (status === "RECOMMENDED" || status === "SELECTED") {
    cls = "bg-emerald-50 text-emerald-900 border-emerald-300";
  } else if (status === "WAITLISTED") {
    cls = "bg-amber-50 text-amber-900 border-amber-200";
  } else if (status === "NOT_RECOMMENDED" || status === "NOT_SELECTED") {
    cls = "bg-rose-50 text-rose-800 border-rose-200";
  }
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${cls}`}
    >
      {label}
    </span>
  );
}

export function EmailStatusBadge({
  status,
  label,
}: {
  status: string;
  label: string;
}) {
  let cls = "bg-slate-100 text-slate-700 border-slate-300";
  if (status === "SENT") {
    cls = "bg-emerald-50 text-emerald-800 border-emerald-200";
  } else if (status === "FAILED") {
    cls = "bg-rose-50 text-rose-800 border-rose-200";
  } else if (status === "PENDING") {
    cls = "bg-amber-50 text-amber-900 border-amber-200";
  }
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${cls}`}
    >
      Email: {label}
    </span>
  );
}

