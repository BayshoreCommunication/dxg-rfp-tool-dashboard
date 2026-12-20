import AxeBuilder from "@axe-core/playwright";
import { expect as baseExpect, test, type Page } from "@playwright/test";
import { deflateSync } from "node:zlib";
import { showTheme } from "./support/theme";
import { expectProposalWording } from "./support/wording";

// `next dev` compiles on demand, so give navigations more room than the suite's default.
const expect = baseExpect.configure({ timeout: 45_000 });

// Settings > General > Branding against the stub backend (settingsFixture.mjs). The "Proposal Link
// Prefix" field ended in another product's domain and changed no real link (its one effect, a
// fallback brand name on the proposal document, is removed too), so it is gone. This spec seeds
// saved settings that still hold a prefix: it must not be shown, and saving must not lose it.

const backendOrigin = process.env.E2E_BACKEND_ORIGIN ?? "http://127.0.0.1:8011";
const STORED_PREFIX = "northwind-legacy";
const OTHER_PRODUCT = /goprospero/i;

const problems = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page, request }) => {
  test.setTimeout(180_000);
  const seen: string[] = [];
  problems.set(page, seen);
  page.on("console", (message) => {
    if (message.type() === "error") seen.push(message.text());
  });
  page.on("pageerror", (error) => seen.push(String(error)));
  await request.post(`${backendOrigin}/__e2e/settings`, { data: { seed: "northwind" } });
});

// Leave the stub as the other specs expect it: no saved settings.
test.afterEach(async ({ request }) => {
  await request.post(`${backendOrigin}/__e2e/settings`, { data: {} });
});

