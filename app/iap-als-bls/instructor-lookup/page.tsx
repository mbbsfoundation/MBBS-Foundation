import type { Metadata } from "next";
import GeneralInstructorLookupClient from "./GeneralInstructorLookupClient";

export const metadata: Metadata = {
  title: {
    absolute: "Instructor ID Lookup | IAP ALS–BLS Group",
  },
  description:
    "Look up finalized ALS Instructor, standalone BLS Instructor, and Instructor under Monitoring (IM) tracking IDs using your registered email address.",
  keywords: [],
  authors: [{ name: "IAP ALS–BLS Group" }],
  creator: "IAP ALS–BLS Group",
  publisher: "Indian Academy of Pediatrics — IAP ALS–BLS Group",
  alternates: {
    canonical: "https://mbbsfoundation.com/iap-als-bls/instructor-lookup",
  },
  openGraph: {
    title: "Instructor ID Lookup | IAP ALS–BLS Group",
    description:
      "Look up finalized ALS Instructor, standalone BLS Instructor, and IM tracking IDs.",
    url: "https://mbbsfoundation.com/iap-als-bls/instructor-lookup",
    siteName: "IAP ALS–BLS Group",
    locale: "en_IN",
    type: "website",
    images: [],
  },
  twitter: {
    card: "summary",
    title: "Instructor ID Lookup | IAP ALS–BLS Group",
    description:
      "Look up finalized ALS Instructor, standalone BLS Instructor, and IM tracking IDs.",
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

export default function GeneralInstructorLookupPageWrapper() {
  return <GeneralInstructorLookupClient />;
}

