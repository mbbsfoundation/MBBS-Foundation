import "./globals.css";
import SiteHeader from "../components/SiteHeader";
import SiteFooter from "../components/SiteFooter";
import SiteTelemetry from "../components/SiteTelemetry";
import SiteStructuredData from "../components/SiteStructuredData";
import SecurityGuard from "../components/SecurityGuard";

export const metadata = {
  metadataBase: new URL("https://mbbsfoundation.com"),
  title: {
    default: "MBBS Foundation | First Year Guide for Medical Students",
    template: "%s | MBBS Foundation",
  },
  description:
    "Authoritative guide for NEET UG qualified students, parents, and first-year MBBS doctors in India. Master NEET counselling, medical college selection, admission documents, CPR training, medical ethics (AETCOM), and medical school transition.",
  keywords: [
    "MBBS Foundation",
    "Dr Lokesh Tiwari MBBS book",
    "NEET to MBBS 2026",
    "NEET UG counselling 2026",
    "MCC AIQ counselling choice filling",
    "How to choose medical college after NEET",
    "Medical college comparison tool",
    "MBBS first year guide India",
    "Books for first year MBBS students",
    "First day in medical college orientation",
    "Documents required for NEET admission",
    "Rural service bond in medical colleges",
    "Medical ethics AETCOM NMC curriculum",
    "CPR training India IAP CPR Sanjeevani",
    "First aid training for medical students",
    "Ayurvigyan Foundation",
  ],
  authors: [{ name: "Dr Lokesh Tiwari", url: "https://mbbsfoundation.com/about" }],
  creator: "Dr Lokesh Tiwari",
  publisher: "Ayurvigyan Foundation",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  alternates: {
    canonical: "https://mbbsfoundation.com",
  },
  openGraph: {
    title: "MBBS Foundation: Essential Guide for Medical Students",
    description:
      "A complete guide for MBBS students covering counselling, college selection, CPR, first aid, medical ethics, and medical school survival.",
    url: "https://mbbsfoundation.com",
    siteName: "MBBS Foundation",
    locale: "en_IN",
    type: "website",
    images: [
      {
        url: "https://mbbsfoundation.com/book.png",
        width: 886,
        height: 1256,
        alt: "MBBS Foundation: Your First Book of Medicine by Dr. Lokesh Tiwari",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "MBBS Foundation: First Year Guide for Medical Students",
    description:
      "A practical guide for first-year MBBS students covering counselling, college choices, CPR, first aid, ethics, and clinical learning.",
    images: ["https://mbbsfoundation.com/book.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <SiteStructuredData />
      </head>
      <body className="bg-white text-slate-900">
        <SecurityGuard />
        <SiteHeader />

        {children}
        <SiteTelemetry />
        <SiteFooter />
      </body>
    </html>
  );
}