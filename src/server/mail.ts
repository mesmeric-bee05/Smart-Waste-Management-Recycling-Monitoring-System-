import nodemailer, { type Transporter } from "nodemailer";

export type InvitationEmail = {
  to: string;
  fullName: string;
  role: string;
  organizationName: string;
  inviterName: string;
  acceptUrl: string;
  expiresAt: Date;
};

export type DeliveryResult = { sent: true } | { sent: false; reason: string };

let transporter: Transporter | null = null;
let transporterKey = "";

function smtpHost() {
  return process.env.SMTP_HOST?.trim() ?? "";
}
function smtpPort() {
  const port = Number(process.env.SMTP_PORT?.trim());
  return Number.isInteger(port) && port > 0 && port < 65536 ? port : 587;
}
function fromAddress() {
  return process.env.MAIL_FROM?.trim() ?? "";
}

function brevoKey() {
  return process.env.BREVO_API_KEY?.trim() ?? "";
}

/** Splits `WasteOps <ops@example.com>` into the two parts an email API wants. */
function senderIdentity() {
  const raw = fromAddress();
  const match = raw.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  if (!match) return { name: "WasteOps", email: raw };
  const [, name = "", email = ""] = match;
  return { name: name.replace(/^"|"$/g, "") || "WasteOps", email: email.trim() };
}

/**
 * Which channel an invitation would actually use. The interface reports this
 * instead of a bare "configured" flag so it never promises an email when only
 * SMTP is set up, which a free Render instance cannot reach.
 */
export type MailTransport = "brevo" | "smtp" | "none";

export function mailTransport(): MailTransport {
  // An HTTPS email API works on hosts that block outbound SMTP (Render blocks
  // ports 25, 465 and 587 on free instances), so prefer it when a key is set.
  if (!fromAddress()) return "none";
  if (brevoKey()) return "brevo";
  // A username without a password cannot authenticate, so treat that half-filled
  // configuration as "not configured" and fall back to the copyable link instead
  // of attempting (and failing) a delivery on every invitation.
  const hasCredentials = Boolean(process.env.SMTP_USER?.trim()) === Boolean(process.env.SMTP_PASSWORD);
  return smtpHost() && hasCredentials ? "smtp" : "none";
}

/** True when the deployment has enough configuration to attempt delivery. */
export function isMailConfigured() {
  return mailTransport() !== "none";
}

type BrevoSender = { name: string; email: string };

let senderCache: { at: number; sender: BrevoSender | null } = { at: 0, sender: null };
const SENDER_CACHE_MS = 10 * 60_000;

/** Event names Brevo writes when it failed to hand a message to a recipient. */
const FAILED_EVENTS = ["error", "blocked", "hard_bounce", "invalid", "spam", "invalid_email"];

/**
 * Brevo only delivers from a sender address that is verified on the account.
 * It still answers a bad sender with a queued message and fails later, so the
 * app checks the account first and falls back to a verified address instead of
 * reporting a delivery that never happens.
 */
type SenderChoice = { sender: BrevoSender | null; lookupError: string | null };

async function brevoSender(): Promise<SenderChoice> {
  const configured = senderIdentity();
  if (senderCache.sender && Date.now() - senderCache.at < SENDER_CACHE_MS)
    return { sender: senderCache.sender, lookupError: null };
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch("https://api.brevo.com/v3/senders", {
        headers: { "api-key": brevoKey(), accept: "application/json" },
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        console.warn(`[mail] Brevo sender lookup failed with HTTP ${response.status}.`);
        return { sender: configured, lookupError: `HTTP ${response.status}` };
      }
      const body = (await response.json()) as {
        senders?: Array<{ name?: string; email?: string; active?: boolean }>;
      };
      const active = (body.senders ?? []).filter((item) => item.active !== false && item.email);
      const wanted = configured.email.toLowerCase();
      const match = active.find((item) => item.email!.toLowerCase() === wanted);
      if (!active.length) {
        senderCache = { at: Date.now(), sender: null };
        return { sender: null, lookupError: null };
      }
      const chosen = match ?? active[0]!;
      if (!match)
        console.warn(
          `[mail] MAIL_FROM ${configured.email} is not a verified Brevo sender; sending from ${chosen.email} instead. Verify the address under Senders in Brevo to change this.`,
        );
      const sender: BrevoSender = {
        name: match ? configured.name : (chosen.name?.trim() ?? "") || configured.name,
        email: chosen.email!.trim(),
      };
      senderCache = { at: Date.now(), sender };
      return { sender, lookupError: null };
    } catch (error) {
      const detail = error instanceof Error ? error.message : "unknown error";
      console.warn(`[mail] Brevo sender lookup failed: ${detail}`);
      if (attempt === 1) return { sender: configured, lookupError: detail };
    }
  }
  return { sender: configured, lookupError: "lookup failed" };
}

