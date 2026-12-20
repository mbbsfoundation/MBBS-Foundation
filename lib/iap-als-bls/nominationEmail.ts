import { Resend } from "resend";

/**
 * Dedicated Transactional Acknowledgement Email Helper for the
 * IAP ALS-BLS Group Self-Nomination Portal.
 *
 * Strictly decoupled from MBBS Foundation LMS verification/certificate email services.
 */

export const DEFAULT_NOMINATION_SENDER =
  "IAP ALS–BLS Group <nominations@mbbsfoundation.com>";

export const ACKNOWLEDGEMENT_EMAIL_SUBJECT =
  "Acknowledgement of Self-Nomination — IAP ALS–BLS Group";

export interface NominationAcknowledgementPayload {
  toEmail: string;
  applicantName: string;
  referenceNumber: string;
  boardsAppliedText: string;
  positionsAppliedText: string;
}

export interface NominationEmailDeliveryResult {
  success: boolean;
  provider: string;
  messageId?: string;
  errorCode?: string;
}

export interface NominationEmailProvider {
  readonly name: string;
  sendAcknowledgement(
    payload: NominationAcknowledgementPayload
  ): Promise<NominationEmailDeliveryResult>;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function renderAcknowledgementText(
  payload: NominationAcknowledgementPayload
): string {
  return `Dear ${payload.applicantName},

Thank you for submitting your Expression of Interest for the Executive Board and/or Scientific Board of the IAP ALS–BLS Group.

Your application has been successfully received.

Nomination reference: ${payload.referenceNumber}

Board(s) applied for: ${payload.boardsAppliedText}

Position(s) applied for: ${payload.positionsAppliedText}

Your application will be reviewed by the authorized selection committee. Submission of an Expression of Interest does not guarantee selection.

Warm regards,
IAP ALS–BLS Group`;
}

export function renderAcknowledgementHtml(
  payload: NominationAcknowledgementPayload
): string {
  const safeName = escapeHtml(payload.applicantName);
  const safeRef = escapeHtml(payload.referenceNumber);
  const safeBoards = escapeHtml(payload.boardsAppliedText);
  const safePositions = escapeHtml(payload.positionsAppliedText);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(ACKNOWLEDGEMENT_EMAIL_SUBJECT)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #f8fafc; padding: 32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width: 580px; background-color: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden;">
          <tr>
            <td style="background-color: #0f2942; padding: 24px 32px; text-align: left;">
              <p style="margin: 0; font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: #99f6e4; text-transform: uppercase;">
                Indian Academy of Pediatrics
              </p>
              <h1 style="margin: 6px 0 0 0; font-size: 19px; font-weight: 700; color: #ffffff;">
                IAP ALS–BLS Group
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding: 28px 32px; font-size: 15px; line-height: 1.65; color: #334155;">
              <p style="margin: 0 0 16px 0;">Dear ${safeName},</p>
              <p style="margin: 0 0 16px 0;">
                Thank you for submitting your Expression of Interest for the Executive Board and/or Scientific Board of the IAP ALS–BLS Group.
              </p>
              <p style="margin: 0 0 20px 0;">
                Your application has been successfully received.
              </p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 20px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px;">
                <tr>
                  <td style="padding: 16px 20px; font-size: 14px; line-height: 1.6; color: #0f172a;">
                    <p style="margin: 0 0 8px 0;"><strong>Nomination reference:</strong> ${safeRef}</p>
                    <p style="margin: 0 0 8px 0;"><strong>Board(s) applied for:</strong> ${safeBoards}</p>
                    <p style="margin: 0;"><strong>Position(s) applied for:</strong> ${safePositions}</p>
                  </td>
                </tr>
              </table>
              <p style="margin: 0 0 20px 0;">
                Your application will be reviewed by the authorized selection committee. Submission of an Expression of Interest does not guarantee selection.
              </p>
              <p style="margin: 0;">
                Warm regards,<br />
                <strong>IAP ALS–BLS Group</strong>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function normalizeIapSenderAddress(raw?: string): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";
  const lower = trimmed.toLowerCase();
  if (lower.includes("placeholder") || lower.includes("mbbs foundation")) {
    return "";
  }
  if (!trimmed.includes("@")) {
    return "";
  }
  if (/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(trimmed)) {
    return `IAP ALS–BLS Group <${trimmed}>`;
  }
  const match = trimmed.match(/^([^<>]+)<([^\s<>@]+@[^\s<>@]+\.[^\s<>@]+)>$/);
  if (!match) {
    return "";
  }
  const displayName = match[1].trim();
  if (!displayName || displayName.toLowerCase().includes("mbbs foundation")) {
    return "";
  }
  return `${displayName} <${match[2].trim()}>`;
}

export class ResendNominationEmailProvider implements NominationEmailProvider {
  readonly name = "resend";
  private resend: Resend | null = null;
  private fromEmail: string;

