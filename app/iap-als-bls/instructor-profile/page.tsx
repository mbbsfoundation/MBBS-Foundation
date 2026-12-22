import type { Metadata } from "next";
import InstructorProfileClient from "./InstructorProfileClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    absolute: "Instructor Registry Confirmation | IAP ALS–BLS Group",
  },
  description:
    "Verify and confirm incomplete or pending registry details for the IAP ALS–BLS Group Instructor Registry.",
  keywords: [],
  authors: [{ name: "IAP ALS–BLS Group" }],
  creator: "IAP ALS–BLS Group",
  publisher: "Indian Academy of Pediatrics — IAP ALS–BLS Group",
  alternates: {
    canonical: "https://mbbsfoundation.com/iap-als-bls/instructor-profile",
  },
  openGraph: {
    title: "Instructor Registry Confirmation | IAP ALS–BLS Group",
    description:
      "Secure email-link profile confirmation portal for the IAP ALS–BLS Group Instructor Registry.",
    url: "https://mbbsfoundation.com/iap-als-bls/instructor-profile",
    siteName: "IAP ALS–BLS Group",
    locale: "en_IN",
    type: "website",
    images: [],
  },
  twitter: {
    card: "summary",
    title: "Instructor Registry Confirmation | IAP ALS–BLS Group",
    description:
      "Secure email-link profile confirmation portal for the IAP ALS–BLS Group Instructor Registry.",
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
    },
  },
};

export default function InstructorProfilePageWrapper() {
  return <InstructorProfileClient />;
}

