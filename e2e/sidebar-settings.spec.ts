import AxeBuilder from "@axe-core/playwright";
import { expect as baseExpect, test, type Page } from "@playwright/test";

// `next dev` compiles on demand, so give navigations more room than the suite's default.
const expect = baseExpect.configure({ timeout: 45_000 });

// The sidebar's Workspace and Help groups, the account card, and Settings as a dialog over the page
// the member was on, against the stub backend (accounts from roleDashboardFixture.mjs).

const signInAs = async (page: Page, role: "owner" | "viewer") => {
  await page.goto("/sign-in");
  await page.getByPlaceholder("name@company.com").fill(`${role}-e2e@example.com`);
  await page.getByRole("button", { name: "Continue with email" }).click();
  await page.locator('input[type="password"]').fill("role-e2e-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 60_000 });
};

// `next dev` compiles an intercepting route the first time it is asked for, and a soft navigation
// that lands mid-compile falls back to the full page. Ask for the dialog route once up front
// (the same request a client navigation makes) so the click below meets a compiled route.
const warmDialogRoute = async (page: Page) => {
  await page.request.get("/settings", { headers: { RSC: "1", "Next-Url": "/dashboard" }, timeout: 120_000 });
};

const STUB = `http://127.0.0.1:${process.env.ASSISTANT_E2E_BACKEND_PORT || 8011}`;

test.beforeEach(async ({}, testInfo) => {
  test.setTimeout(180_000);
  test.skip(testInfo.project.name.startsWith("mobile") && !testInfo.titlePath.includes("phone"), "desktop sidebar");
});

test("Settings opens as a dialog with a section list and closes back to the page", async ({ page }) => {
  await signInAs(page, "owner");
  await warmDialogRoute(page);
  const sidebar = page.getByRole("complementary", { name: "Sidebar" });
  await expect(sidebar.getByRole("link", { name: "Support" })).toBeVisible();

  await sidebar.getByRole("link", { name: "Settings" }).click();
  const dialog = page.getByRole("dialog", { name: "Settings" });
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/\/settings$/);
  await page.screenshot({ path: process.env.SHOTS_DIR ? `${process.env.SHOTS_DIR}/settings-modal.png` : undefined });

  // Sections switch inside the dialog with no navigation: the address stays on /settings.
  const sectionList = dialog.getByRole("navigation", { name: "Settings sections" });
  const teamsTab = sectionList.getByRole("link", { name: "Teams" });
  await teamsTab.click();
  await expect(teamsTab).toHaveAttribute("aria-current", "page");
  await expect(page).toHaveURL(/\/settings$/);
  await expect(dialog.locator('[data-settings-section="/settings/teams"]')).toBeVisible();

  // Going back to a section shows what it already loaded: the Users list is there at once.
  await sectionList.getByRole("link", { name: "Users" }).click();
  const usersSection = dialog.locator('[data-settings-section="/settings/users"]');
  await expect(usersSection.getByRole("table")).toBeVisible();
  await teamsTab.click();
  await sectionList.getByRole("link", { name: "Users" }).click();
  await expect(usersSection.getByRole("table")).toBeVisible({ timeout: 500 });
  await page.screenshot({ path: process.env.SHOTS_DIR ? `${process.env.SHOTS_DIR}/settings-modal-users.png` : undefined });
  if (process.env.SHOTS_DIR) {
    await page.evaluate(() => document.documentElement.classList.remove("dark"));
    await page.screenshot({ path: `${process.env.SHOTS_DIR}/settings-modal-users-light.png` });
    await page.evaluate(() => document.documentElement.classList.add("dark"));
  }

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/dashboard$/);

  // Reopening shows what the dialog already loaded: no skeleton, the Users list is there at once.
  await sidebar.getByRole("link", { name: "Settings" }).click();
  await expect(dialog).toBeVisible();
  await sectionList.getByRole("link", { name: "Users" }).click();
  await expect(usersSection.getByRole("table")).toBeVisible({ timeout: 500 });
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  // A direct visit still renders the full page, with no dialog.
  await page.goto("/settings/teams");
  await expect(page.getByRole("dialog", { name: "Settings" })).toHaveCount(0);
});

test("the account card has notifications, the theme switch and sign out, and the sidebar collapses to icons", async ({ page }) => {
  await signInAs(page, "viewer");
  const sidebar = page.getByRole("complementary", { name: "Sidebar" });
  await sidebar.getByRole("button", { name: /account menu for/ }).click();
  const menu = page.getByRole("menu", { name: "Account options" });
  await expect(menu.getByRole("menuitem", { name: "Notifications" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Sign out" })).toBeVisible();
  // Organization pages live in the Settings dialog only.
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
    await expect(workspace.getByRole("link", { name: "Team" })).toHaveAttribute("href", "/settings/users");
    await expect(workspace.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/settings");
    await expect(sidebar.getByRole("group", { name: "Help" }).getByRole("link", { name: "Support" })).toBeVisible();

    const card = sidebar.getByRole("region", { name: "Your plan" });
    await expect(card).toContainText("Free trial");
    await expect(card).toContainText("1 of 2 proposals used");
    await expect(card.getByRole("link", { name: "Upgrade" })).toHaveAttribute("href", "/support");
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

    // Team opens the Settings dialog at Users and is the highlighted row.
    await warmDialogRoute(page);
    await workspace.getByRole("link", { name: "Team" }).click();
    await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
    await expect(page).toHaveURL(/\/settings\/users$/);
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
      await expect(card.getByRole("link", { name: "Upgrade" })).toHaveAttribute("href", "/support");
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
