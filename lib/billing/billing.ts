// Plan & billing (subscriptions phase 4a). The backend owns the plan, the subscription and every
// check (GET /api/organization/billing); this module only turns its answer into what the page
// shows. There is no generated contract for the endpoint, so the answer is parsed defensively:
// anything unreadable is dropped, and an answer without a plan is "unknown" (the page then shows
// the older plan view from the entitlements).

export type BillingInterval = "month" | "year";
export const BILLING_INTERVALS: readonly BillingInterval[] = ["month", "year"];
export type BillingStatus = "none" | "active" | "past_due" | "canceled";
/** `enforced`: reaching the limit refuses the action today (false while its plan check is report
    only, and from a server that doesn't say). */
export type Meter = { used: number; limit: number | null; enforced?: boolean };
export type PlanPrice = { amountCents: number; currency: string; buyable: boolean };
export type OfferedPlan = {
  key: string;
  name: string;
  current: boolean;
  allowancePeriod: "lifetime" | "monthly";
  limits: { proposals: number | null; aiCredits: number | null; seats: number | null; teams: number | null };
  prices: Partial<Record<BillingInterval, PlanPrice>>;
};
export type BillingSummary = {
  plan: { key: string; name: string; allowancePeriod: "lifetime" | "monthly" };
  exempt: boolean;
  status: BillingStatus;
  subscription: {
    status: string;
    interval: BillingInterval | null;
    renewsAt: string | null;
    cancelsAtPeriodEnd: boolean;
    graceEndsAt: string | null;
  } | null;
  period: string | null;
  usage: { proposals: Meter; aiCredits: Meter | null; seats: Meter; teams: Meter };
  plans: OfferedPlan[];
  canManage: boolean;
  billingAvailable: boolean;
  hasBillingAccount: boolean;
};

export const PLAN_KEY = /^[a-z][a-z0-9_]{1,39}$/;
export const isBillingInterval = (value: unknown): value is BillingInterval => value === "month" || value === "year";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const count = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : null;
const text = (value: unknown, max = 120): string | null =>
  typeof value === "string" && value.trim() && value.length <= max ? value.trim() : null;
const isoDate = (value: unknown): string | null =>
  typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : null;
const period = (value: unknown) => (value === "monthly" ? "monthly" : "lifetime") as "monthly" | "lifetime";
const STATUSES: readonly BillingStatus[] = ["none", "active", "past_due", "canceled"];

const meterOf = (value: unknown): Meter | null => {
  if (!isRecord(value)) return null;
  const used = count(value.used);
  if (used === null) return null;
  return { used, limit: value.limit === null ? null : count(value.limit), enforced: value.enforced === true };
};

const limitsOf = (value: unknown): OfferedPlan["limits"] => {
  const limits = isRecord(value) ? value : {};
  return { proposals: count(limits.proposals), aiCredits: count(limits.aiCredits), seats: count(limits.seats), teams: count(limits.teams) };
};

const planOf = (value: unknown): OfferedPlan | null => {
  if (!isRecord(value)) return null;
  const key = text(value.key, 40);
  const name = text(value.name, 80);
  if (!key || !PLAN_KEY.test(key) || !name) return null;
  const prices: OfferedPlan["prices"] = {};
  const raw = isRecord(value.prices) ? value.prices : {};
  for (const interval of BILLING_INTERVALS) {
    const price = raw[interval];
    if (!isRecord(price)) continue;
    const amountCents = count(price.amountCents);
    const currency = text(price.currency, 3);
    if (amountCents === null || amountCents === 0 || !currency || !/^[a-z]{3}$/i.test(currency)) continue;
    prices[interval] = { amountCents, currency: currency.toLowerCase(), buyable: price.buyable === true };
  }
  return { key, name, current: value.current === true, allowancePeriod: period(value.allowancePeriod), limits: limitsOf(value.limits), prices };
};

export const toBillingSummary = (value: unknown): BillingSummary | null => {
  if (!isRecord(value) || !isRecord(value.plan) || !isRecord(value.usage)) return null;
  const key = text(value.plan.key, 40);
  const name = text(value.plan.name, 80);
  const proposals = meterOf(value.usage.proposals);
  const seats = meterOf(value.usage.seats);
  const teams = meterOf(value.usage.teams);
  if (!key || !name || !proposals || !seats || !teams) return null;
  const sub = isRecord(value.subscription) ? value.subscription : null;
  return {
    plan: { key, name, allowancePeriod: period(value.plan.allowancePeriod) },
    exempt: value.exempt === true,
    status: STATUSES.includes(value.status as BillingStatus) ? (value.status as BillingStatus) : "none",
    subscription: sub && text(sub.status, 40)
      ? {
        status: text(sub.status, 40) as string,
        interval: isBillingInterval(sub.interval) ? sub.interval : null,
        renewsAt: isoDate(sub.renewsAt),
        cancelsAtPeriodEnd: sub.cancelsAtPeriodEnd === true,
        graceEndsAt: isoDate(sub.graceEndsAt),
      }
      : null,
    period: typeof value.period === "string" && /^\d{4}-\d{2}$/.test(value.period) ? value.period : null,
    usage: { proposals, aiCredits: meterOf(value.usage.aiCredits), seats, teams },
    plans: (Array.isArray(value.plans) ? value.plans : []).map(planOf).filter((plan): plan is OfferedPlan => plan !== null),
    canManage: value.canManage === true,
    billingAvailable: value.billingAvailable === true,
    hasBillingAccount: value.hasBillingAccount === true,
  };
};

