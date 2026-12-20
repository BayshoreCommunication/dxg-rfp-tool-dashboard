// Limit states (subscriptions phase 4c, D6: a hard stop with an upgrade prompt, never an automatic
// charge). Two things live here, both presentation only; the backend refuses whatever the
// dashboard shows:
//   - usageAlerts: the app-wide banner at 80% and 100% of the plan's proposals or AI credits, and
//     when a payment has failed (from the Plan & billing summary);
//   - planRefusal: what a blocked action says when the backend answers PLAN_LIMIT_REACHED or
//     PLAN_FEATURE_LOCKED. The backend's own message is never shown: it predates online plans.

import { dateLabel, type BillingSummary, type Meter } from "./billing";

export const BILLING_HREF = "/settings/billing";

export type LimitKey = "proposals" | "aiCredits" | "seats" | "teams";
export const LIMIT_KEYS: readonly LimitKey[] = ["proposals", "aiCredits", "seats", "teams"];
export type LockedFeature =
  | "vendorResponses"
  | "proposalIntelligence"
  | "sendToVendors"
  | "assistant"
  | "investmentGuidance"
  | "microsoftSso"
  | "support";
const LOCKED_FEATURES: readonly LockedFeature[] = [
  "vendorResponses",
  "proposalIntelligence",
  "sendToVendors",
  "assistant",
  "investmentGuidance",
  "microsoftSso",
  "support",
];

export type UpgradeAction = { href: string; label: string };
export type Tone = "warning" | "danger";

const NOUNS: Record<LimitKey, [string, string]> = {
  proposals: ["proposal", "proposals"],
  aiCredits: ["AI credit", "AI credits"],
  seats: ["seat", "seats"],
  teams: ["team", "teams"],
};
const counted = (key: LimitKey, n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? NOUNS[key][0] : NOUNS[key][1]}`;

/** "1 January 2027": the first day after a monthly period ("2026-12"), in UTC. */
export const resetDateOf = (period: string | null | undefined): string | null => {
  const match = typeof period === "string" ? /^(\d{4})-(\d{2})$/.exec(period) : null;
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return dateLabel(new Date(Date.UTC(month === 12 ? year + 1 : year, month === 12 ? 0 : month, 1)).toISOString());
};

/** Who is reading: true for the Owner (can change the plan), false for anyone else, null when the
    code showing it doesn't know (a server action's message). */
export type Reader = boolean | null;

/** What the person reading can do about it: the Owner chooses a plan; anyone else asks the Owner. */
export const upgradeAction = (canManage: Reader): UpgradeAction =>
  canManage ? { href: BILLING_HREF, label: "Choose a plan" } : { href: BILLING_HREF, label: "See plans" };
const askOwner = (canManage: Reader) =>
  canManage === true ? "" : canManage === false ? " Ask your organization's Owner to upgrade." : " The Owner can upgrade on Plan & billing.";

// ---------------------------------------------------------------------------------------------
// The app-wide banner
// ---------------------------------------------------------------------------------------------

export type UsageAlert = {
  /** Stable per alert, period and threshold: a dismissed 80% notice comes back at 100% or next month. */
  id: string;
  tone: Tone;
  /** The 80% notice and a limit that isn't enforced can be dismissed; a stop and a failed payment stay. */
  dismissible: boolean;
  text: string;
  action: UpgradeAction;
};

const meterAlert = (key: "proposals" | "aiCredits", meter: Meter | null, summary: BillingSummary): UsageAlert | null => {
  if (!meter || meter.limit === null) return null;
  // Exact, not the rounded percentage: 399 of 500 is not yet 80%.
  if (meter.limit > 0 && meter.used < meter.limit * 0.8) return null;
  const full = meter.used >= meter.limit;
  const monthly = summary.plan.allowancePeriod === "monthly";
  const reset = monthly ? resetDateOf(summary.period) : null;
  const when = monthly ? " this month" : "";
  const resets = reset ? ` It resets on ${reset}.` : "";
  // The limit is in the id: after a plan change a dismissed notice comes back for the new limit.
  const periodId = `${monthly ? summary.period ?? "month" : "lifetime"}:${meter.limit}`;
  const action = upgradeAction(summary.canManage);
  if (meter.limit === 0) {
    return {
      id: `${key}:${periodId}:none`,
      tone: meter.enforced ? "danger" : "warning",
      dismissible: !meter.enforced,
      text: `Your plan doesn't include ${key === "proposals" ? "creating proposals" : "AI features"}.${askOwner(summary.canManage)}`,
      action,
    };
  }
  if (full) {
    const usedAll = `Your organization has used all ${counted(key, meter.limit)} its plan includes${when}.`;
    // A stop is promised only when the plan check refuses the action (phase 2c switch on).
    if (!meter.enforced) {
      return {
        id: `${key}:${periodId}:100`,
        tone: "warning",
        dismissible: true,
        text: `${usedAll}${resets} Upgrade for a larger allowance.${askOwner(summary.canManage)}`,
        action,
      };
    }
    const stopped = key === "proposals"
      ? "New proposals can't be created"
      : "AI features are paused";
    return {
      id: `${key}:${periodId}:100`,
      tone: "danger",
      dismissible: false,
      text: `${usedAll} ${stopped} until you upgrade${reset ? " or the allowance resets" : ""}.${resets}${askOwner(summary.canManage)}`,
      action,
    };
  }
  return {
    id: `${key}:${periodId}:80`,
    tone: "warning",
    dismissible: true,
    text: `Your organization has used ${meter.used.toLocaleString("en-US")} of the ${counted(key, meter.limit)} its plan includes${when}.${resets}${askOwner(summary.canManage)}`,
    action,
  };
};

