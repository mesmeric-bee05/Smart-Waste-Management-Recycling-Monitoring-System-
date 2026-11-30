import "dotenv/config";
import nodemailer from "nodemailer";

/**
 * Checks the invitation mail settings without touching the database:
 *
 *   npm run mail:check                # verifies the SMTP login only
 *   npm run mail:check you@example.com  # verifies it and sends a test message
 *
 * Reads SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD and
 * MAIL_FROM from the environment (or .env). Credentials are never printed.
 */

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

const recipient = process.argv[2];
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
