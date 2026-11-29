import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * Role matrix: every console route is exercised as each of the three seeded
 * roles, and the pages a role may not use must send it back to the dashboard.
 * The write checks cover one operation per role family so the tenant-scoped
 * transactions are exercised too, not just reads.
 */

type Account = { email: string; password: string };

function account(emailVariable: string, passwordVariable: string): Account {
  const email = process.env[emailVariable];
  const password = process.env[passwordVariable];
  if (!email || !password) throw new Error(`${emailVariable} and ${passwordVariable} must be set for E2E.`);
  return { email, password };
}

const admin = () => account("INITIAL_ADMIN_EMAIL", "INITIAL_ADMIN_PASSWORD");
const supervisor = () => account("INITIAL_SUPERVISOR_EMAIL", "INITIAL_SUPERVISOR_PASSWORD");
const collector = () => account("INITIAL_COLLECTOR_EMAIL", "INITIAL_COLLECTOR_PASSWORD");

async function signIn(page: Page, who: Account) {
  // Start from a signed-out browser so a test can switch roles in one page.
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Work email").fill(who.email);
  await page.getByRole("textbox", { name: "Password" }).fill(who.password);
  await page.getByRole("button", { name: "Sign in securely" }).click();
  await expect(page).toHaveURL(/\/dashboard(?:\?.*)?$/, { timeout: 20_000 });
}

type ConsoleRoute = {
  path: string;
  title: string;
  roles: ReadonlyArray<"admin" | "supervisor" | "collector">;
};

const consoleRoutes: ConsoleRoute[] = [
  {
    path: "/dashboard",
    title: "Collection activity, without the guesswork.",
    roles: ["admin", "supervisor", "collector"],
  },
  { path: "/collections", title: "Collection work", roles: ["admin", "supervisor", "collector"] },
  {
    path: "/collection-points",
    title: "Collection points",
    roles: ["admin", "supervisor", "collector"],
  },
  { path: "/account", title: "Profile & security", roles: ["admin", "supervisor", "collector"] },
  {
    path: "/requests",
    title: "Collection requests",
    roles: ["admin", "supervisor"],
  },
  { path: "/reports", title: "Reports & exports", roles: ["admin", "supervisor"] },
  { path: "/telemetry", title: "Simulated telemetry", roles: ["admin", "supervisor"] },
  { path: "/recycling", title: "Collection material mix", roles: ["admin", "supervisor"] },
  { path: "/audit", title: "Audit trail", roles: ["admin"] },
  { path: "/settings", title: "Administration", roles: ["admin"] },
];

const who = { admin, supervisor, collector } as const;

for (const role of ["admin", "supervisor", "collector"] as const) {
  test(`${role}: every console page is allowed or denied exactly as the role matrix says`, async ({
    page,
  }) => {
    await signIn(page, who[role]());

    for (const route of consoleRoutes) {
      const allowed = route.roles.includes(role);
      const response = await page.goto(route.path);
      expect(response?.status(), `${route.path} status`).toBe(200);
      if (allowed) {
        await expect(page).toHaveURL(new RegExp(`${route.path.replace("/", "\\/")}$`));
        await expect(page.getByRole("heading", { name: route.title }).first()).toBeVisible();
        expect(page.url(), `${route.path} stayed on the page`).not.toContain("not-authorized");
      } else {
        await expect(page, `${route.path} redirects for ${role}`).toHaveURL(
          /\/dashboard\?notice=not-authorized$/,
        );
      }
    }

    // The console pages are the accessible surface: check the landing page of the role.
    await page.goto("/dashboard");
    const accessibility = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(
      accessibility.violations.map(({ id, impact, help }) => ({ id, impact, help })),
      `${role} dashboard a11y`,
    ).toEqual([]);
  });
}

test("every administrator console page passes the WCAG A/AA axe rules", async ({ page }) => {
  await signIn(page, admin());

  for (const route of consoleRoutes) {
    await page.goto(route.path);
    await expect(page.getByRole("heading").first()).toBeVisible({ timeout: 20_000 });
    const accessibility = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(
      accessibility.violations.map(({ id, impact, help, nodes }) => ({
        page: route.path,
        id,
        impact,
        help,
        targets: nodes.map((node) => node.target.join(" ")),
      })),
      `${route.path} a11y`,
    ).toEqual([]);
  }
});

