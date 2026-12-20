"use client";

import { usePathname } from "next/navigation";
import { isIsolatedIapNominationRoute } from "@/lib/iap-als-bls/routeIsolation";

const SITE_STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": "https://mbbsfoundation.com/#website",
      url: "https://mbbsfoundation.com",
      name: "MBBS Foundation",
      description:
        "Comprehensive educational resource and medical guide for NEET UG qualified students, parents, and first-year MBBS students in India.",
      publisher: {
        "@type": "Organization",
        "@id": "https://mbbsfoundation.com/#organization",
        name: "Ayurvigyan Foundation",
        url: "https://mbbsfoundation.com",
        logo: "https://mbbsfoundation.com/favicon.png",
      },
      inLanguage: "en-IN",
    },
    {
      "@type": "Organization",
      "@id": "https://mbbsfoundation.com/#organization",
      name: "Ayurvigyan Foundation",
      url: "https://mbbsfoundation.com",
      logo: "https://mbbsfoundation.com/favicon.png",
      founder: {
        "@type": "Person",
        name: "Dr. Lokesh Tiwari",
        jobTitle: "Professor & Head of Pediatrics",
        url: "https://mbbsfoundation.com/about",
      },
      sameAs: [
        "https://www.facebook.com/share/g/1DF14f2Npr/",
        "https://notionpress.com/in/read/mbbs-foundation",
      ],
    },
    {
      "@type": "Book",
      "@id": "https://mbbsfoundation.com/#book",
      name: "MBBS Foundation: Your First Book of Medicine",
      author: {
        "@type": "Person",
        name: "Dr. Lokesh Tiwari",
      },
      isbn: "9798903921355",
      publisher: "Notion Press",
      inLanguage: "English",
      description:
        "A complete guide for first-year MBBS students covering the hidden curriculum, CPR, first aid, medical ethics (AETCOM), communication, and clinical transition.",
      url: "https://mbbsfoundation.com/book",
      image: "https://mbbsfoundation.com/book.png",
    },
  ],
};

export default function SiteStructuredData() {
  const pathname = usePathname();
  if (isIsolatedIapNominationRoute(pathname)) {
    return null;
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(SITE_STRUCTURED_DATA),
      }}
    />
  );
}

