/**
 * Server-side Nomination Portal Access & Operational Configuration
 *
 * Defaults strictly to CLOSED unless IAP_NOMINATIONS_OPEN === "true".
 * No application closing date is hardcoded at this stage.
 */
export function isNominationsPortalOpen(): boolean {
  return process.env.IAP_NOMINATIONS_OPEN === "true";
}

export function getActiveNominationCycle(): string {
  const configured = (process.env.IAP_NOMINATION_CYCLE || "").trim();
  return configured || "2027-2028";
}

export const NO_STORE_RESPONSE_HEADERS: Record<string, string> = {
  "Cache-Control": "private, no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

