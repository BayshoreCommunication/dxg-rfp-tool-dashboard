import AxeBuilder from "@axe-core/playwright";
import { expect as baseExpect, test, type Page } from "@playwright/test";
import { expectProposalWording } from "./support/wording";

// Subscriptions phase 4c (D6): the plan's limit states against the stub backend
// (billingSummaryFixture.mjs, POST /__e2e/billing { level }): the banner at 80% and 100% and on a
// failed payment, and the seat count on the invite dialog.

const expect = baseExpect.configure({ timeout: 45_000 });
const STUB = `http://127.0.0.1:${process.env.ASSISTANT_E2E_BACKEND_PORT || 8011}`;

const signInAs = async (page: Page, role: "owner" | "viewer") => {
  await page.goto("/sign-in");
  await page.getByPlaceholder("name@company.com").fill(`${role}-e2e@example.com`);
  await page.getByRole("button", { name: "Continue with email" }).click();
  await page.locator('input[type="password"]').fill("role-e2e-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 60_000 });
  await page.waitForLoadState("networkidle");
};

const setLevel = async (page: Page, level: "calm" | "near" | "full" | "past_due") => {
  await page.request.post(`${STUB}/__e2e/billing`, { data: { mode: "subscribed", level } });
};

const checkContrast = async (page: Page) => {
  for (const theme of ["light", "dark"] as const) {
    await page.evaluate((dark) => document.documentElement.classList.toggle("dark", dark), theme === "dark");
    await page.waitForTimeout(400);
    const axe = await new AxeBuilder({ page }).include('[data-testid="usage-banner"]').withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axe.violations.filter((v) => ["critical", "serious"].includes(v.impact || ""))).toEqual([]);
  }
  await page.evaluate(() => document.documentElement.classList.remove("dark"));
};

const noOverflow = async (page: Page) => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
};

test.beforeEach(async ({ page }) => {
  test.setTimeout(180_000);
  await page.request.post(`${STUB}/__e2e/reset`);
});

test("nothing shows while the organization is inside its allowances", async ({ page }) => {
  await signInAs(page, "owner");
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await expect(page.getByTestId("usage-banner")).toHaveCount(0);
});

test("the Owner is warned at 80%, can dismiss it, and it stays dismissed", async ({ page }, testInfo) => {
  await setLevel(page, "near");
  await signInAs(page, "owner");
  const banner = page.getByTestId("usage-banner");
  await expect(banner.getByRole("status")).toContainText("Your organization has used 8 of the 10 proposals its plan includes this month.");
  await expect(banner.getByRole("link", { name: "Choose a plan" })).toHaveAttribute("href", "/settings/billing");
  await expectProposalWording(banner);
  await noOverflow(page);
  await page.screenshot({ path: testInfo.outputPath("limit-near-owner.png"), fullPage: false });
  await checkContrast(page);
  await banner.getByRole("button", { name: "Dismiss this notice" }).click();
  await expect(page.getByTestId("usage-banner")).toHaveCount(0);
  await page.reload();
  await page.waitForLoadState("networkidle");
  await expect(page.getByTestId("usage-banner")).toHaveCount(0);
});

test("at 100% a member is told to ask the Owner, can't dismiss it, and Plan & billing doesn't repeat it", async ({ page }, testInfo) => {
  await setLevel(page, "full");
  await signInAs(page, "viewer");
  const alert = page.getByTestId("usage-banner").getByRole("status");
  await expect(alert).toContainText("AI features are paused until you upgrade or the allowance resets.");
  await expect(alert).toContainText("Ask your organization's Owner to upgrade.");
  await expect(page.getByTestId("usage-banner").getByRole("button", { name: "Dismiss this notice" })).toHaveCount(0);
  await noOverflow(page);
  await page.screenshot({ path: testInfo.outputPath("limit-full-viewer.png"), fullPage: false });
  await checkContrast(page);
  await page.getByTestId("usage-banner").getByRole("link", { name: "See plans" }).click();
  await expect(page).toHaveURL(/\/settings\/billing$/);
  await page.waitForLoadState("networkidle");
  await expect(page.getByTestId("usage-banner")).toHaveCount(0);
});

test("a failed payment asks the Owner to update the card", async ({ page }) => {
  await setLevel(page, "past_due");
  await signInAs(page, "owner");
  const alert = page.getByTestId("usage-banner").getByRole("status");
  await expect(alert).toContainText("Your last payment failed. Update your card by 27 December 2026 to keep your plan.");
  await expect(alert.getByRole("link", { name: "Update your card" })).toHaveAttribute("href", "/settings/billing");
});

test("the invite dialog shows the plan's seats", async ({ page }) => {
  await signInAs(page, "owner");
  await page.goto("/team");
  await page.getByRole("button", { name: "Invite people" }).click();
  const seats = page.getByTestId("invite-seats");
  // The seat check is report only in the stub: no claim that people can't join.
  await expect(seats).toContainText("5 of 5 seats used. Every seat on your plan is in use. Upgrade for more seats.");
  await expect(seats.getByRole("link", { name: "See plans" })).toHaveAttribute("href", "/settings/billing");
});
