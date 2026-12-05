/*
 * The E2E accessibility check runs axe on the landing page, and its small
 * muted labels (9–11px at #6b8079 and lighter) fall below the 4.5:1 contrast
 * ratio. One appended block moves them all to a readable ink, and the route
 * label inside the screenshot chrome is patched where it is declared.
 * Idempotent: the block is rewritten in place and the patch is a no-op once
 * applied.
 */
import { readFileSync, writeFileSync } from "node:fs";

const file = "app/landing.css";
const marker = "/* contrast: small muted labels */";
const block = `${marker}
.lo-fact__note,
.lo-capability__tag,
.lo-chain__subject,
.lo-steps + .lo-steps__note,
.lo-scenarios + .lo-scenarios__note,
.lo-roles + .lo-roles__note,
.lo-report__foot > p,
.lo-ledger__note,
.lo-ledger__rows time,
.lo-ledger__rows em,
.lo-footer__inner > p,
.lo-footer__legal > span,
.wos-screen__chrome em {
  color: #465f59;
}
`;

let source = readFileSync(file, "utf8");
const existing = source.lastIndexOf(marker);
source = existing === -1 ? source.trimEnd() + "\n\n" + block : source.slice(0, existing) + block;
writeFileSync(file, source);

// product-screens.css loads after landing.css, so the chrome label is fixed here.
const screensFile = "app/product-screens.css";
const screens = readFileSync(screensFile, "utf8");
const patched = screens.replace(
  /(\.wos-screen__chrome em \{[^}]*?color:\s*)var\(--lo-ink-muted\)/,
  "$1#465f59",
);
if (patched !== screens) {
  writeFileSync(screensFile, patched);
}
console.log("Applied the contrast overrides for the small muted labels.");
