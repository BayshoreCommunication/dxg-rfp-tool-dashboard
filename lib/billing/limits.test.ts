import { billingSummaryFixture } from "./fixtures";
import { planRefusal, planRefusalLine, planRefusalMessage, resetDateOf, seatNotice, usageAlerts } from "./limits";

type M = { used: number; limit: number | null; enforced?: boolean };
// Enforced unless a test says otherwise: the stop wording is the case to pin down.
const on = (meter: M | null) => (meter ? { enforced: true, ...meter } : null);
const usage = (proposals: M, aiCredits: M | null = { used: 0, limit: 500 }) =>
  ({ proposals: on(proposals)!, aiCredits: on(aiCredits), seats: { used: 1, limit: 5, enforced: true }, teams: { used: 0, limit: null } });

describe("resetDateOf", () => {
  test("is the first day of the next month, in UTC", () => {
    expect(resetDateOf("2026-12")).toBe("1 January 2027");
    expect(resetDateOf("2026-03")).toBe("1 April 2026");
  });
  test("is null for lifetime or unreadable periods", () => {
    expect(resetDateOf("lifetime")).toBeNull();
    expect(resetDateOf("2026-13")).toBeNull();
    expect(resetDateOf(null)).toBeNull();
  });
});

describe("usageAlerts", () => {
  test("nothing below 80%, for an exempt organization, or without a summary", () => {
    expect(usageAlerts(billingSummaryFixture({ usage: usage({ used: 7, limit: 10 }) }))).toEqual([]);
    expect(usageAlerts(billingSummaryFixture({ exempt: true, usage: usage({ used: 10, limit: 10 }) }))).toEqual([]);
    expect(usageAlerts(null)).toEqual([]);
  });

  test("unlimited meters never warn", () => {
    expect(usageAlerts(billingSummaryFixture({ usage: usage({ used: 900, limit: null }, { used: 9, limit: null }) }))).toEqual([]);
  });

  test("80% is a dismissible warning naming the reset date; the Owner gets Choose a plan", () => {
    const [alert] = usageAlerts(billingSummaryFixture({ usage: usage({ used: 8, limit: 10 }) }));
    expect(alert).toMatchObject({ id: "proposals:2026-12:10:80", tone: "warning", dismissible: true, action: { href: "/settings/billing", label: "Choose a plan" } });
    expect(alert.text).toBe("Your organization has used 8 of the 10 proposals its plan includes this month. It resets on 1 January 2027.");
  });

  test("100% is a danger notice that stays, and a member is told to ask the Owner", () => {
    const [alert] = usageAlerts(billingSummaryFixture({ canManage: false, usage: usage({ used: 0, limit: 10 }, { used: 500, limit: 500 }) }));
    expect(alert).toMatchObject({ id: "aiCredits:2026-12:500:100", tone: "danger", dismissible: false, action: { label: "See plans" } });
    expect(alert.text).toContain("used all 500 AI credits its plan includes this month. AI features are paused until you upgrade or the allowance resets.");
    expect(alert.text).toContain("Ask your organization's Owner to upgrade.");
  });

  test("a lifetime allowance has no month and no reset", () => {
    const [alert] = usageAlerts(billingSummaryFixture({ plan: { key: "free_trial", name: "Free trial", allowancePeriod: "lifetime" }, usage: usage({ used: 2, limit: 2 }) }));
    expect(alert.id).toBe("proposals:lifetime:2:100");
    expect(alert.text).toBe("Your organization has used all 2 proposals its plan includes. New proposals can't be created until you upgrade.");
  });

  test("a full meter whose plan check is report only promises no stop, and can be dismissed", () => {
    const [alert] = usageAlerts(billingSummaryFixture({ usage: usage({ used: 0, limit: 10 }, { used: 500, limit: 500, enforced: false }) }));
    expect(alert).toMatchObject({ tone: "warning", dismissible: true });
    expect(alert.text).toBe("Your organization has used all 500 AI credits its plan includes this month. It resets on 1 January 2027. Upgrade for a larger allowance.");
    expect(alert.text).not.toMatch(/paused|can't/);
  });

  test("exactly, not rounded: 399 of 500 is not 80%", () => {
    expect(usageAlerts(billingSummaryFixture({ usage: usage({ used: 0, limit: 10 }, { used: 399, limit: 500 }) }))).toEqual([]);
    expect(usageAlerts(billingSummaryFixture({ usage: usage({ used: 0, limit: 10 }, { used: 400, limit: 500 }) }))).toHaveLength(1);
  });

  test("a plan with none of something says so instead of 'used all 0'", () => {
    const [alert] = usageAlerts(billingSummaryFixture({ usage: usage({ used: 0, limit: 0 }) }));
    expect(alert.text).toBe("Your plan doesn't include creating proposals.");
  });

  test("a failed payment comes first, then the full meter, then the nearly-full one", () => {
    const alerts = usageAlerts(billingSummaryFixture({
      status: "past_due",
      subscription: { status: "past_due", interval: "month", renewsAt: null, cancelsAtPeriodEnd: false, graceEndsAt: "2026-12-27T00:00:00.000Z" },
      usage: usage({ used: 8, limit: 10 }, { used: 500, limit: 500 }),
    }));
    expect(alerts.map((alert) => alert.id)).toEqual(["payment:2026-12-27T00:00:00.000Z", "aiCredits:2026-12:500:100", "proposals:2026-12:10:80"]);
    expect(alerts[0]).toMatchObject({ dismissible: false, action: { label: "Update your card" } });
    expect(alerts[0].text).toBe("Your last payment failed. Update your card by 27 December 2026 to keep your plan.");
  });
});

describe("planRefusal", () => {
  const credits = { success: false, status: 403, code: "PLAN_LIMIT_REACHED", limitKey: "aiCredits", limit: 500, created: 500, used: 500, allowed: 500, period: "2026-12", plan: "starter", message: "Contact us to upgrade." };

  test("is null for anything that isn't a plan refusal", () => {
    expect(planRefusal({ success: false, code: "RATE_LIMITED" }, true)).toBeNull();
    expect(planRefusal(null, true)).toBeNull();
    expect(planRefusal("PLAN_LIMIT_REACHED", true)).toBeNull();
  });

  test("an AI credit refusal names the allowance and the reset, never the backend's message", () => {
    const refusal = planRefusal(credits, true);
    expect(refusal).toEqual({
      title: "AI credits used up",
      body: "Your organization has used the 500 AI credits its plan includes this month, so AI features are paused. Your allowance resets on 1 January 2027.",
      action: { href: "/settings/billing", label: "Choose a plan" },
    });
    expect(planRefusalLine(refusal!)).not.toContain("Contact us");
  });

  test("a member who can't change the plan is told to ask the Owner", () => {
    expect(planRefusal(credits, false)?.body).toMatch(/Ask your organization's Owner to upgrade\.$/);
    expect(planRefusal(credits, false)?.action.label).toBe("See plans");
  });

  test("the older proposal refusal (no limitKey, fields under details) still reads as proposals", () => {
    const refusal = planRefusal({ success: false, code: "PLAN_LIMIT_REACHED", details: { plan: "free_trial", limit: 2, created: 2 } }, true);
    expect(refusal?.title).toBe("Proposal limit reached");
    expect(refusal?.body).toBe("Your plan includes 2 proposals and your organization has used them all. Deleting a proposal doesn't free one up.");
  });

  test("seats and teams", () => {
    expect(planRefusal({ code: "PLAN_LIMIT_REACHED", limitKey: "seats", allowed: 5, used: 5, period: "lifetime" }, true)?.body)
      .toBe("Your plan includes 5 seats and all of them are in use. Remove a member or upgrade to add someone.");
    expect(planRefusal({ code: "PLAN_LIMIT_REACHED", limitKey: "teams", allowed: 1, used: 1 }, true))
      .toMatchObject({ title: "Team limit reached", body: "Your plan includes 1 team and your organization has 1." });
  });

  test("a locked feature names the feature; an unknown one still reads", () => {
    expect(planRefusal({ code: "PLAN_FEATURE_LOCKED", feature: "sendToVendors" }, true))
      .toMatchObject({ title: "Sending to vendors isn't included in your plan", body: "Choose a plan that includes it to carry on." });
    expect(planRefusal({ code: "PLAN_FEATURE_LOCKED", feature: "somethingNew" }, false))
      .toMatchObject({ title: "Not included in your plan", body: "Ask your organization's Owner to upgrade." });
  });
});

describe("planRefusalMessage", () => {
  test("a role-neutral sentence for server actions, null for other errors", () => {
    expect(planRefusalMessage({ code: "PLAN_LIMIT_REACHED", limitKey: "aiCredits", allowed: 500, used: 500, period: "2026-12" }))
      .toBe("AI credits used up. Your organization has used the 500 AI credits its plan includes this month, so AI features are paused. Your allowance resets on 1 January 2027. The Owner can upgrade on Plan & billing.");
    expect(planRefusalMessage({ code: "PLAN_FEATURE_LOCKED", feature: "assistant" }))
      .toBe("The AI Assistant isn't included in your plan. The Owner can upgrade on Plan & billing.");
    expect(planRefusalMessage({ code: "VALIDATION_ERROR" })).toBeNull();
  });
});

describe("seatNotice", () => {
  const seats = (used: number, limit: number | null, enforced = true) => billingSummaryFixture({ usage: { proposals: { used: 0, limit: 10 }, aiCredits: null, seats: { used, limit, enforced }, teams: { used: 0, limit: null } } });

  test("nothing on a plan without a seat limit, for an exempt organization, or without a summary", () => {
    expect(seatNotice(seats(3, null), 1)).toBeNull();
    expect(seatNotice(billingSummaryFixture({ exempt: true }), 1)).toBeNull();
    expect(seatNotice(null, 1)).toBeNull();
  });
  test("room left: the count, and when a seat is taken", () => {
    expect(seatNotice(seats(3, 5), 2)).toEqual({ tone: "neutral", showPlans: false, text: "3 of 5 seats used. An invitation takes a seat when it's accepted." });
  });
  test("more invited than seats left", () => {
    expect(seatNotice(seats(4, 5), 3)).toMatchObject({ tone: "warning", showPlans: true, text: "4 of 5 seats used. Only 1 seat is left, so not everyone you invite can join until a seat frees up or the plan is upgraded." });
  });
  test("while the seat check is report only, nobody is told they can't join", () => {
    expect(seatNotice(seats(5, 5, false), 1)).toEqual({ tone: "warning", showPlans: true, text: "5 of 5 seats used. Every seat on your plan is in use. Upgrade for more seats." });
    expect(seatNotice(seats(4, 5, false), 3)?.text).toBe("4 of 5 seats used. Only 1 seat is left on your plan. Upgrade for more seats.");
  });
  test("every seat in use", () => {
    expect(seatNotice(seats(5, 5), 0)?.text).toBe("5 of 5 seats used. People you invite can't join until a seat frees up or the plan is upgraded.");
  });
});
