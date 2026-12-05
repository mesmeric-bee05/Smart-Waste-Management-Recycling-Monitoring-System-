/*
 * Capture real screenshots from the live deployment.
 *
 * Public pages are always captured. Signed-in console pages are captured when
 * WASTEOPS_EMAIL and WASTEOPS_PASSWORD are present (the workflow passes them
 * from repository secrets).
 *
 * Writes public/screenshots/<page>-<device>.webp. A page whose final URL does
 * not match the requested route (for example a redirect to sign in) is skipped,
 * so a role that cannot open a page never ends up on the landing page.
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import sharp from "sharp";

const baseUrl = (process.env.WASTEOPS_BASE_URL ?? "https://wasteops.onrender.com").replace(/\/$/, "");
const outputDirectory = path.join(process.cwd(), "public", "screenshots");
mkdirSync(outputDirectory, { recursive: true });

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
const canSignIn = Boolean(email && password);

const browser = await chromium.launch();
const context = await browser.newContext({ deviceScaleFactor: 1 });
const page = await context.newPage();
await page.emulateMedia({ reducedMotion: "reduce" });

try {
  if (canSignIn) {
    await page.setViewportSize(desktop);
    await page.goto(`${baseUrl}/login`, { waitUntil: "domcontentloaded", timeout: 45000 });
    await page.fill('input[name="email"]', email);
    await page.fill('input[name="password"]', password);
    await Promise.all([
      page.waitForURL("**/dashboard**", { timeout: 45000 }),
      page.click('button[type="submit"]'),
    ]);
    console.log("Signed in for the console screens.");
  } else {
    console.log("No WASTEOPS_EMAIL/WASTEOPS_PASSWORD secrets; public pages only.");
  }

  let captured = 0;
  for (const shot of shots) {
    if (shot.signedIn && !canSignIn) {
      console.log(`skipped ${shot.file}: needs a signed-in session`);
      continue;
    }
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      let image = null;
      try {
        await page.setViewportSize(shot.viewport);
        await page.goto(`${baseUrl}${shot.route}`, { waitUntil: "networkidle", timeout: 45000 });
        await page.waitForTimeout(1200);
        if (new URL(page.url()).pathname !== shot.route) {
          throw new Error(`redirected to ${page.url()}`);
        }
        image = await page.screenshot({ fullPage: false });
      } catch (error) {
        console.warn(`attempt ${attempt} failed for ${shot.file}: ${error.message}`);
        await page.waitForTimeout(15000);
        continue;
      }
      await sharp(image)
        .resize({ width: shot.width })
        .webp({ quality: 64 })
        .toFile(path.join(outputDirectory, shot.file));
      console.log(`captured ${shot.file} at ${shot.width}px`);
      captured += 1;
      break;
    }
  }
  console.log(`captured ${captured} of ${shots.length} screens`);
} finally {
  await browser.close();
}
