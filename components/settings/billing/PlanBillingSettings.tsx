import { ArrowUpRight, Check, Lock } from "lucide-react";
import Link from "next/link";
import {
  LOCKED_FEATURE_COPY,
  PLAN_FEATURES,
  UPGRADE_CONTACT_HREF,
  planName,
  rfpUsageLabel,
  rfpUsageOf,
  type Entitlements,
} from "@/lib/entitlements/entitlements";
import { cn } from "@/lib/utils";

const cardClass = "rounded-[14px] border border-slate-200 bg-[#ffffff] p-5 dark:border-[#22343f] dark:bg-[#0f2230]";
// Explicit colours: app/globals.css repaints the slate and white classes in dark mode.
const titleClass = "text-base font-bold text-[#0f172a] dark:text-white";

// Plan & billing (Settings). What the organization's plan includes and how much of it is used,
// read from the entitlements (ORG-601). Plans limit proposals, not seats, and there is no
// checkout yet: RFPilot staff change plans, so "Contact us to upgrade" goes to the support desk
// and only Owners and Admins see it. A legacy organization has no plan limits.
export default function PlanBillingSettings({
  entitlements,
  canUpgrade,
}: {
  entitlements: Entitlements | null;
  canUpgrade: boolean;
}) {
  if (!entitlements) {
    return (
      <section className={cardClass} aria-labelledby="plan-title">
        <h2 id="plan-title" className={titleClass}>Plan</h2>
        <p className="mt-2 text-sm text-[#475569] dark:text-[#b8c6d1]">
          Your plan couldn&apos;t be loaded. Reload the page to try again.
        </p>
      </section>
    );
  }

  const usage = rfpUsageOf(entitlements);
  const name = entitlements.exempt ? "No plan limits" : planName(entitlements.plan);
  const percent = usage ? (usage.limit === 0 ? 100 : Math.round((usage.used / usage.limit) * 100)) : 0;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className={cardClass} aria-labelledby="plan-title">
        <div className="flex items-center justify-between gap-3">
          <h2 id="plan-title" className={titleClass}>Plan</h2>
          <span className="rounded-md bg-primary/10 px-2 py-0.5 text-xs font-bold text-brand-dark dark:text-[#7dd3fc]">
            {name}
          </span>
        </div>

        <dl className="mt-4 space-y-3 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-[#475569] dark:text-[#b8c6d1]">Proposals</dt>
            <dd className={cn("font-semibold", usage?.atLimit ? "text-rose-700" : "text-[#0f172a] dark:text-white")}>
              {usage ? rfpUsageLabel(usage) : "Unlimited"}
            </dd>
          </div>
          {usage && (
            <div
              role="progressbar"
              aria-label="Proposals used"
              aria-valuemin={0}
              aria-valuemax={usage.limit}
              aria-valuenow={usage.used}
              aria-valuetext={rfpUsageLabel(usage)}
              className="h-1.5 overflow-hidden rounded-full bg-[#eef2f6] dark:bg-[#1a3242]"
            >
              <div
                className={cn("h-full rounded-full", usage.atLimit ? "bg-rose-500" : "bg-brand-dark")}
                style={{ width: `${percent}%` }}
              />
            </div>
          )}
          {usage && (
            <p className="text-xs text-[#475569] dark:text-[#b8c6d1]">
              Every proposal your organization creates counts, and deleting one doesn&apos;t free it up.
            </p>
          )}
        </dl>

        {usage && canUpgrade && (
          <Link
            href={UPGRADE_CONTACT_HREF}
            className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-brand-dark px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#005a8a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            Contact us to upgrade <ArrowUpRight size={15} aria-hidden />
          </Link>
        )}
        {usage && !canUpgrade && (
          <p className="mt-5 text-xs text-[#475569] dark:text-[#b8c6d1]">Owners and Admins can ask to change the plan.</p>
        )}
      </section>

      <section className={cardClass} aria-labelledby="plan-features-title">
        <h2 id="plan-features-title" className={titleClass}>Included in your plan</h2>
        <ul className="mt-4 space-y-3 text-sm">
          {PLAN_FEATURES.map((feature) => {
            const included = entitlements.features[feature];
            return (
              <li key={feature} className="flex items-start gap-2.5">
                {included ? (
                  <Check size={16} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden />
                ) : (
                  <Lock size={15} className="mt-0.5 shrink-0 text-slate-400" aria-hidden />
                )}
                <span className={included ? "text-[#0f172a] dark:text-white" : "text-[#475569] dark:text-[#b8c6d1]"}>
                  {LOCKED_FEATURE_COPY[feature].name}
                  <span className="sr-only">{included ? ": included" : ": not included"}</span>
                  {!included && <span aria-hidden className="ml-1.5 text-xs">Not included</span>}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="mt-5 text-xs text-[#475569] dark:text-[#b8c6d1]">
          Plans are set up by RFPilot. There&apos;s no online billing yet, so there are no invoices or
          payment details to manage here.
        </p>
      </section>
    </div>
  );
}
