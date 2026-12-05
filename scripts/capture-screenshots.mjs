/*
 * Capture real screenshots from the live deployment.
 *
 * Public pages are captured first, then the console pages are captured after
 * signing in with WASTEOPS_EMAIL and WASTEOPS_PASSWORD (passed from repository
 * secrets). Without those secrets only the public pages are captured.
 *
 * Writes public/screenshots/<page>-<device>.webp and capture-report.txt, which
 * the workflow commits so a failed run can be read from the repository.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import sharp from "sharp";

const baseUrl = (process.env.WASTEOPS_BASE_URL ?? "https://wasteops.onrender.com").replace(/\/$/, "");
const outputDirectory = path.join(process.cwd(), "public", "screenshots");
mkdirSync(outputDirectory, { recursive: true });

const log = [];
const record = (message) => {
  log.push(`${new Date().toISOString()} ${message}`);
  console.log(message);
};

const desktop = { width: 1440, height: 900 };
const phone = { width: 390, height: 844 };

const publicShots = [
  { file: "login-desktop.webp", route: "/login", viewport: desktop, width: 960 },
  { file: "report-desktop.webp", route: "/report", viewport: desktop, width: 960 },
  { file: "login-phone.webp", route: "/login", viewport: phone, width: 390 },
];

const consoleShots = [
  { file: "dashboard-desktop.webp", route: "/dashboard", viewport: desktop, width: 960 },
  { file: "collections-desktop.webp", route: "/collections", viewport: desktop, width: 960 },
  { file: "reports-desktop.webp", route: "/reports", viewport: desktop, width: 960 },
  { file: "settings-desktop.webp", route: "/settings", viewport: desktop, width: 960 },
  { file: "dashboard-phone.webp", route: "/dashboard", viewport: phone, width: 390 },
];

const browser = await chromium.launch();
const context = await browser.newContext({ deviceScaleFactor: 1 });
const page = await context.newPage();
await page.emulateMedia({ reducedMotion: "reduce" });
const captured = [];

try {
  const capture = async (shot) => {
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        await page.setViewportSize(shot.viewport);
        // domcontentloaded plus a paint pause is steadier than networkidle, which
        // the heavier console pages never reach inside the timeout.
        await page.goto(`${baseUrl}${shot.route}`, { waitUntil: "domcontentloaded", timeout: 45000 });
        await page.waitForTimeout(2500);
        const pathname = new URL(page.url()).pathname;
        if (pathname !== shot.route) {
          throw new Error(`redirected to ${pathname}`);
        }
        const image = await page.screenshot({ fullPage: false });
        await sharp(image)
          .resize({ width: shot.width })
          .webp({ quality: 64 })
          .toFile(path.join(outputDirectory, shot.file));
        record(`captured ${shot.file}`);
        captured.push(shot.file);
        return true;
      } catch (error) {
        record(`attempt ${attempt} failed for ${shot.file}: ${error.message}`);
        if (attempt < 2) {
          await page.waitForTimeout(15000);
        }
      }
    }
    return false;
  };

  for (const shot of publicShots) {
    await capture(shot);
  }

  const email = process.env.WASTEOPS_EMAIL;
  const password = process.env.WASTEOPS_PASSWORD;
  let signedIn = false;
  if (email && password) {
    try {
      await page.setViewportSize(desktop);
      await page.goto(`${baseUrl}/login`, { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.waitForTimeout(2500);
      await page.fill('input[name="email"]', email);
      await page.fill('input[name="password"]', password);
      await page.click('button[type="submit"]');
      await page.waitForTimeout(9000);
      signedIn = new URL(page.url()).pathname.startsWith("/dashboard");
      const flash = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 200);
      record(`sign-in finished at ${new URL(page.url()).pathname} (signed in: ${signedIn})`);
      record(`page says: ${flash}`);
    } catch (error) {
      record(`sign-in failed: ${error.message}`);
    }
  } else {
    record("no WASTEOPS_EMAIL/WASTEOPS_PASSWORD secrets; public pages only");
  }

  if (signedIn) {
    for (const shot of consoleShots) {
      await capture(shot);
    }
  } else {
    record("console pages skipped: needs a signed-in session");
  }

  record(`captured ${captured.length} screens: ${captured.join(", ")}`);
} catch (error) {
  record(`capture aborted: ${error.stack ?? error.message}`);
  process.exitCode = 1;
} finally {
  writeFileSync("capture-report.txt", `${log.join("\n")}\n`);
  await browser.close();
}
