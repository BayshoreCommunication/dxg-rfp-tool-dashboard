import { getBillingSummaryAction } from "@/app/actions/billing";
import { getEntitlementsAction } from "@/app/actions/entitlements";
import { customerRoleOf } from "@/components/organization/members/roleAccess";
import BillingOverview from "@/components/settings/billing/BillingOverview";
import PlanBillingSettings from "@/components/settings/billing/PlanBillingSettings";
import { getMemberIdentity } from "@/lib/server/memberIdentity";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Plan & billing" };

// Any member may read the plan. With the billing summary (subscriptions phase 4a,
// GET /api/organization/billing) the page shows usage, the plans on offer and, for the Owner,
// Stripe checkout and the Stripe portal. A server without it gets the older plan view from the
// entitlements (ORG-601), where Owners and Admins are offered to contact us; a failed read says so
// (it doesn't fall back, which would offer Admins a route the new page keeps for the Owner). Stripe sends the
// Owner back here with ?checkout=success or ?checkout=canceled.
export default async function SettingsBillingPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [summary, params] = await Promise.all([getBillingSummaryAction(), searchParams]);
  const checkout = typeof params.checkout === "string" ? params.checkout : undefined;
  if (summary.ok && summary.data) return <BillingOverview summary={summary.data} checkout={checkout} />;
  if (!summary.ok) {
    return (
      <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
        {summary.error}
      </p>
    );
  }
  const [entitlements, identity] = await Promise.all([getEntitlementsAction(), getMemberIdentity()]);
  const role = customerRoleOf(identity.roles);
  return (
    <PlanBillingSettings
      entitlements={entitlements.success ? entitlements.data ?? null : null}
      canUpgrade={role === "owner" || role === "organization_admin"}
    />
  );
}
