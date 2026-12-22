/**
 * Exact route-segment isolation matcher for IAP ALS-BLS Group standalone portals.
 * Uses strict path-segment matching rather than broad prefix matching.
 */
const ISOLATED_IAP_SLUGS = new Set([
  "self-nomination",
  "instructor-lookup",
  "instructor-profile",
]);

export function isIsolatedIapNominationRoute(
  pathname: string | null | undefined
): boolean {
  if (!pathname) return false;
  const segments = pathname.split("/").filter(Boolean);
  return (
    segments.length === 2 &&
    segments[0] === "iap-als-bls" &&
    ISOLATED_IAP_SLUGS.has(segments[1])
  );
}

