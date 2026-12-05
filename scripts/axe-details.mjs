/*
 * Prints every axe violation node on the landing page with its target, HTML
 * snippet and failure summary, so the E2E failure can be fixed from evidence.
 */
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const browser = await chromium.launch({
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const context = await browser.newContext();
const page = await context.newPage();
await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle" });
const results = await new AxeBuilder({ page })
  .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
  .analyze();
console.log(
  JSON.stringify(
    results.violations.map((violation) => ({
      id: violation.id,
      help: violation.help,
      nodes: violation.nodes.map((node) => ({
        target: node.target,
        html: node.html.slice(0, 220),
        failure: node.failureSummary,
      })),
    })),
    null,
    2,
  ),
);
await browser.close();