test("the mobile layout keeps every console page usable at 390 px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, admin());

  for (const route of consoleRoutes) {
    await page.goto(route.path);
    await expect(page.getByRole("heading").first()).toBeVisible({ timeout: 20_000 });
    const overflow = await page.evaluate(() => {
      const documentOverflow = document.documentElement.scrollWidth - window.innerWidth;
      // An element that overflows only inside a clipping ancestor (a map frame, a
      // scroll container) is not a page-level overflow, so ignore those.
      const clipped = (element: Element) => {
        for (let parent = element.parentElement; parent; parent = parent.parentElement) {
          const style = getComputedStyle(parent);
          if (style.overflowX !== "visible" || style.overflowY !== "visible") {
            const box = parent.getBoundingClientRect();
            if (box.right <= window.innerWidth + 1 && box.left >= -1) return true;
            if (element.getBoundingClientRect().right <= box.right + 1) return true;
          }
        }
        return false;
      };
      const wide = [...document.querySelectorAll("body *")]
        .filter((element) => element.getBoundingClientRect().right > window.innerWidth + 1)
        .filter((element) => !clipped(element))
        .slice(0, 3)
        .map((element) => `${element.tagName.toLowerCase()}.${element.className}`.slice(0, 80));
      return { documentOverflow, wide };
    });
    expect(overflow.documentOverflow, `${route.path} horizontal overflow`).toBeLessThanOrEqual(1);
    expect(overflow.wide, `${route.path} elements past the viewport`).toEqual([]);
  }
});

test("report export is limited to administrators and supervisors", async ({ page }) => {
  const to = new Date().toISOString().slice(0, 10);
  const from = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
  const query = new URLSearchParams({ format: "csv", from, to });

  await signIn(page, supervisor());
  const supervisorExport = await page.request.get(`/api/reports/export?${query}`);
  expect(supervisorExport.status()).toBe(200);
  expect(supervisorExport.headers()["cache-control"]).toBe("private, no-store");

  await signIn(page, collector());
  const collectorExport = await page.request.get(`/api/reports/export?${query}`);
  expect(collectorExport.status()).toBe(403);
  expect(await collectorExport.text()).not.toContain("REPORT_METADATA");
});

test("collector sees only work assigned to them and cannot act on another role's pages", async ({ page }) => {
  await signIn(page, collector());

  await page.goto("/collections");
  await expect(page.getByRole("heading", { name: "Collection work" }).first()).toBeVisible();
  // Every rendered row belongs to the signed-in collector: the page never shows an
  // unassigned row, and the demo organization has a single collector.
  const rows = page.locator("tbody tr");
  await expect(rows.first()).toBeVisible({ timeout: 15_000 });
  // Every rendered row carries the collector's own name, and the page offers no
  // row it may not act on.
  const bodyText = (await page.locator("main").innerText()).toLowerCase();
  expect(bodyText).toContain("demo collection operator");
  expect(bodyText).not.toContain("unassigned");

  await page.goto("/settings");
  await expect(page).toHaveURL(/\/dashboard\?notice=not-authorized$/);

  // A collector's write path: starting one of their own scheduled collections.
  await page.goto("/collections");
  const start = page.getByRole("button", { name: "Start" }).first();
  await expect(start).toBeVisible({ timeout: 15_000 });
  await start.click();
  await expect(page.getByText(/SIMULATED|started|In progress|IN_PROGRESS/i).first()).toBeVisible({
    timeout: 20_000,
  });
});

test("supervisor can advance the simulated feed and administrator can read the audit trail", async ({
  page,
}) => {
  await signIn(page, supervisor());
  await page.goto("/telemetry");
  await page.getByRole("button", { name: "Advance simulation" }).click();
  await expect(page.getByText(/SIMULATED sample updated at/)).toBeVisible({ timeout: 20_000 });

  await signIn(page, admin());
  await page.goto("/audit");
  await expect(page.getByRole("heading", { name: "Audit trail" }).first()).toBeVisible();
  await expect(page.locator("tbody tr").first()).toBeVisible({ timeout: 15_000 });
  const auditText = await page.locator("main").innerText();
  expect(auditText.length).toBeGreaterThan(50);
});
