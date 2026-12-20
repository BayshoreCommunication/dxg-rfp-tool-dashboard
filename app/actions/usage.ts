"use server";

import { monthsParam, toUsageReport, type UsageReport } from "@/lib/usage/usage";
import { orgRequest } from "./organizationApi";

// The organization's usage page (subscriptions phase 4b, D4). The backend lets only the Owner and
// Admins read it (usage:read) and answers 403 to anyone else; the months are checked here too, so
// the request carries only one of the page's own choices.
export type UsageActionResult =
  | { ok: true; data: UsageReport }
  | { ok: false; status?: number; error: string };

export async function getUsageAction(months?: unknown): Promise<UsageActionResult> {
  const count = monthsParam(typeof months === "number" ? String(months) : months);
  const result = await orgRequest(`/api/organization/usage?months=${count}`, {}, (payload) => toUsageReport(payload.data));
  if (result.success && result.data) return { ok: true, data: result.data };
  if (result.status === 403) return { ok: false, status: 403, error: "Only the Owner and Admins can see the organization's usage." };
  if (result.status === 429) return { ok: false, status: 429, error: "Too many tries in a short time. Wait a few minutes and reload." };
  return { ok: false, status: result.status, error: "Usage couldn't be loaded. Reload the page to try again." };
}
