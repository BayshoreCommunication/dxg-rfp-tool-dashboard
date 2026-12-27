import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page, TestInfo } from "@playwright/test";

const proposalId = "6a7aa6f2c7e1575700216e0a";
const url = `/vendor-response/annual-leadership-summit-${proposalId}?email=vendor%40example.com&tid=tracking-8`;

// The unstructured form is retired: a vendor who can't get the structured workspace is told why
// and what to do, and is never shown a form that can't be submitted.
const expectProblem = async (page: Page, testInfo: TestInfo, message: string) => {
  await expect(page.getByRole("heading", { name: "Annual Leadership Summit" })).toBeVisible();
  await expect(page.locator("main").getByRole("alert")).toHaveText(message);
  await expect(page.locator("form")).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(
    accessibility.violations.filter((violation) =>
      ["critical", "serious"].includes(violation.impact || ""),
    ),
  ).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath("vendor-response-problem.png"), fullPage: true });
};

test("a proposal without the structured response sends the vendor back to the planner", async ({ page }, testInfo) => {
  await page.goto(`${url}&accessGrant=test-grant`);
  await expectProblem(page, testInfo, "The structured vendor response workspace is not currently available for this proposal. Ask the planner to try again.");
});

test("a link without its access grant asks for a new one", async ({ page }, testInfo) => {
  await page.goto(url);
  await expectProblem(page, testInfo, "This invitation link is incomplete. Ask the planner for a new vendor response link.");
});
