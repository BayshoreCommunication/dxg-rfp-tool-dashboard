"use client";

import {
  UPGRADE_CONTACT_HREF,
  planName,
  rfpUsageLabel,
  rfpUsageOf,
  type Entitlements,
} from "@/lib/entitlements/entitlements";
import { cn } from "@/lib/utils";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

// The organization's plan, pinned above the account card. It counts proposals because that is
// what plans limit today (ORG-601: priced by RFPs created, no seat limits). Seats join the card
// when the subscription plans add them to the entitlements answer.
//
// Nothing shows while the plan is unknown or for a legacy organization with no limits.
// "Upgrade" leads to the support desk until checkout exists, and only Owners and Admins see it.
export default function SidebarPlanCard({
  entitlements,
  canUpgrade,
  collapsed,
}: {
  entitlements: Entitlements | null;
  canUpgrade: boolean;
  collapsed: boolean;
}) {
  if (!entitlements || entitlements.exempt) return null;

  const usage = rfpUsageOf(entitlements);
  const name = usage?.planName ?? planName(entitlements.plan);
  const percent = usage ? (usage.limit === 0 ? 100 : Math.round((usage.used / usage.limit) * 100)) : 0;
  const summary = usage ? `${name}: ${rfpUsageLabel(usage)}` : `${name}: unlimited proposals`;

  if (collapsed) {
    return (
      <div
        data-testid="sidebar-plan-card"
        role="note"
        aria-label={summary}
        title={summary}
        className={cn(
          "mx-auto grid h-10 w-10 place-items-center rounded-xl border text-[11px] font-black tabular-nums",
          usage?.atLimit
            ? "border-rose-200 bg-rose-50 text-rose-700"
            : "border-slate-200 bg-slate-50 text-slate-700 dark:border-[#22343f] dark:bg-[#0f2230] dark:text-slate-200",
        )}
      >
        {usage ? `${usage.used}/${usage.limit}` : "∞"}
      </div>
    );
  }

  return (
    <section
      data-testid="sidebar-plan-card"
      aria-label="Your plan"
      className="rounded-2xl border border-slate-200 bg-white p-3 shadow-[0_8px_20px_-18px_rgba(15,23,42,0.5)] dark:border-[#22343f] dark:bg-[#0f2230]"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-sm font-extrabold text-slate-900 dark:text-white">{name}</p>
        <span className="shrink-0 rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-brand-dark dark:text-[#7dd3fc]">
          Plan
        </span>
      </div>

      {usage ? (
        <>
          <p className={cn("mt-1 text-xs", usage.atLimit ? "font-semibold text-rose-700" : "text-slate-600 dark:text-slate-300")}>
            {rfpUsageLabel(usage)}
          </p>
          <div
            role="progressbar"
            aria-label="Proposals used"
            aria-valuemin={0}
            aria-valuemax={usage.limit}
            aria-valuenow={usage.used}
            aria-valuetext={rfpUsageLabel(usage)}
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-[#1a3242]"
          >
            <div
              className={cn("h-full rounded-full transition-[width]", usage.atLimit ? "bg-rose-500" : "bg-brand-dark")}
              style={{ width: `${percent}%` }}
            />
          </div>
        </>
      ) : (
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">Unlimited proposals</p>
      )}

      {usage && canUpgrade && (
        <Link
          href={UPGRADE_CONTACT_HREF}
          className="mt-2.5 inline-flex items-center gap-1 rounded-md text-xs font-bold text-brand-dark hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:text-[#7dd3fc]"
        >
          Upgrade
          <ArrowUpRight size={13} aria-hidden />
        </Link>
      )}
    </section>
  );
}