  constructor(options?: { apiKey?: string; fromEmail?: string }) {
    const apiKey = (options?.apiKey || process.env.RESEND_API_KEY || "").trim();
    this.fromEmail = normalizeIapSenderAddress(
      options?.fromEmail !== undefined
        ? options.fromEmail
        : process.env.IAP_ALS_BLS_FROM_EMAIL
    );

    if (apiKey && !apiKey.toLowerCase().includes("placeholder")) {
      this.resend = new Resend(apiKey);
    }
  }

  async sendAcknowledgement(
    payload: NominationAcknowledgementPayload
  ): Promise<NominationEmailDeliveryResult> {
    if (!this.resend) {
      return {
        success: false,
        provider: this.name,
        errorCode: "RESEND_API_KEY_UNCONFIGURED",
      };
    }

    if (!this.fromEmail) {
      return {
        success: false,
        provider: "unconfigured",
        errorCode: "IAP_ALS_BLS_FROM_EMAIL_UNCONFIGURED",
      };
    }

    try {
      const response = await this.resend.emails.send({
        from: this.fromEmail,
        to: [payload.toEmail],
        subject: ACKNOWLEDGEMENT_EMAIL_SUBJECT,
        html: renderAcknowledgementHtml(payload),
        text: renderAcknowledgementText(payload),
      });

      if (response.error) {
        return {
          success: false,
          provider: this.name,
          errorCode: `RESEND_API_ERROR:${response.error.name || "UNKNOWN"}`,
        };
      }

      return {
        success: true,
        provider: this.name,
        messageId: response.data?.id,
      };
    } catch {
      return {
        success: false,
        provider: this.name,
        errorCode: "RESEND_DISPATCH_EXCEPTION",
      };
    }
  }
}

export class MockNominationEmailProvider implements NominationEmailProvider {
  readonly name = "mock";
  private shouldFail: boolean;

  constructor(options?: { shouldFail?: boolean }) {
    this.shouldFail = Boolean(options?.shouldFail);
  }

  async sendAcknowledgement(
    payload: NominationAcknowledgementPayload
  ): Promise<NominationEmailDeliveryResult> {
    if (this.shouldFail) {
      return {
        success: false,
        provider: this.name,
        errorCode: "MOCK_EMAIL_DELIVERY_FAILURE",
      };
    }

    return {
      success: true,
      provider: this.name,
      messageId: `mock-${payload.referenceNumber}`,
    };
  }
}

export class UnconfiguredNominationEmailProvider
  implements NominationEmailProvider
{
  readonly name = "unconfigured";
  private errorCode: string;

  constructor(errorCode = "EMAIL_DISPATCH_DISABLED_OR_UNCONFIGURED") {
    this.errorCode = errorCode;
  }

  async sendAcknowledgement(): Promise<NominationEmailDeliveryResult> {
    return {
      success: false,
      provider: this.name,
      errorCode: this.errorCode,
    };
  }
}

let customEmailProvider: NominationEmailProvider | null = null;

export function registerNominationEmailProvider(
  provider: NominationEmailProvider
): void {
  customEmailProvider = provider;
}

export function clearRegisteredNominationEmailProvider(): void {
  customEmailProvider = null;
}

/**
 * Resolves the active acknowledgement email provider.
 * Safety gate: real Resend delivery only runs when IAP_ALLOW_REAL_NOMINATION_EMAIL === "true"
 * AND both RESEND_API_KEY and a valid IAP_ALS_BLS_FROM_EMAIL are configured.
 * Never falls back to MBBS Foundation LMS sender addresses.
 * During local testing (IAP_NOMINATION_EMAIL_MODE === "mock"), uses MockNominationEmailProvider.
 */
export function resolveNominationEmailProvider(): NominationEmailProvider {
  if (customEmailProvider) {
    return customEmailProvider;
  }

  const mode = (process.env.IAP_NOMINATION_EMAIL_MODE || "").trim().toLowerCase();
  if (mode === "mock") {
    return new MockNominationEmailProvider({ shouldFail: false });
  }
  if (mode === "mock_fail") {
    return new MockNominationEmailProvider({ shouldFail: true });
  }

  if (process.env.IAP_ALLOW_REAL_NOMINATION_EMAIL === "true") {
    const apiKey = (process.env.RESEND_API_KEY || "").trim();
    const fromEmail = normalizeIapSenderAddress(
      process.env.IAP_ALS_BLS_FROM_EMAIL
    );
    if (
      apiKey &&
      !apiKey.toLowerCase().includes("placeholder") &&
      fromEmail
    ) {
      return new ResendNominationEmailProvider({ apiKey, fromEmail });
    }
    return new UnconfiguredNominationEmailProvider(
      "IAP_ALS_BLS_EMAIL_CONFIG_INCOMPLETE"
    );
  }

  return new UnconfiguredNominationEmailProvider();
}

export async function sendNominationAcknowledgementEmail(
  payload: NominationAcknowledgementPayload
): Promise<NominationEmailDeliveryResult> {
  const provider = resolveNominationEmailProvider();
  try {
    return await provider.sendAcknowledgement(payload);
  } catch {
    return {
      success: false,
      provider: provider.name,
      errorCode: "UNKNOWN_EMAIL_ERROR",
    };
  }
}

