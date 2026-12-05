/*
 * Capture real screenshots from the live deployment.
 *
 * Public pages are always captured. Signed-in console pages are captured when
 * WASTEOPS_EMAIL and WASTEOPS_PASSWORD are present (the workflow passes them
 * from repository secrets).
 *
 * Writes public/screenshots/<page>-<device>.webp and a capture-report.txt that
 * the workflow commits even when the run fails, so the log is readable from the
 * repository.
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

const shots = [
  { file: "dashboard-desktop.webp", route: "/dashboard", viewport: desktop, width: 960, signedIn: true },
  { file: "collections-desktop.webp", route: "/collections", viewport: desktop, width: 960, signedIn: true },
  { file: "reports-desktop.webp", route: "/reports", viewport: desktop, width: 960, signedIn: true },
  { file: "settings-desktop.webp", route: "/settings", viewport: desktop, width: 960, signedIn: true },
  { file: "dashboard-phone.webp", route: "/dashboard", viewport: phone, width: 390, signedIn: true },
  { file: "login-desktop.webp", route: "/login", viewport: desktop, width: 960, signedIn: false },
  { file: "report-desktop.webp", route: "/report", viewport: desktop, width: 960, signedIn: false },
  { file: "login-phone.webp", route: "/login", viewport: phone, width: 390, signedIn: false },
];

const email = process.env.WASTEOPS_EMAIL;
const password = process.env.WASTEOPS_PASSWORD;

const browser = await chromium.launch();
const context = await browser.newContext({ deviceScaleFactor: 1 });
const page = await context.newPage();
await page.emulateMedia({ reducedMotion: "reduce" });

try {
  let signedIn = false;
  try {
    if (email && password) {
      await page.setViewportSize(desktop);
      // networkidle plus a pause lets the sign-in form hydrate before it is used.
      await page.goto(`${baseUrl}/login`, { waitUntil: "networkidle", timeout: 60000 });
      await page.waitForTimeout(1500);
      await page.fill('input[name="email"]', email);
      await page.fill('input[name="password"]', password);
      await page.click('button[type="submit"]');
      await page.waitForTimeout(8000);
      signedIn = new URL(page.url()).pathname.startsWith("/dashboard");
      const flash = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 240);
      record(`sign-in finished at ${new URL(page.url()).pathname} (signed in: ${signedIn})`);
      record(`page says: ${flash}`);
    } else {
      record("no WASTEOPS_EMAIL/WASTEOPS_PASSWORD secrets; public pages only");
    }
  } catch (error) {
    record(`sign-in failed: ${error.message}`);
  }

  const captured = [];
  for (const shot of shots) {
    if (shot.signedIn && !signedIn) {
      record(`skipped ${shot.file}: needs a signed-in session`);
      continue;
    }
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        await page.setViewportSize(shot.viewport);
        await page.goto(`${baseUrl}${shot.route}`, { waitUntil: "networkidle", timeout: 45000 });
        await page.waitForTimeout(1200);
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
        break;
      } catch (error) {
        record(`attempt ${attempt} failed for ${shot.file}: ${error.message}`);
        if (attempt < 2) {
          await page.waitForTimeout(15000);
        }
      }
    }
  }
  record(`captured ${captured.length} of ${shots.length} screens`);
} catch (error) {
  record(`capture aborted: ${error.stack ?? error.message}`);
  process.exitCode = 1;
} finally {
  writeFileSync("capture-report.txt", `${log.join("\n")}\n`);
  await browser.close();
}
