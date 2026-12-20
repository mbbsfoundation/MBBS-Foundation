/**
 * Exact route-segment isolation matcher for IAP ALS-BLS Group standalone portals.
 * Uses strict path-segment matching rather than broad prefix matching.
 */
export function isIsolatedIapNominationRoute(
  pathname: string | null | undefined
): boolean {
  if (!pathname) return false;
  const segments = pathname.split("/").filter(Boolean);
  return (
    segments.length === 2 &&
    segments[0] === "iap-als-bls" &&
    segments[1] === "self-nomination"
  );
}

