import { getEntitlementsAction } from "@/app/actions/entitlements";
import { customerRoleOf } from "@/components/organization/members/roleAccess";
import PlanBillingSettings from "@/components/settings/billing/PlanBillingSettings";
import { getMemberIdentity } from "@/lib/server/memberIdentity";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Plan & billing" };

// Any member may read the plan (GET /api/organization/entitlements); only Owners and Admins are
// offered the way to upgrade.
export default async function SettingsBillingPage() {
  const [entitlements, identity] = await Promise.all([getEntitlementsAction(), getMemberIdentity()]);
  const role = customerRoleOf(identity.roles);
  return (
    <PlanBillingSettings
      entitlements={entitlements.success ? entitlements.data ?? null : null}
      canUpgrade={role === "owner" || role === "organization_admin"}
    />
  );
}
