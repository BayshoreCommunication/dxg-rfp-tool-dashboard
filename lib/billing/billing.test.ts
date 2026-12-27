import {
  billingRefusal,
  checkoutNotice,
  isStripeUrl,
  meterTone,
  percentOf,
  priceLabel,
  statusLine,
  toBillingSummary,
} from "./billing";
import { billingSummaryFixture } from "./fixtures";

describe("billing summary parsing", () => {
  test("reads the backend's answer and drops what it can't read", () => {
    const raw = {
      ...billingSummaryFixture(),
      plans: [
        ...billingSummaryFixture().plans,
        { key: "BAD KEY", name: "x", prices: {} },
        { key: "odd", name: "Odd", prices: { month: { amountCents: 0, currency: "usd", buyable: true }, year: { amountCents: 100, currency: "dollars" } } },
      ],
      subscription: { ...billingSummaryFixture().subscription, renewsAt: "not a date", interval: "week" },
      status: "weird",
    };
    const summary = toBillingSummary(raw)!;
    expect(summary.plans.map((plan) => plan.key)).toEqual(["starter", "pro", "odd"]);
    expect(summary.plans[2].prices).toEqual({});
    expect(summary.subscription).toMatchObject({ renewsAt: null, interval: null });
    expect(summary.status).toBe("none");
    expect(toBillingSummary({ plan: { key: "starter" } })).toBeNull();
    expect(toBillingSummary(null)).toBeNull();
  });
});

describe("billing wording", () => {
  test("prices, meters and dates", () => {
    expect(priceLabel({ amountCents: 4900, currency: "usd" })).toBe("$49");
    expect(priceLabel({ amountCents: 4950, currency: "usd" })).toBe("$49.50");
    expect(percentOf({ used: 8, limit: 10 })).toBe(80);
    expect(percentOf({ used: 12, limit: 10 })).toBe(100);
    expect(percentOf({ used: 3, limit: null })).toBeNull();
    expect(meterTone({ used: 7, limit: 10 })).toBe("ok");
    expect(meterTone({ used: 8, limit: 10 })).toBe("near");
    expect(meterTone({ used: 10, limit: 10 })).toBe("full");
    expect(meterTone({ used: 0, limit: 0 })).toBe("full");
  });

  test("one line on where the subscription stands", () => {
    expect(statusLine(billingSummaryFixture())).toEqual({ tone: "ok", text: "Renews on 14 January 2027, billed monthly." });
    expect(statusLine(billingSummaryFixture({ status: "past_due", subscription: { status: "past_due", interval: "month", renewsAt: null, cancelsAtPeriodEnd: false, graceEndsAt: "2026-12-21T00:00:00.000Z" } })))
      .toEqual({ tone: "danger", text: "Your last payment failed. Update your card by 21 December 2026 to keep your plan." });
    expect(statusLine(billingSummaryFixture({ subscription: { status: "active", interval: "year", renewsAt: "2027-01-14T00:00:00.000Z", cancelsAtPeriodEnd: true, graceEndsAt: null } }))?.text)
      .toBe("Your subscription ends on 14 January 2027. You'll move to the free trial then.");
    expect(statusLine(billingSummaryFixture({ subscription: null, status: "none", plan: { key: "free_trial", name: "Free trial", allowancePeriod: "lifetime" } }))?.text)
      .toBe("You're on the free trial. Choose a plan below to subscribe.");
    expect(statusLine(billingSummaryFixture({ subscription: null, status: "none", canManage: false }))?.text).toBe("You're on the Starter plan.");
    expect(statusLine(billingSummaryFixture({ subscription: null, status: "canceled" }))?.text).toMatch(/ended/);
    expect(statusLine(billingSummaryFixture({ exempt: true }))?.text).toMatch(/no plan limits/);
  });

  test("checkout return, Stripe addresses only, fixed refusal wording", () => {
    expect(checkoutNotice("success")?.tone).toBe("ok");
    expect(checkoutNotice("canceled")?.text).toMatch(/Nothing was charged/);
    expect(checkoutNotice("other")).toBeNull();
    expect(isStripeUrl("https://checkout.stripe.com/c/pay/cs_test_1", "checkout")).toBe(true);
    expect(isStripeUrl("https://billing.stripe.com/p/session/x", "portal")).toBe(true);
    expect(isStripeUrl("https://billing.stripe.com/p/session/x", "checkout")).toBe(false);
    expect(isStripeUrl("http://checkout.stripe.com/x", "checkout")).toBe(false);
    expect(isStripeUrl("https://checkout.stripe.com.evil.test/x", "checkout")).toBe(false);
    expect(isStripeUrl("javascript:alert(1)", "checkout")).toBe(false);
    expect(billingRefusal("ALREADY_SUBSCRIBED")).toMatch(/Manage billing/);
    expect(billingRefusal("SOMETHING_ELSE", 403)).toMatch(/Owner/);
    expect(billingRefusal(undefined, 500)).toBe("Something went wrong. Try again.");
  });
});
