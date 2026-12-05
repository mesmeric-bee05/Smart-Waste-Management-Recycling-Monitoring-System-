/*
 * The landing facts used the muted ink (#6b8079) at 11px on white, which falls
 * below the 4.5:1 contrast ratio the E2E accessibility check requires. Move
 * them to the soft ink (#4a6660). Idempotent.
 */
import { readFileSync, writeFileSync } from "node:fs";

const file = "app/landing.css";
const source = readFileSync(file, "utf8");
const patched = source.replace(
  /(\.lo-fact__note\s*\{[^}]*?color:\s*)var\(--lo-ink-muted\)/,
  "$1var(--lo-ink-soft)",
);

if (patched !== source) {
  writeFileSync(file, patched);
  console.log("Raised the contrast of .lo-fact__note.");
} else {
  console.log(".lo-fact__note already uses the soft ink.");
}