/** Posts one message to Brevo's HTTPS API; port 443 is never blocked. */
async function sendViaBrevo(input: {
  sender: BrevoSender;
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<string | null> {
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": brevoKey(),
      "content-type": "application/json",
      accept: "application/json",
    },
    body: JSON.stringify({
      sender: input.sender,
      to: [{ email: input.to }],
      subject: input.subject,
      textContent: input.text,
      htmlContent: input.html,
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Brevo responded ${response.status}: ${detail.slice(0, 240)}`);
  }
  const body = (await response.json().catch(() => null)) as { messageId?: string } | null;
  return typeof body?.messageId === "string" ? body.messageId : null;
}

/**
 * Asks Brevo what happened to a message it accepted. A 2xx answer only means
 * the message was queued, so a blocked message would otherwise be reported as
 * sent. Returns null when the outcome is still unknown.
 */
async function brevoDeliveryStatus(to: string, messageId: string | null): Promise<string | null> {
  const query = new URLSearchParams({ email: to, limit: "1" });
  if (messageId) query.set("messageId", messageId);
  try {
    const response = await fetch(`https://api.brevo.com/v3/smtp/emails?${query.toString()}`, {
      headers: { "api-key": brevoKey(), accept: "application/json" },
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as {
      transactionalEmails?: Array<{ uuid?: string }>;
    };
    const uuid = body.transactionalEmails?.[0]?.uuid;
    if (!uuid) return null;
    const detail = await fetch(`https://api.brevo.com/v3/smtp/emails/${uuid}`, {
      headers: { "api-key": brevoKey(), accept: "application/json" },
      signal: AbortSignal.timeout(8_000),
    });
    if (!detail.ok) return null;
    const events = (await detail.json()) as { events?: Array<{ name?: string }> };
    const names = (events.events ?? []).map((event) => (event.name ?? "").toLowerCase());
    if (names.some((name) => FAILED_EVENTS.includes(name))) return "error";
    if (names.includes("delivered")) return "delivered";
    return names.includes("request") || names.includes("sent") || names.includes("queued") ? "sent" : null;
  } catch {
    return null;
  }
}

/**
 * Turns a transport failure into something the administrator can act on. It
 * never contains credentials or the invitation token.
 */
function describeDeliveryFailure(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  const code = (error as { code?: string } | null)?.code ?? "";
  const responseCode = (error as { responseCode?: number } | null)?.responseCode;
  if (/Brevo responded 40[13]/.test(message))
    return "The invitation email could not be sent: Brevo rejected the API key. Set BREVO_API_KEY in Render to a current key.";
  if (/Brevo responded 400/.test(message))
    return "The invitation email could not be sent: Brevo rejected the sender. Add and verify the MAIL_FROM address under Senders in Brevo.";
  if (
    ["ETIMEDOUT", "ESOCKET", "ECONNECTION", "ECONNREFUSED", "ENOTFOUND"].includes(code) ||
    /timeout|ECONN|ETIMEDOUT|ENOTFOUND/i.test(message)
  )
    return "The invitation email could not be sent: this server cannot reach an SMTP port (Render blocks 25, 465 and 587 on free instances). Add BREVO_API_KEY, or move the service to a paid instance.";
  if (responseCode === 535 || /535|invalid login|username and password not accepted/i.test(message))
    return "The invitation email could not be sent: the mail server rejected the sign-in. SMTP_USER must be the full Gmail address and SMTP_PASSWORD a 16-character Google app password.";
  if (responseCode === 550 || responseCode === 553)
    return "The invitation email could not be sent: the provider rejected the sender address. MAIL_FROM must be verified with the provider.";
  if (/Brevo responded \d{3}/.test(message))
    return `The invitation email could not be sent: ${message.slice(0, 300)}. Check the sender under Senders in Brevo.`;
  return "The invitation email could not be sent (the mail server rejected it).";
}

function getTransporter(): Transporter {
  const user = process.env.SMTP_USER?.trim() ?? "";
  const password = process.env.SMTP_PASSWORD ?? "";
  const key = [smtpHost(), smtpPort(), user, Boolean(password)].join("|");
  if (transporter && transporterKey === key) return transporter;
  transporter = nodemailer.createTransport({
    host: smtpHost(),
    port: smtpPort(),
    secure: process.env.SMTP_SECURE === "true" || smtpPort() === 465,
    auth: user ? { user, pass: password } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  transporterKey = key;
  return transporter;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatExpiry(expiresAt: Date) {
  return `${expiresAt.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

/**
 * Sends an invitation email. Delivery problems never abort the invitation: the
 * caller still receives the single-use link and can hand it over directly.
 */
export async function sendInvitationEmail(input: InvitationEmail): Promise<DeliveryResult> {
  if (!isMailConfigured())
    return { sent: false, reason: "Email delivery is not configured on this deployment." };

  const role = input.role.toLowerCase();
  const expiry = formatExpiry(input.expiresAt);
  const subject = `${input.inviterName} invited you to ${input.organizationName}`;
  const text = [
    `Hello ${input.fullName},`,
    "",
    `${input.inviterName} invited you to join ${input.organizationName} as ${role}.`,
    "",
    "Set your password using this single-use link:",
    input.acceptUrl,
    "",
    `The link expires ${expiry} and can only be used once.`,
    "If you were not expecting this invitation you can ignore this message.",
  ].join("\n");
  const html = `<div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;line-height:1.55;color:#16211c">
  <p>Hello ${escapeHtml(input.fullName)},</p>
  <p><strong>${escapeHtml(input.inviterName)}</strong> invited you to join <strong>${escapeHtml(
    input.organizationName,
  )}</strong> as ${escapeHtml(role)}.</p>
  <p><a href="${escapeHtml(
    input.acceptUrl,
  )}" style="display:inline-block;padding:11px 18px;border-radius:8px;background:#146b3a;color:#ffffff;text-decoration:none;font-weight:600">Set your password</a></p>
  <p style="font-size:13px;color:#4a5b52">Or paste this link into your browser:<br /><span style="word-break:break-all">${escapeHtml(
    input.acceptUrl,
  )}</span></p>
  <p style="font-size:13px;color:#4a5b52">The link expires ${escapeHtml(expiry)} and can only be used once. If you were not expecting this invitation you can ignore this message.</p>
</div>`;

  try {
    if (brevoKey()) {
      const { sender, lookupError } = await brevoSender();
      if (!sender)
        return {
          sent: false,
          reason:
            "The invitation email could not be sent: the Brevo account has no verified sender. Add and verify an address under Senders in Brevo, then set MAIL_FROM to it.",
        };
      if (lookupError)
        console.warn(
          `[mail] Continuing with MAIL_FROM ${sender.email} after a ${lookupError} sender lookup.`,
        );
      const messageId = await sendViaBrevo({
        sender,
        to: input.to,
        subject,
        text,
        html,
      });
      // Brevo queues a message before it knows the outcome, so ask for the
      // result instead of promising an email that may be blocked.
      if (messageId) {
        await new Promise((resolve) => setTimeout(resolve, 1_500));
        const status = await brevoDeliveryStatus(input.to, messageId);
        if (status === "error")
          return {
            sent: false,
            reason: `The invitation email was not delivered: Brevo reports an error for this message (it was sent from ${sender.email}). Check Senders and Transactional → Email logs in Brevo.`,
          };
      }
    } else {
      await getTransporter().sendMail({
        from: fromAddress(),
        to: input.to,
        subject,
        text,
        html,
      });
    }
    return { sent: true };
  } catch (error) {
    // Log the failure without the credentials or the invitation token.
    const detail = error instanceof Error ? error.message : "unknown mail error";
    console.error(`[mail] invitation delivery failed for ${input.to}: ${detail}`);
    return { sent: false, reason: describeDeliveryFailure(error) };
  }
}
