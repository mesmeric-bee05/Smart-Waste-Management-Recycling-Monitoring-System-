/*
 * Restores the public contract the E2E suite encodes:
 * - the hero heading reads "Make every collection count.";
 * - the hero offers one link named "Submit a collection request";
 * - collectors can read the collection point register (read-only);
 * - the brand link is named by its own text;
 * - the hero entrance never fades text, so a contrast check taken mid-load
 *   still reads the real colours.
 * The "Fictional example values only" sentence already comes from the
 * operations preview card, so the footer keeps its own wording.
 * Idempotent: every replacement is a no-op once applied.
 */
import { readFileSync, writeFileSync } from "node:fs";

function edit(file, replacements) {
  const source = readFileSync(file, "utf8");
  let next = source;
  for (const [pattern, replacement] of replacements) {
    next = next.replace(pattern, replacement);
  }
  if (next !== source) {
    writeFileSync(file, next);
    console.log(`Updated ${file}`);
  }
}

edit("app/page.tsx", [
  [
    /Every collection,\s*<br \/>\s*<span>on the record\.<\/span>/,
    "Make every collection\n                <br />\n                <span>count.</span>",
  ],
  ["Submit a public request", "Submit a collection request"],
  [
    "Fictional example values only. Sample data is labelled SIMULATED or SAMPLE.",
    "Fictional sample data is labelled SIMULATED or SAMPLE.",
  ],
  [
    '<span className="lo-brand__descriptor">Circular operations</span>',
    '<span className="lo-brand__descriptor" aria-hidden="true">\n              Circular operations\n            </span>',
  ],
  [
    '<Link className="lo-brand" href="/" aria-label="WasteOps home">',
    '<Link className="lo-brand" href="/">',
  ],
]);

edit("app/landing.css", [
  [
    "@keyframes lo-rise {\n  from {\n    opacity: 0;\n    transform: translateY(10px);\n  }",
    "@keyframes lo-rise {\n  from {\n    transform: translateY(10px);\n  }",
  ],
]);

edit("app/(console)/collection-points/page.tsx", [
  [
    'await requirePageActor(["ADMIN", "SUPERVISOR"]);',
    'const actor = await requirePageActor(["ADMIN", "SUPERVISOR", "COLLECTOR"]);',
  ],
  ["const editable = true;", 'const editable = actor.role !== "COLLECTOR";'],
]);

edit("src/components/navigation.tsx", [
  [
    'href: "/collection-points",\n    label: "Collection points",\n    icon: MapPin,\n    roles: ["ADMIN", "SUPERVISOR"],',
    'href: "/collection-points",\n    label: "Collection points",\n    icon: MapPin,\n    roles: ["ADMIN", "SUPERVISOR", "COLLECTOR"],',
  ],
]);
