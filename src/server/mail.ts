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

/** True when the deployment has enough SMTP configuration to attempt delivery. */
export function isMailConfigured() {
  // A username without a password cannot authenticate, so treat that half-filled
  // configuration as "not configured" and fall back to the copyable link instead
  // of attempting (and failing) a delivery on every invitation.
  const hasCredentials = Boolean(process.env.SMTP_USER?.trim()) === Boolean(process.env.SMTP_PASSWORD);
  return Boolean(smtpHost() && fromAddress() && hasCredentials);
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
  const subject = `${input.inviterName} invited you to ${input.organizationName} on WasteOps`;
  const text = [
    `Hello ${input.fullName},`,
    "",
    `${input.inviterName} invited you to join ${input.organizationName} on WasteOps as ${role}.`,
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
  )}</strong> on WasteOps as ${escapeHtml(role)}.</p>
  <p><a href="${escapeHtml(
    input.acceptUrl,
  )}" style="display:inline-block;padding:11px 18px;border-radius:8px;background:#146b3a;color:#ffffff;text-decoration:none;font-weight:600">Set your password</a></p>
  <p style="font-size:13px;color:#4a5b52">Or paste this link into your browser:<br /><span style="word-break:break-all">${escapeHtml(
    input.acceptUrl,
  )}</span></p>
  <p style="font-size:13px;color:#4a5b52">The link expires ${escapeHtml(expiry)} and can only be used once. If you were not expecting this invitation you can ignore this message.</p>
</div>`;

  try {
    await getTransporter().sendMail({
      from: fromAddress(),
      to: input.to,
      subject,
      text,
      html,
    });
    return { sent: true };
  } catch (error) {
    // Log the failure without the SMTP credentials or the invitation token.
    const reason = error instanceof Error ? error.message : "unknown SMTP error";
    console.error(`[mail] invitation delivery failed for ${input.to}: ${reason}`);
    return {
      sent: false,
      reason: "The invitation email could not be sent (the mail server rejected it).",
    };
  }
}
