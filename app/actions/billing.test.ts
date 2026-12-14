/** @jest-environment node */

jest.mock("@/lib/server/backendClient", () => ({ authenticatedBackendFetch: jest.fn() }));

import { authenticatedBackendFetch } from "@/lib/server/backendClient";
import { billingSummaryFixture } from "@/lib/billing/fixtures";
import { getBillingSummaryAction, openBillingPortalAction, startCheckoutAction } from "./billing";

const mockedFetch = jest.mocked(authenticatedBackendFetch);
const json = (status: number, body: unknown) =>
  ({ ok: status >= 200 && status < 300, status, headers: new Headers(), json: async () => body }) as unknown as Response;

describe("billing actions", () => {
  beforeEach(() => mockedFetch.mockReset());

  test("reads the summary; a server without it answers null, a failure says so", async () => {
    mockedFetch.mockResolvedValue(json(200, { success: true, data: billingSummaryFixture() }));
    await expect(getBillingSummaryAction()).resolves.toMatchObject({ ok: true, data: { plan: { key: "starter" } } });
    expect(String(mockedFetch.mock.calls[0][0])).toMatch(/\/api\/organization\/billing$/);
    mockedFetch.mockResolvedValue(json(404, { success: false }));
    await expect(getBillingSummaryAction()).resolves.toEqual({ ok: true, data: null });
    mockedFetch.mockResolvedValue(json(500, { success: false, code: "BILLING_SUMMARY_ERROR" }));
    await expect(getBillingSummaryAction()).resolves.toMatchObject({ ok: false });
  });

  test("checkout sends only a checked plan and interval, and hands back only Stripe's checkout page", async () => {
    await expect(startCheckoutAction({ planKey: "Bad Key", interval: "month" })).resolves.toMatchObject({ ok: false });
    await expect(startCheckoutAction({ planKey: "starter", interval: "week" })).resolves.toMatchObject({ ok: false });
    expect(mockedFetch).not.toHaveBeenCalled();

    mockedFetch.mockResolvedValue(json(200, { success: true, data: { url: "https://checkout.stripe.com/c/pay/cs_test_1" } }));
    await expect(startCheckoutAction({ planKey: "starter", interval: "year", organizationId: "x" })).resolves.toEqual({ ok: true, data: "https://checkout.stripe.com/c/pay/cs_test_1" });
    const [url, init] = mockedFetch.mock.calls[0];
    expect(String(url)).toMatch(/\/api\/organization\/billing\/checkout$/);
    expect(init).toMatchObject({ method: "POST" });
    expect(JSON.parse(String(init?.body))).toEqual({ planKey: "starter", interval: "year" });

    mockedFetch.mockResolvedValue(json(200, { success: true, data: { url: "https://evil.example/pay" } }));
    await expect(startCheckoutAction({ planKey: "starter", interval: "month" })).resolves.toMatchObject({ ok: false });
    mockedFetch.mockResolvedValue(json(409, { success: false, code: "ALREADY_SUBSCRIBED", message: "internal detail" }));
    const refused = await startCheckoutAction({ planKey: "starter", interval: "month" });
    expect(refused).toMatchObject({ ok: false, error: expect.stringMatching(/Manage billing/), code: "ALREADY_SUBSCRIBED" });
    expect(JSON.stringify(refused)).not.toMatch(/internal detail/);
  });

  test("the portal hands back only Stripe's billing page", async () => {
    mockedFetch.mockResolvedValue(json(200, { success: true, data: { url: "https://billing.stripe.com/p/session/test_1" } }));
    await expect(openBillingPortalAction()).resolves.toEqual({ ok: true, data: "https://billing.stripe.com/p/session/test_1" });
    mockedFetch.mockResolvedValue(json(200, { success: true, data: { url: "https://checkout.stripe.com/c/pay/x" } }));
    await expect(openBillingPortalAction()).resolves.toMatchObject({ ok: false });
    mockedFetch.mockResolvedValue(json(403, { success: false }));
    await expect(openBillingPortalAction()).resolves.toMatchObject({ ok: false, error: expect.stringMatching(/Owner/) });
  });
});
