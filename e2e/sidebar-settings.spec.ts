import AxeBuilder from "@axe-core/playwright";
import { expect as baseExpect, test, type Page } from "@playwright/test";

// `next dev` compiles on demand, so give navigations more room than the suite's default.
const expect = baseExpect.configure({ timeout: 45_000 });

// The sidebar's Workspace and Help groups, the account card, and the Settings pages, against
// the stub backend (accounts from roleDashboardFixture.mjs).

const signInAs = async (page: Page, role: "owner" | "viewer") => {
  await page.goto("/sign-in");
  await page.getByPlaceholder("name@company.com").fill(`${role}-e2e@example.com`);
  await page.getByRole("button", { name: "Continue with email" }).click();
  await page.locator('input[type="password"]').fill("role-e2e-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 60_000 });
  // A click before the dashboard is interactive can be lost (the account menus never open).
  await page.waitForLoadState("networkidle");
};

const STUB = `http://127.0.0.1:${process.env.ASSISTANT_E2E_BACKEND_PORT || 8011}`;

test.beforeEach(async ({}, testInfo) => {
  test.setTimeout(180_000);
  test.skip(testInfo.project.name.startsWith("mobile") && !testInfo.titlePath.includes("phone"), "desktop sidebar");
});

test("Settings is a set of pages with tabs, and Team & access is its own page", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await signInAs(page, "owner");
  const sidebar = page.getByRole("complementary", { name: "Sidebar" });

  await sidebar.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole("heading", { level: 1, name: "Workspace settings" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const tabs = page.getByRole("navigation", { name: "Settings sections" });
  await expect(tabs.getByRole("link", { name: "General" })).toHaveAttribute("aria-current", "page");
  await page.screenshot({ path: testInfo.outputPath("settings-general.png"), fullPage: true });

  await expect(tabs.getByRole("link")).toHaveText(["General", "Security", "Vendors", "Templates", "Plan & billing", "Usage"]);

  // Team & access is its own Workspace page, not a Settings tab.
  const workspace = sidebar.getByRole("group", { name: "Workspace" });
  await workspace.getByRole("link", { name: "Team" }).click();
  await expect(page).toHaveURL(/\/team$/);
  await expect(page.getByRole("heading", { level: 1, name: "Team & access" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText("Team");
  await expect(page.getByRole("region", { name: "Team summary" })).toContainText("Active members");
  await expect(page.getByRole("heading", { name: "Users" })).toBeVisible();
  await expect(page.getByRole("table").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Teams", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Settings sections" })).toHaveCount(0);
  await expect(workspace.getByRole("link", { name: "Team" })).toHaveAttribute("aria-current", "page");
  await expect(workspace.getByRole("link", { name: "Settings" })).not.toHaveAttribute("aria-current", "page");
  await page.screenshot({ path: testInfo.outputPath("team-page.png"), fullPage: true });
  const teamAxe = await new AxeBuilder({ page })
    .include('nav[aria-label="Breadcrumb"]')
    .include('section[aria-label="Team summary"]')
    .withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(teamAxe.violations.filter((v) => ["critical", "serious"].includes(v.impact || ""))).toEqual([]);

  // A revisit shows the cached lists at once: the table and teams are there with no loading
  // placeholders, while React Query refreshes them in the background.
  await sidebar.getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await workspace.getByRole("link", { name: "Team" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Team & access" })).toBeVisible();
  // Counted once, as soon as the page shows: a first visit would still be on its placeholders here.
  expect(await page.locator(".animate-pulse").count()).toBe(0);
  await expect(page.getByRole("table").first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Corporate Events/ })).toBeVisible();

  // The old Settings addresses for members and teams land on the Team page.
  for (const old of ["/settings/users", "/settings/teams"]) {
    await page.goto(old);
    await expect(page).toHaveURL(/\/team$/);
  }

  await page.goto("/settings");
  // A click before the reloaded page is interactive can be lost; wait for it to settle.
  await page.waitForLoadState("networkidle");
  await tabs.getByRole("link", { name: "Plan & billing" }).click();
  await expect(page).toHaveURL(/\/settings\/billing$/);
  await expect(page.getByRole("heading", { name: "Plan", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Usage" })).toBeVisible();
  await expect(tabs.getByRole("link", { name: "Plan & billing" })).toHaveAttribute("aria-current", "page");
  await expect(tabs.getByRole("link", { name: "General" })).not.toHaveAttribute("aria-current", "page");
  await expect(workspace.getByRole("link", { name: "Settings" })).toHaveAttribute("aria-current", "page");
  await page.screenshot({ path: testInfo.outputPath("settings-billing.png"), fullPage: true });

  for (const theme of ["light", "dark"] as const) {
    await page.evaluate((dark) => document.documentElement.classList.toggle("dark", dark), theme === "dark");
    // Let the colour transitions finish before measuring contrast.
    await page.waitForTimeout(400);
    // The new pieces only: the existing sections have their own specs and accessibility checks.
    const axe = await new AxeBuilder({ page })
      .include('nav[aria-label="Settings sections"]')
      .include('section[aria-labelledby="plan-title"]')
      .include('section[aria-labelledby="usage-title"]')
      .withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axe.violations.filter((v) => ["critical", "serious"].includes(v.impact || ""))).toEqual([]);
  }
  expect(errors).toEqual([]);
});

test("the account card has notifications, the theme switch and sign out, and the sidebar collapses to icons", async ({ page }) => {
  await signInAs(page, "viewer");
  const sidebar = page.getByRole("complementary", { name: "Sidebar" });
  await sidebar.getByRole("button", { name: /account menu for/ }).click();
  const menu = page.getByRole("menu", { name: "Account options" });
  await expect(menu.getByRole("menuitem", { name: "Notifications" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Sign out" })).toBeVisible();
  // Organization pages live in Settings only.
  await expect(menu.getByRole("menuitem", { name: "Users" })).toHaveCount(0);
  await expect(menu.getByRole("menuitem", { name: "Account details" })).toHaveCount(0);

  // The theme switch changes the page at once and the choice survives a reload.
  const darkMode = menu.getByRole("menuitemcheckbox", { name: "Dark mode" });
  const html = page.locator("html");
  const startedDark = (await darkMode.getAttribute("aria-checked")) === "true";

  // The knob has to read as on/off in both themes. It used to sit 18px right of where
  // it belonged (a button's UA `text-align: center` moved the static position), so "on"
  // pushed it clean off the track, and `.dark .bg-white` repainted it #0d1d28, which hid
  // it against the blue track.
  const knobLook = () =>
    darkMode.evaluate((el) => {
      const track = el.lastElementChild as HTMLElement;
      const knob = track.firstElementChild as HTMLElement;
      const t = track.getBoundingClientRect();
      const k = knob.getBoundingClientRect();
      return {
        offset: Math.round(k.left - t.left),
        trackWidth: Math.round(t.width),
        knobWidth: Math.round(k.width),
        knobColor: getComputedStyle(knob).backgroundColor,
      };
    });
  const expectReadableKnob = async (on: boolean, where: string) => {
    // transition-transform keeps moving the knob after the click: poll until it settles.
    await expect
      .poll(async () => {
        const look = await knobLook();
        return look.offset > look.trackWidth / 2 - look.knobWidth / 2;
      }, { message: `${where}: knob never reached the ${on ? "on" : "off"} end` })
      .toBe(on);
    const look = await knobLook();
    expect(look.knobColor, `${where}: knob is not white`).toBe("rgb(255, 255, 255)");
    expect(look.offset, `${where}: knob starts outside the track`).toBeGreaterThanOrEqual(0);
    expect(look.offset + look.knobWidth, `${where}: knob runs past the track`).toBeLessThanOrEqual(look.trackWidth);
  };
  await expectReadableKnob(startedDark, startedDark ? "dark/on" : "light/off");

  await darkMode.click();
  await expect(darkMode).toHaveAttribute("aria-checked", String(!startedDark));
  await expect(html).toHaveClass(startedDark ? /^(?!.*\bdark\b)/ : /\bdark\b/);
  await expectReadableKnob(!startedDark, startedDark ? "light/off" : "dark/on");
  await page.reload();
  await expect(html).toHaveClass(startedDark ? /^(?!.*\bdark\b)/ : /\bdark\b/);
  await sidebar.getByRole("button", { name: /account menu for/ }).click();
  await page.screenshot({ path: process.env.SHOTS_DIR ? `${process.env.SHOTS_DIR}/org-menu.png` : undefined });
  await page.keyboard.press("Escape");

  await sidebar.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect(sidebar).toHaveAttribute("data-collapsed", "true");
  await page.reload();
  await expect(sidebar).toHaveAttribute("data-collapsed", "true");
});

test("Dashboard and Proposals show the last data at once on a revisit", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await signInAs(page, "owner");
  const sidebar = page.getByRole("complementary", { name: "Sidebar" });
  // The loading placeholders on both pages (the header's live dot also pulses, so match the grey blocks).
  const placeholders = page.locator('main [class*="bg-slate-100"].animate-pulse');

  await expect(page.getByRole("heading", { name: "Your totals" })).toBeVisible();
  await sidebar.getByRole("link", { name: "Proposals", exact: true }).click();
  await expect(page).toHaveURL(/\/proposals$/);
  await expect(placeholders).toHaveCount(0);

  // Back to the Dashboard: the cached dashboard shows at once while it is read again.
  await sidebar.getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
  // Counted once, as soon as the page shows: a first visit would still be on its skeleton here.
  expect(await placeholders.count()).toBe(0);
  await expect(page.getByRole("heading", { name: "Your totals" })).toBeVisible();

  // And back to Proposals: the cached list shows at once.
  await sidebar.getByRole("link", { name: "Proposals", exact: true }).click();
  await expect(page).toHaveURL(/\/proposals$/);
  await expect(page.getByRole("heading", { level: 1, name: "Proposals" })).toBeVisible();
  expect(await placeholders.count()).toBe(0);
  expect(errors).toEqual([]);
});

test("the sidebar groups Team and Settings under Workspace and shows the plan card", async ({ page, request }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await request.post(`${STUB}/__e2e/plan`, { data: { plan: "free_trial", created: 1 } });
  try {
    await signInAs(page, "owner");
    const sidebar = page.getByRole("complementary", { name: "Sidebar" });

    const workspace = sidebar.getByRole("group", { name: "Workspace" });
    await expect(workspace.getByRole("link", { name: "Team" })).toHaveAttribute("href", "/team");
    await expect(workspace.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/settings");
    await expect(sidebar.getByRole("group", { name: "Help" }).getByRole("link", { name: "Support" })).toBeVisible();

    const card = sidebar.getByRole("region", { name: "Your plan" });
    await expect(card).toContainText("Free trial");
    await expect(card).toContainText("1 of 2 proposals used");
    await expect(card.getByRole("link", { name: "Upgrade" })).toHaveAttribute("href", "/settings/billing");
    await expect(sidebar.getByRole("button", { name: /account menu for/ })).toContainText("Owner");

    for (const theme of ["light", "dark"] as const) {
      await page.evaluate((dark) => document.documentElement.classList.toggle("dark", dark), theme === "dark");
      const axe = await new AxeBuilder({ page }).include("aside").withTags(["wcag2a", "wcag2aa"]).analyze();
      expect(axe.violations.filter((v) => ["critical", "serious"].includes(v.impact || ""))).toEqual([]);
      await sidebar.screenshot({ path: testInfo.outputPath(`sidebar-${theme}.png`) });
    }

    await sidebar.getByRole("button", { name: "Collapse sidebar" }).click();
    await expect(sidebar.getByRole("note", { name: "Free trial: 1 of 2 proposals used" })).toHaveText("1/2");
    await sidebar.screenshot({ path: testInfo.outputPath("sidebar-collapsed.png") });
    await sidebar.getByRole("button", { name: "Expand sidebar" }).click();

    // Team opens the Team & access page and is the highlighted row.
    await workspace.getByRole("link", { name: "Team" }).click();
    await expect(page).toHaveURL(/\/team$/);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(workspace.getByRole("link", { name: "Team" })).toHaveAttribute("aria-current", "page");
    expect(errors).toEqual([]);
  } finally {
    await request.post(`${STUB}/__e2e/plan`, { data: { plan: "full_access", created: 0 } });
  }
});

test.describe("phone", () => {
  // The only block that runs on the mobile projects (the file-wide beforeEach lets it through).
  test.beforeEach(async ({}, testInfo) => {
    test.skip(!testInfo.project.name.startsWith("mobile"), "phone account menu");
  });

  test("the mobile account menu shows the plan card", async ({ page, request }, testInfo) => {
    await request.post(`${STUB}/__e2e/plan`, { data: { plan: "free_trial", created: 1 } });
    try {
      await signInAs(page, "owner");
      await page.getByRole("button", { name: /mobile account menu for/ }).click();
      const card = page.locator("#mobile-account-menu-panel").getByRole("region", { name: "Your plan" });
      await expect(card).toContainText("1 of 2 proposals used");
      await expect(card.getByRole("link", { name: "Upgrade" })).toHaveAttribute("href", "/settings/billing");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      for (const theme of ["light", "dark"] as const) {
        await page.evaluate((dark) => document.documentElement.classList.toggle("dark", dark), theme === "dark");
        const axe = await new AxeBuilder({ page }).include("#mobile-account-menu-panel").withTags(["wcag2a", "wcag2aa"]).analyze();
        expect(axe.violations.filter((v) => ["critical", "serious"].includes(v.impact || ""))).toEqual([]);
        await page.screenshot({ path: testInfo.outputPath(`mobile-menu-${theme}.png`) });
      }
    } finally {
      await request.post(`${STUB}/__e2e/plan`, { data: { plan: "full_access", created: 0 } });
    }
  });
});
