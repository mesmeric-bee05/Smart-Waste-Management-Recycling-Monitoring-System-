import "dotenv/config";
import { defineConfig, devices } from "@playwright/test";

// Set PLAYWRIGHT_BASE_URL to test an already-running server (for example a
// production build on another port); the managed dev server is skipped then.
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000";
const managesServer = !process.env.PLAYWRIGHT_BASE_URL;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: "list",
  use: {
    baseURL,
    trace: "off",
    screenshot: "off",
    ...devices["Desktop Chrome"],
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // Small containers have a 64 MB /dev/shm, which crashes Chromium on
        // pages with a canvas or map; keep the shared memory out of it.
        launchOptions: { args: ["--disable-dev-shm-usage", "--no-sandbox"] },
      },
    },
  ],
  webServer: managesServer
    ? {
        command: "npm run dev",
        url: `${baseURL}/api/health`,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      }
    : undefined,
});