const paymentAlert = (summary: BillingSummary): UsageAlert | null => {
  if (summary.status !== "past_due") return null;
  const by = summary.subscription?.graceEndsAt ? ` by ${dateLabel(summary.subscription.graceEndsAt)}` : "";
  return summary.canManage
    ? {
      id: `payment:${summary.subscription?.graceEndsAt ?? "past_due"}`,
      tone: "danger",
      dismissible: false,
      text: `Your last payment failed. Update your card${by} to keep your plan.`,
      action: { href: BILLING_HREF, label: "Update your card" },
    }
    : {
      id: `payment:${summary.subscription?.graceEndsAt ?? "past_due"}`,
      tone: "danger",
      dismissible: false,
      text: `Your organization's last payment failed. Ask your Owner to update the card${by} to keep your plan.`,
      action: { href: BILLING_HREF, label: "See plan" },
    };
};

/** The banners to show, most urgent first. None for an organization without plan limits. */
export const usageAlerts = (summary: BillingSummary | null): UsageAlert[] => {
  if (!summary || summary.exempt) return [];
  const alerts = [paymentAlert(summary), meterAlert("proposals", summary.usage.proposals, summary), meterAlert("aiCredits", summary.usage.aiCredits, summary)]
    .filter((alert): alert is UsageAlert => alert !== null);
  return alerts.sort((a, b) => Number(b.tone === "danger") - Number(a.tone === "danger"));
};

// ---------------------------------------------------------------------------------------------
// A blocked action
// ---------------------------------------------------------------------------------------------

export type PlanRefusal = { title: string; body: string; action: UpgradeAction };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const count = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : null;

const FEATURE_TITLES: Record<LockedFeature, string> = {
  vendorResponses: "Vendor responses aren't included in your plan",
  proposalIntelligence: "Proposal intelligence isn't included in your plan",
  sendToVendors: "Sending to vendors isn't included in your plan",
  assistant: "The AI Assistant isn't included in your plan",
  investmentGuidance: "Investment guidance isn't included in your plan",
  microsoftSso: "Microsoft sign-in isn't included in your plan",
  support: "Support isn't included in your plan",
};

const LIMIT_TITLES: Record<LimitKey, string> = {
  proposals: "Proposal limit reached",
  aiCredits: "AI credits used up",
  seats: "No seats left",
  teams: "Team limit reached",
};

/** The refusal's fields wherever the server action put them: at the top, or under `details`. */
const fieldsOf = (value: unknown): Record<string, unknown> | null => {
  if (!isRecord(value)) return null;
  return isRecord(value.details) ? { ...value.details, ...value } : value;
};

