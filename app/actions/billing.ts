"use server";

import { billingRefusal, isBillingInterval, isStripeUrl, PLAN_KEY, toBillingSummary, type BillingSummary } from "@/lib/billing/billing";
import { orgRequest } from "./organizationApi";

// Plan & billing (subscriptions phase 4a). Every member may read the summary; starting a checkout
// and opening the Stripe portal are the Owner's (the backend checks billing:manage on both). An
// exported server action is a public endpoint: each rebuilds its request from checked values, and
// the only address handed back to the browser is Stripe's own checkout or billing page.

export type BillingActionResult<T> = { ok: true; data: T } | { ok: false; error: string; code?: string };

/** null data: this server has no billing summary yet (the page shows the plan from the entitlements). */
export async function getBillingSummaryAction(): Promise<BillingActionResult<BillingSummary | null>> {
  const result = await orgRequest("/api/organization/billing", {}, (payload) => toBillingSummary(payload.data));
  if (result.success) return { ok: true, data: result.data ?? null };
  if (result.status === 404 && !result.code) return { ok: true, data: null };
  return { ok: false, error: "Your plan couldn't be loaded. Reload the page to try again.", code: result.code };
}

const redirectFrom = async (path: string, body: Record<string, unknown> | undefined, kind: "checkout" | "portal"): Promise<BillingActionResult<string>> => {
  const result = await orgRequest(path, { method: "POST", body: body ?? {} }, (payload) => (payload.data as { url?: unknown } | undefined)?.url);
  if (!result.success) return { ok: false, error: billingRefusal(result.code, result.status), code: result.code };
  if (!isStripeUrl(result.data, kind)) return { ok: false, error: "Billing is unavailable right now. Try again in a few minutes." };
  return { ok: true, data: result.data };
};

/** The Owner subscribes: answers the Stripe Checkout page to send them to. */
export async function startCheckoutAction(input: unknown): Promise<BillingActionResult<string>> {
  const fields = typeof input === "object" && input !== null ? (input as Record<string, unknown>) : {};
  const planKey = typeof fields.planKey === "string" && PLAN_KEY.test(fields.planKey) ? fields.planKey : null;
  if (!planKey) return { ok: false, error: "That plan can't be chosen. Reload the page." };
  if (!isBillingInterval(fields.interval)) return { ok: false, error: "Choose monthly or yearly billing." };
  return redirectFrom("/api/organization/billing/checkout", { planKey, interval: fields.interval }, "checkout");
}

/** The Owner manages the subscription (plan, card, invoices, cancel) in the Stripe portal. */
export async function openBillingPortalAction(): Promise<BillingActionResult<string>> {
  return redirectFrom("/api/organization/billing/portal", undefined, "portal");
}

