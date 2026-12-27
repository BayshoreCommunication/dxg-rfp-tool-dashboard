import AxeBuilder from "@axe-core/playwright";
import { expect as baseExpect, test, type Page } from "@playwright/test";

// Subscriptions phase 4a: the Plan & billing page against the stub backend
// (billingSummaryFixture.mjs). Stripe's pages are intercepted: nothing reaches Stripe.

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

const checkContrast = async (page: Page) => {
  for (const theme of ["light", "dark"] as const) {
    await page.evaluate((dark) => document.documentElement.classList.toggle("dark", dark), theme === "dark");
    await page.waitForTimeout(400);
    const axe = await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axe.violations.filter((v) => ["critical", "serious"].includes(v.impact || ""))).toEqual([]);
  }
};

test.beforeEach(async ({ page }) => {
  test.setTimeout(180_000);
  await page.request.post(`${STUB}/__e2e/reset`);
  await page.route(/^https:\/\/(checkout|billing)\.stripe\.com\//, (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: "<title>Stripe stand-in</title><h1>Stripe stand-in</h1>" }));
});

test("the Owner sees the plan and usage, subscribes through Stripe Checkout, and is told when they come back", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.request.post(`${STUB}/__e2e/billing`, { data: { mode: "unsubscribed" } });
  await signInAs(page, "owner");

  await page.goto("/settings/billing");
  await expect(page.getByRole("heading", { name: "Usage" })).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Proposals used" })).toHaveAttribute("aria-valuetext", "1 of 2 proposals used");
  await expect(page.getByRole("button", { name: "Manage billing", exact: true })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("billing-owner-unsubscribed.png"), fullPage: true });
  await checkContrast(page);

  await page.getByRole("button", { name: "Yearly" }).click();
  await page.getByRole("button", { name: "Choose Pro" }).click();
  await expect(page).toHaveURL(/^https:\/\/checkout\.stripe\.com\//);
  const sent = await (await page.request.get(`${STUB}/__e2e/billing/checkouts`)).json();
  expect(sent.checkouts).toEqual([{ planKey: "pro", interval: "year" }]);

  // Stripe sends the Owner back; the notice shows once and leaves the address.
  await page.goto("/settings/billing?checkout=canceled");
  await expect(page.getByRole("status")).toHaveText("Checkout was canceled. Nothing was charged.");
  await expect(page).toHaveURL(/\/settings\/billing$/);
  await checkContrast(page);
  expect(errors).toEqual([]);
});

test("a subscribed Owner opens the Stripe portal", async ({ page }) => {
  await signInAs(page, "owner");
  await page.goto("/settings/billing");
  await expect(page.getByText("Renews on 14 January 2027, billed monthly.")).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Members used" })).toHaveAttribute("aria-valuetext", "5 of 5 members used, limit reached");
  await page.getByRole("button", { name: "Manage billing", exact: true }).click();
  await expect(page).toHaveURL(/^https:\/\/billing\.stripe\.com\//);
});

test("other members see the plan but no billing controls, on a phone too", async ({ page }, testInfo) => {
  await signInAs(page, "viewer");
  await page.goto("/settings/billing?checkout=success");
  await expect(page.getByRole("heading", { name: "Plans" })).toBeVisible();
  await expect(page.getByText("Only the organization's Owner can change the plan or billing.")).toBeVisible();
  await expect(page.getByRole("status")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Manage billing|Choose|Switch/ })).toHaveCount(0);
  // Nothing wider than the screen.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: testInfo.outputPath("billing-viewer.png"), fullPage: true });
  await checkContrast(page);
});
