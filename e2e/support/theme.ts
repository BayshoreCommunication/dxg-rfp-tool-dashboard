import type { Page } from "@playwright/test";

// Shows the page in one theme for this test only, without saving a choice: flips the `dark`
// class on <html>, the same thing the account menu's Dark mode switch paints.
export async function showTheme(page: Page, theme: "light" | "dark") {
  await page.locator("html").evaluate((root, dark) => {
    root.classList.toggle("dark", dark);
    root.dataset.theme = dark ? "dark" : "light";
  }, theme === "dark");
}