const limitBody = (key: LimitKey, limit: number | null, used: number | null, period: string | null): string => {
  const monthly = typeof period === "string" && /^\d{4}-\d{2}$/.test(period);
  const when = monthly ? " this month" : "";
  const reset = monthly ? resetDateOf(period) : null;
  const resets = reset ? ` Your allowance resets on ${reset}.` : "";
  if (limit === null) return `Your organization has reached its plan's limit for ${NOUNS[key][1]}.${resets}`;
  switch (key) {
    case "proposals":
      return limit === 0
        ? "Your plan doesn't include creating proposals."
        : `Your plan includes ${counted(key, limit)}${when} and your organization has used ${limit === 1 ? "it" : "them all"}.${monthly ? "" : " Deleting a proposal doesn't free one up."}${resets}`;
    case "aiCredits":
      return `Your organization has used the ${counted(key, limit)} its plan includes${when}, so AI features are paused.${resets}`;
    case "seats":
      return `Your plan includes ${counted(key, limit)} and all of them are in use. Remove a member or upgrade to add someone.`;
    case "teams":
      return `Your plan includes ${counted(key, limit)} and your organization has ${used ?? limit}.`;
  }
};

/**
 * What a blocked action shows, or null when the result isn't a plan refusal. `canManage`: the
 * reader can change the plan (the Owner); anyone else is told to ask the Owner.
 */
export const planRefusal = (result: unknown, canManage: Reader): PlanRefusal | null => {
  const fields = fieldsOf(result);
  if (!fields) return null;
  const action = upgradeAction(canManage);
  if (fields.code === "PLAN_LIMIT_REACHED") {
    const key = LIMIT_KEYS.includes(fields.limitKey as LimitKey) ? (fields.limitKey as LimitKey) : "proposals";
    const limit = count(fields.allowed) ?? count(fields.limit);
    const used = count(fields.used) ?? count(fields.created);
    const period = typeof fields.period === "string" ? fields.period : null;
    return { title: LIMIT_TITLES[key], body: `${limitBody(key, limit, used, period)}${askOwner(canManage)}`, action };
  }
  if (fields.code === "PLAN_FEATURE_LOCKED") {
    const feature = LOCKED_FEATURES.includes(fields.feature as LockedFeature) ? (fields.feature as LockedFeature) : null;
    return {
      title: feature ? FEATURE_TITLES[feature] : "Not included in your plan",
      body: canManage === true
        ? "Choose a plan that includes it to carry on."
        : canManage === false ? "Ask your organization's Owner to upgrade." : "The Owner can upgrade on Plan & billing.",
      action,
    };
  }
  return null;
};

/** One sentence for places with room for a line only (a toast, a compact error). */
export const planRefusalLine = (refusal: PlanRefusal): string => `${refusal.title}. ${refusal.body}`;

/**
 * For a server action that turns a backend error into one message: the plan refusal's sentence,
 * or null for any other error (the action then uses its own wording). Role-neutral, because an
 * action's message reaches every member alike.
 */
export const planRefusalMessage = (body: unknown): string | null => {
  const refusal = planRefusal(body, null);
  return refusal ? planRefusalLine(refusal) : null;
};

// ---------------------------------------------------------------------------------------------
// Seats on the invite dialog
// ---------------------------------------------------------------------------------------------

export type SeatNotice = { tone: "neutral" | "warning"; text: string; showPlans: boolean };

/**
 * The seat line on the invite dialog, or null on a plan without a seat limit. Seats are checked
 * when an invitation is accepted, not when it is sent, so sending is never blocked here.
 */
export const seatNotice = (summary: BillingSummary | null, inviting: number): SeatNotice | null => {
  if (!summary || summary.exempt || summary.usage.seats.limit === null) return null;
  const { used, limit } = summary.usage.seats;
  const left = Math.max(0, limit - used);
  const usedLine = `${used.toLocaleString("en-US")} of ${counted("seats", limit)} used.`;
  // While the seat check is report only, people can still join: say so plainly, no stop.
  if (!summary.usage.seats.enforced) {
    return left === 0 || inviting > left
      ? { tone: "warning", showPlans: true, text: `${usedLine} ${left === 0 ? "Every seat on your plan is in use." : `Only ${counted("seats", left)} ${left === 1 ? "is" : "are"} left on your plan.`} Upgrade for more seats.` }
      : { tone: "neutral", showPlans: false, text: `${usedLine} An invitation takes a seat when it's accepted.` };
  }
  if (left === 0) {
    return { tone: "warning", showPlans: true, text: `${usedLine} People you invite can't join until a seat frees up or the plan is upgraded.` };
  }
  if (inviting > left) {
    return {
      tone: "warning",
      showPlans: true,
      text: `${usedLine} Only ${counted("seats", left)} ${left === 1 ? "is" : "are"} left, so not everyone you invite can join until a seat frees up or the plan is upgraded.`,
    };
  }
  return { tone: "neutral", showPlans: false, text: `${usedLine} An invitation takes a seat when it's accepted.` };
};
