import { notFound } from "next/navigation";
import { getUsageAction } from "@/app/actions/usage";
import UsageOverview from "@/components/settings/usage/UsageOverview";
import { monthsParam } from "@/lib/usage/usage";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Usage" };

// Subscriptions phase 4b (D4). Only the Owner and Admins read the organization's usage. The backend
// is the judge: it answers 403 to every other role, and for them this page does not exist.
export default async function SettingsUsagePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const months = monthsParam(typeof params.months === "string" ? params.months : undefined);
  const result = await getUsageAction(months);
  if (!result.ok && result.status === 403) notFound();
  if (!result.ok) {
    return (
      <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
        {result.error}
      </p>
    );
  }
  return <UsageOverview report={result.data} months={months} />;
}
