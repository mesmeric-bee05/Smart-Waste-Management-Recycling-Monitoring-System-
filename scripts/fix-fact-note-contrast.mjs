/*
 * The E2E accessibility check runs axe on the landing page, and its small
 * muted labels (9–11px at #6b8079 and lighter) fall below the 4.5:1 contrast
 * ratio. One appended block moves them all to the soft ink (#4a6660 is too light
 * at 10px on the tint, so #465f59 is used). Idempotent.
 */
import { readFileSync, writeFileSync } from "node:fs";

const file = "app/landing.css";
const marker = "/* contrast: small muted labels */";
let source = readFileSync(file, "utf8");

source = source.replace(
  /(\.lo-fact__note\s*\{[^}]*?color:\s*)var\(--lo-ink-muted\)/,
  "$1var(--lo-ink-soft)",
);

if (!source.includes(marker)) {
  source += `\n${marker}\n.lo-capability__tag,\n.lo-chain__subject,\n.lo-steps__note,\n.lo-scenarios__note,\n.lo-roles__note,\n.lo-report__foot > p,\n.lo-ledger__note,\n.lo-ledger__rows time,\n.lo-ledger__rows em,\n.lo-footer__inner > p,\n.lo-footer__legal > span,\n.wos-screen__chrome em {\n  color: #465f59;\n}\n`;
}

writeFileSync(file, source);
console.log("Applied the contrast override for the small muted labels.");