const signIn = async (page: Page) => {
  await page.goto("/sign-in");
  await page.getByPlaceholder("name@company.com").fill("assistant-e2e@example.com");
  await page.getByRole("button", { name: "Continue with email" }).click();
  await page.locator('input[type="password"]').fill("assistant-e2e-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 60_000 });
};

// Text on the page plus what its fields hold: a domain inside an input is not in textContent.
const visibleTextAndValues = (page: Page) =>
  page.evaluate(() =>
    [
      document.body.innerText,
      ...Array.from(document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea")).map(
        (field) => `${field.value} ${field.placeholder}`,
      ),
    ].join("\n"),
  );

test("Branding has no link prefix field and names no other product", async ({ page, request }, testInfo) => {
  await signIn(page);
  await page.goto("/settings");

  const branding = page.locator("section").filter({ has: page.getByRole("heading", { name: "Branding", exact: true }) });
  await expect(branding).toBeVisible();
  await expect(branding.getByLabel(/Brand Name/)).toHaveValue("Northwind Events");
  await expect(branding.getByLabel("Default Proposal Font")).toHaveValue("Inter");
  await expect(branding.getByLabel("Signature Color")).toHaveValue("#2FC6F5");

  // The field is gone, and the prefix saved before it was removed is not shown anywhere.
  await expect(page.getByLabel(/link prefix/i)).toHaveCount(0);
  await expect(page.getByText(/link prefix/i)).toHaveCount(0);
  await expect(page.locator("#linkPrefix")).toHaveCount(0);
  const shown = await visibleTextAndValues(page);
  expect(shown).not.toMatch(OTHER_PRODUCT);
  expect(shown).not.toContain(STORED_PREFIX);
  expect(await page.content()).not.toMatch(OTHER_PRODUCT);

  await expectProposalWording(page.locator("body"));

  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  const accessibility = await new AxeBuilder({ page })
    .include("section:has(#brandName)")
    .withTags(["wcag2a", "wcag2aa"])
    // The settings cards' grey field labels (#969798 on white) fail colour contrast on main today.
    .disableRules(["color-contrast"])
    .analyze();
  expect(
    accessibility.violations
      .filter((violation) => ["critical", "serious"].includes(violation.impact || ""))
      .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(" | ")}`),
  ).toEqual([]);

  await branding.scrollIntoViewIfNeeded();
  await branding.screenshot({ path: testInfo.outputPath("branding-card.png") });
  await page.screenshot({ path: testInfo.outputPath("settings-general.png"), fullPage: true });

  // Saving another Branding field keeps the stored prefix: the dashboard sends back what it loaded.
  await branding.getByLabel(/Brand Name/).fill("Northwind Live");
  await page.getByRole("button", { name: "Update Settings" }).click();
  await expect(page.getByText("Settings updated successfully.")).toBeVisible();
  const { saved } = await (await request.get(`${backendOrigin}/__e2e/settings`)).json();
  expect(saved).toHaveLength(1);
  expect(saved[0].branding).toMatchObject({ brandName: "Northwind Live", linkPrefix: STORED_PREFIX, defaultFont: "Inter" });

  await expect(branding.getByLabel(/Brand Name/)).toHaveValue("Northwind Live");
  expect(await visibleTextAndValues(page)).not.toMatch(OTHER_PRODUCT);

  expect(problems.get(page)).toEqual([]);
});

// A real PNG (a flat teal square) so the preview decodes, padded after its last chunk to the size
// under test. Browsers ignore bytes after IEND.
const pngOfSize = (bytes: number) => {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (data: Buffer) => {
    let c = 0xffffffff;
    for (const byte of data) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([length, body, sum]);
  };
  const side = 96;
  const header = Buffer.alloc(13);
  header.writeUInt32BE(side, 0);
  header.writeUInt32BE(side, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(side * 3).map((_, i) => [15, 110, 86][i % 3])]);
  const image = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.concat(Array.from({ length: side }, () => row)))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  return Buffer.concat([image, Buffer.alloc(Math.max(0, bytes - image.length))]);
};

const MB = 1024 * 1024;

test("Company logo: rejects bad files, uploads, saves, replaces and removes", async ({ page, request }, testInfo) => {
  await signIn(page);
  await page.goto("/settings");

  const branding = page.locator("section").filter({ has: page.getByRole("heading", { name: "Branding", exact: true }) });
  await expect(branding).toBeVisible();
  // By its hint, not its name: the zone reads "Drop your logo to upload" while a file is over it.
  const zone = branding.locator('button[aria-describedby="companyLogoHint"]');
  const input = branding.locator('input[type="file"]');
  const alert = branding.getByRole("alert");
  const preview = branding.getByAltText("Company logo preview");
  const savedToast = page.getByText("Settings updated successfully.");
  const stub = async () => (await request.get(`${backendOrigin}/__e2e/settings`)).json();
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  const save = async () => {
    await expect(savedToast).toHaveCount(0, { timeout: 15_000 });
    await page.getByRole("button", { name: "Update Settings" }).click();
    await expect(savedToast).toBeVisible();
  };

  // Empty: the drop zone, in both themes.
  await expect(zone).toBeVisible();
  await showTheme(page, "dark");
  await expect(branding.getByText("PNG, JPG, SVG or WebP · up to 4 MB")).toBeVisible();
  await branding.scrollIntoViewIfNeeded();
  await branding.screenshot({ path: testInfo.outputPath("logo-empty-dark.png") });
  await showTheme(page, "light");
  await branding.screenshot({ path: testInfo.outputPath("logo-empty-light.png") });
  await showTheme(page, "dark");

  // Rejected files say why and change nothing.
  await input.setInputFiles({ name: "brand-guide.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
  await expect(alert).toHaveText("That file type isn't supported. Use a PNG, JPG, SVG or WebP.");
  await input.setInputFiles({ name: "huge.png", mimeType: "image/png", buffer: pngOfSize(4 * MB + 1) });
  await expect(alert).toHaveText("That file is too large. Logos can be up to 4 MB.");
  await input.setInputFiles({ name: "empty.png", mimeType: "image/png", buffer: Buffer.alloc(0) });
  await expect(alert).toHaveText("That file is empty. Choose another.");
  await expect(zone).toBeVisible();
  await expect(preview).toHaveCount(0);
  await branding.screenshot({ path: testInfo.outputPath("logo-error-dark.png") });

  // The largest allowed file, with a long name: previewed, not yet saved.
  const longName = "northwind-events-primary-logo-full-colour-horizontal-final-v3.png";
  await input.setInputFiles({ name: longName, mimeType: "image/png", buffer: pngOfSize(4 * MB) });
  await expect(alert).toHaveCount(0);
  await expect(preview).toBeVisible();
  await expect(branding.getByText(longName)).toBeVisible();
  await expect(branding.getByText("4.0 MB · Saved when you update settings")).toBeVisible();
  expect(await preview.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  expect(await overflow()).toBeLessThanOrEqual(0);
  // Room for the name and a hint of at most two lines, on a phone too.
  expect((await branding.getByText(longName).boundingBox())?.width).toBeGreaterThan(150);
  expect((await branding.getByText(/Saved when you update settings/).boundingBox())?.height).toBeLessThan(40);
  await branding.screenshot({ path: testInfo.outputPath("logo-selected-dark.png") });
  expect((await stub()).uploads).toHaveLength(0);

  // Saving sends every byte through the server action and shows the stored logo.
  await save();
  let state = await stub();
  expect(state.uploads).toEqual([{ filename: longName, type: "image/png", size: 4 * MB }]);
  await expect(branding.getByText("Current logo")).toBeVisible();
  await expect(preview).toHaveAttribute("src", /\/__e2e\/settings\/logo\/0$/);
  await expect.poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await branding.screenshot({ path: testInfo.outputPath("logo-saved-dark.png") });
  await showTheme(page, "light");
  await branding.screenshot({ path: testInfo.outputPath("logo-saved-light.png") });
  await showTheme(page, "dark");

  const accessibility = await new AxeBuilder({ page })
    .include("section:has(#brandName)")
    .withTags(["wcag2a", "wcag2aa"])
    .disableRules(["color-contrast"])
    .analyze();
  expect(
    accessibility.violations
      .filter((violation) => ["critical", "serious"].includes(violation.impact || ""))
      .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(" | ")}`),
  ).toEqual([]);

  // A save that touches another field keeps the stored logo and uploads nothing new.
  await branding.getByLabel(/Brand Name/).fill("Northwind Live");
  await save();
  state = await stub();
  expect(state.uploads).toHaveLength(1);
  expect(state.saved.at(-1).branding.logoFile).toMatch(/\/__e2e\/settings\/logo\/0$/);

  // A rejected replacement leaves the stored logo in place.
  await input.setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
  await expect(alert).toBeVisible();
  await expect(branding.getByText("Current logo")).toBeVisible();

  // Replace by dropping a file on the row.
  // A handle lives in one page load, so the drag payload is built again after the reload below.
  const dragPayload = () =>
    page.evaluateHandle((bytes) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([new Uint8Array(bytes)], "dropped.png", { type: "image/png" }));
      return transfer;
    }, Array.from(pngOfSize(2000)));
  const dropped = await dragPayload();
  const row = branding.getByTestId("company-logo-row");
  await row.dispatchEvent("dragenter", { dataTransfer: dropped });
  await expect(row).toHaveAttribute("data-dragging", "true");
  await row.dispatchEvent("drop", { dataTransfer: dropped });
  await expect(row).not.toHaveAttribute("data-dragging", "true");
  await expect(alert).toHaveCount(0);
  await expect(branding.getByText("dropped.png")).toBeVisible();
  await save();
  state = await stub();
  expect(state.uploads.at(-1)).toMatchObject({ filename: "dropped.png", size: 2000 });
  await expect(preview).toHaveAttribute("src", /\/__e2e\/settings\/logo\/1$/);

  // Remove, then save: no logo is stored and the zone is back.
  await branding.getByRole("button", { name: "Remove logo" }).click();
  await expect(zone).toBeVisible();
  await expect(preview).toHaveCount(0);
  await save();
  state = await stub();
  expect(state.saved.at(-1).branding.logoFile).toBeNull();
  expect(state.uploads).toHaveLength(2);
  await page.reload();
  await expect(zone).toBeVisible();
  await showTheme(page, "dark");

  // The same file can be chosen again after a remove, and a pending pick can be discarded.
  await input.setInputFiles({ name: "dropped.png", mimeType: "image/png", buffer: pngOfSize(2000) });
  await expect(branding.getByText("dropped.png")).toBeVisible();
  await branding.getByRole("button", { name: "Remove logo" }).click();
  await input.setInputFiles({ name: "dropped.png", mimeType: "image/png", buffer: pngOfSize(2000) });
  await expect(branding.getByText("dropped.png")).toBeVisible();
  await branding.getByRole("button", { name: "Remove logo" }).click();
  await save();
  expect((await stub()).uploads).toHaveLength(2);

  // Dropping onto the empty zone works too.
  const droppedAgain = await dragPayload();
  await zone.dispatchEvent("dragenter", { dataTransfer: droppedAgain });
  await expect(branding.getByText("Drop your logo to upload")).toBeVisible();
  await branding.screenshot({ path: testInfo.outputPath("logo-dragging-dark.png") });
  await zone.dispatchEvent("drop", { dataTransfer: droppedAgain });
  await expect(branding.getByText("dropped.png")).toBeVisible();

  expect(await overflow()).toBeLessThanOrEqual(0);
  expect(problems.get(page)).toEqual([]);
});
