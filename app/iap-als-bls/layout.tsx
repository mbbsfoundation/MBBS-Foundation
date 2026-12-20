import type { Metadata } from "next";

export const metadata: Metadata = {
  title: {
    absolute: "Expression of Interest and Self-Nomination | IAP ALS–BLS Group",
  },
  description:
    "Official Expression of Interest and Self-Nomination portal for valid IAP ALS instructors applying to the Executive Board (2027–2028) and Scientific Board of the IAP ALS–BLS Group.",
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
      "IAP ALS–BLS Group self-nomination screening form for valid ALS instructors.",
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
      "IAP ALS–BLS Group self-nomination screening form for valid ALS instructors.",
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

export default function IapAlsBlsPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-white text-slate-900 font-sans selection:bg-teal-100 selection:text-slate-900">
      {children}
    </div>
  );
}

