import "dotenv/config";
import nodemailer from "nodemailer";

/**
 * Checks the invitation mail settings without touching the database:
 *
 *   npm run mail:check                # verifies the login only
 *   npm run mail:check you@example.com  # verifies it and sends a test message
 *
 * Two transports are supported. An HTTPS email API (BREVO_API_KEY) is preferred
 * because hosts such as Render block outbound SMTP on free instances. Otherwise
 * SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD and MAIL_FROM are
 * read from the environment (or .env). Credentials are never printed.
 */

const brevoKey = process.env.BREVO_API_KEY?.trim() ?? "";
const from = process.env.MAIL_FROM?.trim() ?? "";
const recipient = process.argv[2];

function senderIdentity(raw) {
  const match = raw.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  if (!match) return { name: "WasteOps", email: raw };
  return { name: match[1].replace(/^"|"$/g, "") || "WasteOps", email: match[2].trim() };
}

if (brevoKey) {
  if (!from) {
    console.error("Missing MAIL_FROM. Set it in .env and run this again.");
    process.exit(1);
  }
  const account = await fetch("https://api.brevo.com/v3/account", {
    headers: { "api-key": brevoKey, accept: "application/json" },
  });
  if (!account.ok) {
    console.error(
      `Brevo rejected the API key (HTTP ${account.status}). Create a new key under SMTP & API → API keys.`,
    );
    process.exit(1);
  }
  const plan = await account.json().catch(() => ({}));
  console.log(`Brevo accepted the API key${plan.email ? ` for ${plan.email}` : ""}.`);
  if (!recipient) {
    console.log("Add an email address as an argument to send a test message.");
    process.exit(0);
  }
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": brevoKey, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: senderIdentity(from),
      to: [{ email: recipient }],
      subject: "WasteOps email test",
      textContent: "If you can read this, invitation email is configured correctly.",
    }),
  });
  if (!response.ok) {
    console.error(
      `Test message could not be sent (HTTP ${response.status}): ${(await response.text()).slice(0, 200)}`,
    );
    console.error("A 400/401 usually means the MAIL_FROM address is not a verified sender in Brevo.");
    process.exit(1);
  }
  console.log(`Test message sent to ${recipient} through Brevo.`);
  process.exit(0);
}

const required = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD", "MAIL_FROM"];
const missing = required.filter((name) => !process.env[name]?.trim());
if (missing.length) {
  console.error(`Missing ${missing.join(", ")}. Set them in .env and run this again.`);
  process.exit(1);
}

const port = Number(process.env.SMTP_PORT);
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port,
  secure: process.env.SMTP_SECURE === "true" || port === 465,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
  connectionTimeout: 15_000,
  greetingTimeout: 15_000,
  socketTimeout: 25_000,
});

try {
  await transporter.verify();
  console.log(`SMTP login accepted by ${process.env.SMTP_HOST}:${port}.`);
} catch (error) {
  const code = error?.responseCode ? ` (${error.responseCode})` : "";
  console.error(`SMTP login failed${code}: ${String(error?.message ?? error).split("\n")[0]}`);
  if (String(error?.message).includes("535")) {
    console.error(
      "Google rejects an account password for SMTP. Create an app password instead: " +
        "Google Account → Security → 2-Step Verification → App passwords.",
    );
  }
  process.exit(1);
}

if (!recipient) {
  console.log("Add an email address as an argument to send a test message.");
  process.exit(0);
}

try {
  const info = await transporter.sendMail({
    from: process.env.MAIL_FROM,
    to: recipient,
    subject: "WasteOps email test",
    text: "If you can read this, invitation email is configured correctly.",
  });
  console.log(`Test message sent to ${recipient} (${info.messageId}).`);
} catch (error) {
  console.error(`Test message could not be sent: ${String(error?.message ?? error).split("\n")[0]}`);
  process.exit(1);
}
