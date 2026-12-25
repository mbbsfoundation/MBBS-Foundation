import { prisma } from "../prisma";

/**
 * Server-side Nomination Portal Access & Operational Configuration
 *
 * Uses persistent PostgreSQL portal settings (`IAPAlsBlsPortalSettings`) so
 * authorized administrators can toggle "Accepting Nominations" ON/OFF instantly
 * without environment variable changes or redeployment.
 *
 * When no DB setting row exists yet, preserves the configured environment
 * status (`IAP_NOMINATIONS_OPEN === "true"`), defaulting to CLOSED otherwise.
 */
export const SELF_NOMINATION_PORTAL_KEY = "self_nomination_portal";

export async function isNominationsPortalOpen(): Promise<boolean> {
  try {
    const setting = await prisma.iAPAlsBlsPortalSettings.findUnique({
      where: { key: SELF_NOMINATION_PORTAL_KEY },
      select: { acceptingNominations: true },
    });
    if (setting) {
      return Boolean(setting.acceptingNominations);
    }
    return process.env.IAP_NOMINATIONS_OPEN === "true";
  } catch (err: unknown) {
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";
    if (code === "P2021") {
      // Fallback safely before the additive migration has run
      return process.env.IAP_NOMINATIONS_OPEN === "true";
    }
    console.error("Failed reading IAP portal setting:", err);
    return false;
  }
}

export async function setNominationsPortalOpen(
  acceptingNominations: boolean,
  updatedBy: string
) {
  return prisma.iAPAlsBlsPortalSettings.upsert({
    where: { key: SELF_NOMINATION_PORTAL_KEY },
    create: {
      key: SELF_NOMINATION_PORTAL_KEY,
      acceptingNominations,
      updatedBy,
    },
    update: {
      acceptingNominations,
      updatedBy,
    },
    select: {
      key: true,
      acceptingNominations: true,
      updatedBy: true,
      updatedAt: true,
    },
  });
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
