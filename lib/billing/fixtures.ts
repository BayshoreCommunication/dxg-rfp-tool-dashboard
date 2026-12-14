import type { BillingSummary } from "./billing";

// A Plan & billing summary as the backend answers it (GET /api/organization/billing), for tests.
export const billingSummaryFixture = (overrides: Partial<BillingSummary> = {}): BillingSummary => ({
  plan: { key: "starter", name: "Starter", allowancePeriod: "monthly" },
  exempt: false,
  status: "active",
  subscription: { status: "active", interval: "month", renewsAt: "2027-01-14T00:00:00.000Z", cancelsAtPeriodEnd: false, graceEndsAt: null },
  period: "2026-12",
  usage: {
    proposals: { used: 8, limit: 10 },
    aiCredits: { used: 120, limit: 500 },
    seats: { used: 5, limit: 5 },
    teams: { used: 1, limit: null },
  },
  plans: [
    {
      key: "starter", name: "Starter", current: true, allowancePeriod: "monthly",
      limits: { proposals: 10, aiCredits: 500, seats: 5, teams: 2 },
      prices: { month: { amountCents: 4900, currency: "usd", buyable: true }, year: { amountCents: 49000, currency: "usd", buyable: true } },
    },
    {
      key: "pro", name: "Pro", current: false, allowancePeriod: "monthly",
      limits: { proposals: null, aiCredits: 2000, seats: 20, teams: null },
      prices: { month: { amountCents: 9900, currency: "usd", buyable: true } },
    },
  ],
  canManage: true,
  billingAvailable: true,
  hasBillingAccount: true,
  ...overrides,
});
