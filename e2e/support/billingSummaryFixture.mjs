// Local-only stand-in for the backend's Plan & billing summary (subscriptions phase 4a,
// GET /api/organization/billing) and its Owner-only Stripe routes. Synthetic data only; the Stripe
// addresses it hands back are intercepted by the spec, so nothing reaches Stripe.
//
// The organization starts subscribed to "Starter" (monthly). A spec switches it with
// POST /__e2e/billing { mode: "subscribed" | "unsubscribed" }; /__e2e/reset puts it back.

const state = { mode: "subscribed", checkouts: [] };

export const resetBillingSummary = () => {
  state.mode = "subscribed";
  state.checkouts = [];
};

const json = (response, status, body) => {
  response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  response.end(JSON.stringify(body));
};

const readJson = async (request) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
  } catch {
    return {};
  }
};

const rolesOf = (request) => {
  const token = String(request.headers.authorization || "").replace(/^Bearer\s+/i, "");
  try {
    const claims = JSON.parse(Buffer.from(token.split(".")[1] || "", "base64url").toString("utf8"));
    return Array.isArray(claims.roles) ? claims.roles : [];
  } catch {
    return [];
  }
};

const PLANS = [
  { key: "starter", name: "Starter", limits: { proposals: 10, aiCredits: 500, seats: 5, teams: 2 }, prices: { month: 4900, year: 49000 } },
  { key: "pro", name: "Pro", limits: { proposals: null, aiCredits: 2000, seats: 20, teams: null }, prices: { month: 9900, year: 99000 } },
];

const summary = (owner) => {
  const subscribed = state.mode === "subscribed";
  return {
    plan: subscribed
      ? { key: "starter", name: "Starter", allowancePeriod: "monthly" }
      : { key: "free_trial", name: "Free trial", allowancePeriod: "lifetime" },
    exempt: false,
    status: subscribed ? "active" : "none",
    subscription: subscribed
      ? { status: "active", interval: "month", renewsAt: "2027-01-14T00:00:00.000Z", cancelsAtPeriodEnd: false, graceEndsAt: null }
      : null,
    period: subscribed ? "2026-12" : null,
    usage: {
      proposals: subscribed ? { used: 8, limit: 10 } : { used: 1, limit: 2 },
      aiCredits: subscribed ? { used: 120, limit: 500 } : { used: 40, limit: 100 },
      seats: { used: 5, limit: subscribed ? 5 : 3 },
      teams: { used: 1, limit: subscribed ? 2 : 1 },
    },
    plans: PLANS.map((plan) => ({
      key: plan.key, name: plan.name, current: subscribed && plan.key === "starter", allowancePeriod: "monthly",
      limits: plan.limits,
      features: { vendorResponses: true, proposalIntelligence: true },
      prices: Object.fromEntries(Object.entries(plan.prices).map(([interval, amountCents]) => [interval, { amountCents, currency: "usd", buyable: true }])),
    })),
    canManage: owner,
    billingAvailable: true,
    hasBillingAccount: subscribed,
  };
};

export async function handleBillingSummary(request, response, url) {
  const { pathname } = url;
  if (request.method === "POST" && pathname === "/__e2e/billing") {
    const body = await readJson(request);
    if (body.mode === "subscribed" || body.mode === "unsubscribed") state.mode = body.mode;
    json(response, 200, { mode: state.mode });
    return true;
  }
  if (request.method === "GET" && pathname === "/__e2e/billing/checkouts") {
    json(response, 200, { checkouts: state.checkouts });
    return true;
  }
  if (!pathname.startsWith("/api/organization/billing")) return false;
  const owner = rolesOf(request).includes("owner");
  if (request.method === "GET" && pathname === "/api/organization/billing") {
    json(response, 200, { success: true, data: summary(owner) });
    return true;
  }
  if (request.method === "POST" && (pathname === "/api/organization/billing/checkout" || pathname === "/api/organization/billing/portal")) {
    // Like the backend: billing:manage is the Owner's alone.
    if (!owner) {
      json(response, 403, { success: false, code: "FORBIDDEN", message: "Forbidden" });
      return true;
    }
    if (pathname.endsWith("/portal")) {
      json(response, 200, { success: true, data: { url: "https://billing.stripe.com/p/session/test_e2e" } });
      return true;
    }
    state.checkouts.push(await readJson(request));
    json(response, 200, { success: true, data: { url: "https://checkout.stripe.com/c/pay/cs_test_e2e" } });
    return true;
  }
  return false;
}
