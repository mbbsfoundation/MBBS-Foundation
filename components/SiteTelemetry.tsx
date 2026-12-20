"use client";

import { usePathname } from "next/navigation";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { isIsolatedIapNominationRoute } from "@/lib/iap-als-bls/routeIsolation";

export default function SiteTelemetry() {
  const pathname = usePathname();
  if (isIsolatedIapNominationRoute(pathname)) {
    return null;
  }

  return (
    <>
      <Analytics />
      <SpeedInsights sampleRate={0.25} />
    </>
  );
}

