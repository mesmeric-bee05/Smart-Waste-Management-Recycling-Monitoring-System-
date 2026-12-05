/*
 * Put <ProductScreens /> on the landing page, just before the boundaries
 * section. Idempotent: running it twice leaves the page unchanged.
 */
import { readFileSync, writeFileSync } from "node:fs";

const file = "app/page.tsx";
let page = readFileSync(file, "utf8");

if (page.includes("<ProductScreens")) {
  console.log("Landing page already renders <ProductScreens />.");
  process.exit(0);
}

const importLine = page.includes("import { ArrowRight }")
  ? 'import { ProductScreens } from "./product-screens";\n'
  : 'import { ProductScreens } from "./product-screens";\n';

const anchor = '<section className="lo-section" id="boundaries"';
const index = page.indexOf(anchor);
if (index < 0) {
  throw new Error("Could not find the boundaries section in app/page.tsx");
}
const lineStart = page.lastIndexOf("\n", index) + 1;
page = `${page.slice(0, lineStart)}        <ProductScreens />\n\n${page.slice(lineStart)}`;

const lastImport = page.lastIndexOf("\nimport ");
const importEnd = page.indexOf("\n", lastImport + 1) + 1;
page = `${page.slice(0, importEnd)}${importLine}${page.slice(importEnd)}`;

writeFileSync(file, page);
console.log("Landing page now renders <ProductScreens />.");
