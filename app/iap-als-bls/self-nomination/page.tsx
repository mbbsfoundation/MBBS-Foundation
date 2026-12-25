import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import SelfNominationForm from "./SelfNominationForm";
import { isNominationsPortalOpen } from "@/lib/iap-als-bls/portalConfig";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    absolute: "Expression of Interest and Self-Nomination | IAP ALS–BLS Group",
  },
  description:
    "The IAP ALS–BLS Group invites expressions of interest from valid ALS instructors for positions on the Executive Board (2027–2028) and Scientific Board.",
  keywords: [],
  authors: [{ name: "IAP ALS–BLS Group" }],
  creator: "IAP ALS–BLS Group",
  publisher: "Indian Academy of Pediatrics — IAP ALS–BLS Group",
  alternates: {
    canonical: "https://mbbsfoundation.com/iap-als-bls/self-nomination",
  },
  openGraph: {
    title: "Expression of Interest and Self-Nomination | IAP ALS–BLS Group",
    description:
      "Official Expression of Interest and Self-Nomination portal for valid IAP ALS instructors.",
    url: "https://mbbsfoundation.com/iap-als-bls/self-nomination",
    siteName: "IAP ALS–BLS Group",
    locale: "en_IN",
    type: "website",
    images: [],
  },
  twitter: {
    card: "summary",
    title: "Expression of Interest and Self-Nomination | IAP ALS–BLS Group",
    description:
      "Official Expression of Interest and Self-Nomination portal for valid IAP ALS instructors.",
    images: [],
  },
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
      "max-snippet": 0,
      "max-image-preview": "none",
      "max-video-preview": 0,
    },
  },
};

export default async function IapAlsBlsSelfNominationPage() {
  const portalOpen = await isNominationsPortalOpen();

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      {/* Institutional Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6">
            <div className="shrink-0">
              <Image
                src="/IAP%20ALS%20BLS%20Logo.jpg"
                alt="Indian Academy of Pediatrics and IAP ALS–BLS Group Emblem"
                width={532}
                height={364}
                className="h-16 sm:h-20 w-auto object-contain"
                priority
              />
            </div>
            <div className="space-y-1">
              <p className="text-xs sm:text-sm font-bold uppercase tracking-[0.16em] text-teal-800">
                Indian Academy of Pediatrics
              </p>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0f2942]">
                IAP ALS–BLS Group
              </h1>
              <p className="text-base sm:text-lg font-semibold text-slate-800">
                Expression of Interest and Self-Nomination
              </p>
              <p className="text-xs sm:text-sm font-medium text-slate-600">
                Executive Board and Scientific Board
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 bg-slate-50/40 py-7 sm:py-10">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 space-y-6 sm:space-y-8">
          {portalOpen ? (
            <>
              {/* Introductory Notice */}
              <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-7 shadow-2xs space-y-3">
                <div className="h-1 w-14 rounded-full bg-[#0f2942]" />
                <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                  The IAP ALS–BLS Group invites expressions of interest from valid ALS instructors who wish to contribute to the scientific development, governance and expansion of resuscitation education across India.
                </p>
                <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                  Eligible instructors may nominate themselves for positions on the Executive Board, the Scientific Board or both.
                </p>
              </section>

              {/* Public Nomination Form */}
              <SelfNominationForm portalOpen={portalOpen} />
            </>
          ) : (
            <section
              aria-label="Nomination Cycle Closed"
              data-testid="nomination-cycle-closed-banner"
              className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-10 shadow-sm space-y-6"
            >
              <div className="space-y-3">
                <div className="h-1 w-14 rounded-full bg-[#0f2942]" />
                <div className="space-y-1">
                  <p className="text-xs sm:text-sm font-bold uppercase tracking-[0.14em] text-teal-800">
                    IAP ALS–BLS Group
                  </p>
                  <p className="text-sm sm:text-base font-semibold text-slate-700">
                    Executive Board &amp; Scientific Board — 2027–2028
                  </p>
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0f2942] pt-1">
                  Nomination Cycle Closed
                </h2>
                <p className="text-sm sm:text-base text-slate-700 leading-relaxed max-w-2xl">
                  Thank you for your interest and participation. The self-nomination process for the current cycle has concluded.
                </p>
              </div>

              <hr className="border-slate-200" />

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <h3 className="text-lg sm:text-xl font-bold text-[#0f2942]">
                    Instructor Registry &amp; Credential Update
                  </h3>
                  <p className="text-sm sm:text-base text-slate-700 leading-relaxed max-w-2xl">
                    Instructors can continue to verify their credentials, update their training activities and confirm their instructor status.
                  </p>
                </div>

                <div>
                  <Link
                    href="/iap-als-bls/instructor-profile"
                    data-testid="closed-access-instructor-profile"
                    className="inline-flex items-center justify-center rounded-lg bg-[#0f2942] hover:bg-teal-800 px-6 py-3 text-sm sm:text-base font-bold text-white shadow-xs transition"
                  >
                    Access Instructor Profile
                  </Link>
                </div>
              </div>
            </section>
          )}
        </div>
      </main>

      {/* Minimal Institutional Footer (IAP ALS–BLS Group only) */}
      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-500">
          <p className="font-medium text-slate-700">
            IAP ALS–BLS Group &bull; Indian Academy of Pediatrics
          </p>
          <p>
            For official screening and governance consideration only.
          </p>
        </div>
      </footer>
    </div>
  );
}

