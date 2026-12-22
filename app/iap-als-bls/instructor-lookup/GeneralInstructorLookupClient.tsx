"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";

export default function GeneralInstructorLookupPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notFoundMsg, setNotFoundMsg] = useState<string | null>(null);
  const [result, setResult] = useState<{
    instructorId: string;
    category: string;
    credentialTitle: string;
    qualificationYear: number | null;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim().toLowerCase();
    if (!cleaned || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned)) {
      setError("Please enter a valid registered email address.");
      setNotFoundMsg(null);
      setResult(null);
      return;
    }

    setLoading(true);
    setError(null);
    setNotFoundMsg(null);
    setResult(null);

    try {
      const res = await fetch("/api/iap-als-bls/general-instructor-lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleaned }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setError(data?.message || "Unable to complete instructor ID lookup.");
        return;
      }
      if (data.found && data.instructorId) {
        setResult({
          instructorId: data.instructorId,
          category: data.category,
          credentialTitle: data.credentialTitle || data.category,
          qualificationYear: data.qualificationYear ?? null,
        });
      } else {
        setNotFoundMsg(
          data.message ||
            "No finalized ALS, BLS, or IM Instructor ID was found for this email address."
        );
      }
    } catch {
      setError("Network error while looking up Instructor ID.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 py-5 flex items-center gap-4">
          <Image
            src="/IAP%20ALS%20BLS%20Logo.jpg"
            alt="Indian Academy of Pediatrics and IAP ALS–BLS Group Emblem"
            width={532}
            height={364}
            className="h-14 sm:h-16 w-auto object-contain shrink-0"
            priority
          />
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.15em] text-teal-800">
              Indian Academy of Pediatrics
            </p>
            <h1 className="text-lg sm:text-xl font-black text-[#0f2942]">
              IAP ALS–BLS Group — Instructor ID Lookup
            </h1>
            <p className="text-xs text-slate-600">
              Finalized ALS Instructor, Standalone BLS Instructor, and IM Tracking IDs
            </p>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-3xl px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-2xs space-y-5">
          <div className="space-y-1.5">
            <h2 className="text-base sm:text-lg font-bold text-[#0f2942]">
              Look up Your Finalized Instructor ID
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Enter your registered email address to retrieve your finalized ALS Instructor ID, standalone BLS Instructor ID, or Instructor under Monitoring (IM) tracking ID.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="generalLookupEmail"
                className="block text-sm font-semibold text-slate-800 mb-1.5"
              >
                Registered email address <span className="text-red-600">*</span>
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="generalLookupEmail"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-xl bg-[#0f2942] hover:bg-teal-800 disabled:bg-slate-400 px-5 py-2.5 text-sm font-bold text-white transition whitespace-nowrap cursor-pointer"
                >
                  {loading ? "Checking..." : "Find my ID"}
                </button>
              </div>
            </div>
          </form>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-red-900 font-medium">
              {error}
            </div>
          )}

          {notFoundMsg && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs sm:text-sm text-amber-950 leading-relaxed">
              {notFoundMsg}
            </div>
          )}

          {result && (
            <div className="rounded-xl border border-teal-300 bg-teal-50/40 p-5 space-y-2">
              <span className="inline-block rounded bg-teal-800 px-2.5 py-0.5 text-[11px] font-bold text-white uppercase">
                Finalized {result.category} Record
              </span>
              <p className="text-sm sm:text-base text-slate-900">
                <span className="font-semibold text-slate-600">
                  Credential ID:{" "}
                </span>
                <span className="font-mono font-black text-[#0f2942]">
                  {result.instructorId}
                </span>
              </p>
              <p className="text-xs sm:text-sm text-slate-700">
                <span className="font-semibold text-slate-600">
                  Credential Category:{" "}
                </span>
                {result.credentialTitle}
              </p>
              {result.qualificationYear !== null && (
                <p className="text-xs sm:text-sm text-slate-700">
                  <span className="font-semibold text-slate-600">
                    Qualification / Tracking Year:{" "}
                  </span>
                  {result.qualificationYear}
                </p>
              )}
            </div>
          )}

          <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
            <span>Need to update pending or missing registry details?</span>
            <div className="flex flex-wrap gap-3 font-bold text-[#0f2942]">
              <Link href="/iap-als-bls/instructor-profile" className="underline underline-offset-2">
                Confirm My Registry Profile &rarr;
              </Link>
              <Link href="/iap-als-bls/self-nomination" className="underline underline-offset-2">
                Executive / Scientific Nomination &rarr;
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
