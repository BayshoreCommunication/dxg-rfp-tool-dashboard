import fs from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect as baseExpect, test, type Page } from "@playwright/test";
import { expectProposalWording } from "./support/wording";

// Subscriptions phase 4b (D4): the organization's usage page against the stub backend
// (usageReportFixture.mjs). Only the Owner and Admins see it.

const expect = baseExpect.configure({ timeout: 45_000 });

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

test.beforeEach(() => test.setTimeout(180_000));

test("the Owner reads usage by month, feature and member, changes the period and downloads a CSV", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await signInAs(page, "owner");
  await page.goto("/settings/usage");
  await expect(page.getByRole("link", { name: "Usage", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "By member" })).toBeVisible();
  await expect(page.getByText("AI credits used").locator("xpath=following-sibling::dd")).toHaveText("180");
  await expect(page.getByRole("rowheader", { name: /Pat Formerplanner/ })).toContainText("Former member");
  await expect(page.getByRole("rowheader", { name: "Not linked to a member" })).toBeVisible();
  await expectProposalWording(page.locator("main"));
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: testInfo.outputPath("usage-owner.png"), fullPage: true });
  await checkContrast(page);

  await page.getByRole("link", { name: "12 months" }).click();
  await expect(page).toHaveURL(/months=12$/);
  await expect(page.getByRole("link", { name: "12 months" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("region", { name: "By month" }).getByRole("rowheader")).toHaveCount(12);

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download CSV" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^rfpilot-usage-\d{4}-\d{2}-to-\d{4}-\d{2}\.csv$/);
  const csv = fs.readFileSync(await file.path(), "utf8").replace(/^\uFEFF/, "");
  expect(csv.split("\r\n")[0]).toBe('"Month","Member","Email","Use","Count","AI credits"');
  expect(csv).toContain('"Credit correction by RFPilot",1,-20');
  expect(errors).toEqual([]);
});

test("other members have no Usage tab and no usage page", async ({ page }) => {
  await signInAs(page, "viewer");
  await page.goto("/settings");
  await expect(page.getByRole("navigation", { name: "Settings sections" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Usage", exact: true })).toHaveCount(0);
  const response = await page.goto("/settings/usage");
  expect(response?.status()).toBe(404);
  await expect(page.getByText("By member")).toHaveCount(0);
});