/** "$49" or "$49.50"; "€49" for euros. The page shows whole amounts as whole numbers. */
export const priceLabel = (price: Pick<PlanPrice, "amountCents" | "currency">): string => {
  const whole = price.amountCents % 100 === 0;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: price.currency.toUpperCase(),
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: whole ? 0 : 2,
    }).format(price.amountCents / 100);
  } catch {
    return `${(price.amountCents / 100).toFixed(whole ? 0 : 2)} ${price.currency.toUpperCase()}`;
  }
};

/** "14 January 2027", in UTC so the server and the browser agree. */
export const dateLabel = (iso: string): string =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(iso));

/** How full a meter is, 0–100; null for an unlimited one. */
export const percentOf = (meter: Meter): number | null => {
  if (meter.limit === null) return null;
  if (meter.limit === 0) return 100;
  return Math.min(100, Math.round((meter.used / meter.limit) * 100));
};

export const meterTone = (meter: Meter): "ok" | "near" | "full" => {
  const percent = percentOf(meter);
  if (percent === null) return "ok";
  if (meter.limit !== null && meter.used >= meter.limit) return "full";
  return percent >= 80 ? "near" : "ok";
};

export type StatusLine = { tone: "ok" | "warning" | "danger" | "neutral"; text: string };

/** One sentence on where the subscription stands. */
export const statusLine = (summary: BillingSummary): StatusLine | null => {
  const sub = summary.subscription;
  if (summary.exempt) return { tone: "neutral", text: "Your organization has no plan limits." };
  if (!sub) {
    const onPlan = `You're on the ${summary.plan.name.toLowerCase() === "free trial" ? "free trial" : `${summary.plan.name} plan`}.`;
    const next = summary.canManage && summary.plans.length > 0 ? " Choose a plan below to subscribe." : "";
    return summary.status === "canceled"
      ? { tone: "neutral", text: `Your subscription has ended. ${onPlan}${next}` }
      : { tone: "neutral", text: `${onPlan}${next}` };
  }
  if (summary.status === "past_due") {
    return sub.graceEndsAt
      ? { tone: "danger", text: `Your last payment failed. Update your card by ${dateLabel(sub.graceEndsAt)} to keep your plan.` }
      : { tone: "danger", text: "Your last payment failed. Update your card to keep your plan." };
  }
  if (sub.cancelsAtPeriodEnd && sub.renewsAt) {
    return { tone: "warning", text: `Your subscription ends on ${dateLabel(sub.renewsAt)}. You'll move to the free trial then.` };
  }
  if (sub.renewsAt) {
    const every = sub.interval === "year" ? "yearly" : sub.interval === "month" ? "monthly" : null;
    return { tone: "ok", text: `Renews on ${dateLabel(sub.renewsAt)}${every ? `, billed ${every}` : ""}.` };
  }
  return sub.status === "incomplete"
    ? { tone: "warning", text: "Your first payment hasn't gone through yet." }
    : { tone: "ok", text: "Your subscription is active." };
};

/** What the page says after Stripe sends the Owner back (?checkout=success or canceled). */
export const checkoutNotice = (value: unknown): StatusLine | null => {
  if (value === "success") {
    return { tone: "ok", text: "Thanks! Your payment went through. Your new plan can take a minute to appear: reload the page if it hasn't yet." };
  }
  if (value === "canceled") return { tone: "neutral", text: "Checkout was canceled. Nothing was charged." };
  return null;
};

/** Where an Owner may be sent: only Stripe's own checkout and billing pages. */
export const isStripeUrl = (value: unknown, kind: "checkout" | "portal"): value is string => {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === (kind === "checkout" ? "checkout.stripe.com" : "billing.stripe.com");
  } catch {
    return false;
  }
};

/** Fixed wording for each refusal the billing routes give; the backend's own message is never shown. */
const REFUSALS: Record<string, string> = {
  OWNER_ONLY: "Only the organization's Owner can manage billing.",
  BILLING_NOT_AVAILABLE: "Billing isn't available for this account. Contact support.",
  ALREADY_SUBSCRIBED: "Your organization already has a subscription. Change it from Manage billing.",
  INVALID_BILLING_INTERVAL: "Choose monthly or yearly billing.",
  PLAN_NOT_AVAILABLE: "That plan can't be chosen. Reload the page.",
  PRICE_NOT_AVAILABLE: "That plan can't be bought online yet. Contact us to change plans.",
  NO_BILLING_ACCOUNT: "Your organization hasn't subscribed yet.",
  BILLING_NOT_CONFIGURED: "Online billing isn't available yet. Contact us to change plans.",
  BILLING_PROVIDER_ERROR: "Billing is unavailable right now. Try again in a few minutes.",
};
export const billingRefusal = (code: unknown, status?: number): string => {
  if (typeof code === "string" && REFUSALS[code]) return REFUSALS[code];
  if (status === 403) return REFUSALS.OWNER_ONLY;
  if (status === 429) return "Too many tries in a short time. Wait a few minutes and try again.";
  return "Something went wrong. Try again.";
};
