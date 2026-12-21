"use client";

import { ArrowUpRight, Check, CreditCard } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { openBillingPortalAction, startCheckoutAction } from "@/app/actions/billing";
import {
  BILLING_INTERVALS,
  checkoutNotice,
  meterTone,
  percentOf,
  priceLabel,
  statusLine,
  type BillingInterval,
  type BillingSummary,
  type Meter,
  type OfferedPlan,
  type StatusLine,
} from "@/lib/billing/billing";
import { leaveForStripe } from "@/lib/billing/navigate";
import { UPGRADE_CONTACT_HREF } from "@/lib/entitlements/entitlements";
import { cn } from "@/lib/utils";

const cardClass = "rounded-[14px] border border-slate-200 bg-[#ffffff] p-5 dark:border-[#22343f] dark:bg-[#0f2230]";
// Explicit colours: app/globals.css repaints the slate and white classes in dark mode.
const titleClass = "text-base font-bold text-[#0f172a] dark:text-white";
const mutedClass = "text-[#475569] dark:text-[#b8c6d1]";
const primaryButton =
  "inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand-dark px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#005a8a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60";
const secondaryButton =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-semibold text-[#0f172a] transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60 dark:border-[#2c4452] dark:text-white dark:hover:bg-[#13293a]";
const TONES: Record<StatusLine["tone"], string> = {
  ok: "border-emerald-200 bg-emerald-50 text-emerald-800",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
  danger: "border-rose-200 bg-rose-50 text-rose-800",
  neutral: "border-slate-200 bg-slate-50 text-[#20304b] dark:text-[#d6e2ea]",
};

const limitText = (value: number | null, noun: string, plural: string) =>
  value === null ? `Unlimited ${plural}` : `${value.toLocaleString("en-US")} ${value === 1 ? noun : plural}`;

function UsageMeter({ label, meter, noun, plural }: { label: string; meter: Meter; noun: string; plural: string }) {
  const percent = percentOf(meter);
  const tone = meterTone(meter);
  const value = meter.limit === null
    ? `${meter.used.toLocaleString("en-US")} used, unlimited`
    : `${meter.used.toLocaleString("en-US")} of ${meter.limit.toLocaleString("en-US")} ${meter.limit === 1 ? noun : plural} used${tone === "full" ? ", limit reached" : ""}`;
  return (
    <div>
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className={mutedClass}>{label}</span>
        <span className={cn("font-semibold", tone === "full" ? "text-rose-700" : tone === "near" ? "text-amber-800" : "text-[#0f172a] dark:text-white")}>{value}</span>
      </div>
      {percent !== null && (
        <div
          role="progressbar"
          aria-label={`${label} used`}
          aria-valuemin={0}
          aria-valuemax={meter.limit ?? 0}
          aria-valuenow={Math.min(meter.used, meter.limit ?? meter.used)}
          aria-valuetext={value}
          className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#eef2f6] dark:bg-[#1a3242]"
        >
          <div
            className={cn("h-full rounded-full", tone === "full" ? "bg-rose-500" : tone === "near" ? "bg-amber-500" : "bg-brand-dark")}
            style={{ width: `${percent}%` }}
          />
        </div>
      )}
    </div>
  );
}

// Plan & billing (subscriptions phase 4a), from GET /api/organization/billing. Every member sees
// the plan, what's used of it and the plans on offer; only the Owner can subscribe (Stripe
// Checkout) or manage the subscription (the Stripe portal: plan, card, invoices, cancel). Card
// details are never entered here. A plan that can't be bought online yet leads to the support desk.
export default function BillingOverview({ summary, checkout }: { summary: BillingSummary; checkout?: string }) {
  const [interval, setBillingInterval] = useState<BillingInterval>(summary.subscription?.interval ?? "month");
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Shown once on the return from Stripe, then taken out of the address so a reload or a shared
  // link doesn't repeat it. Only the Owner pays, so only they are thanked.
  const [notice] = useState(() => (summary.canManage || checkout === "canceled" ? checkoutNotice(checkout) : null));
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (checkout) router.replace(pathname, { scroll: false });
  }, [checkout, pathname, router]);
  const status = statusLine(summary);
  const subscribed = summary.subscription !== null;
  const canPortal = summary.canManage && summary.billingAvailable && summary.hasBillingAccount;
  const yearlyOffered = summary.plans.some((plan) => plan.prices.year);
  const { usage } = summary;
  const monthlyNote = summary.plan.allowancePeriod === "monthly" && summary.period
    ? "Proposals and AI credits count this calendar month (UTC) and start again on the 1st."
    : "Proposals and AI credits count since the organization was created.";

  const go = (key: string, run: () => Promise<{ ok: true; data: string } | { ok: false; error: string }>) => {
    if (pending) return;
    setError(null);
    setBusy(key);
    startTransition(async () => {
      let result: Awaited<ReturnType<typeof run>>;
      try {
        result = await run();
      } catch {
        result = { ok: false, error: "Something went wrong. Try again." };
      }
      if (!result.ok) {
        setError(result.error);
        setBusy(null);
        return;
      }
      // Stripe's own page; the action only hands back checkout.stripe.com or billing.stripe.com.
      leaveForStripe(result.data);
    });
  };

  const choose = (plan: OfferedPlan) => go(`plan:${plan.key}`, () => startCheckoutAction({ planKey: plan.key, interval }));
  const manage = () => go("portal", () => openBillingPortalAction());

  return (
    <div className="space-y-6">
      {notice && <p role="status" className={cn("rounded-xl border px-4 py-3 text-sm", TONES[notice.tone])}>{notice.text}</p>}
      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className={cardClass} aria-labelledby="plan-title">
          <div className="flex items-center justify-between gap-3">
            <h2 id="plan-title" className={titleClass}>Plan</h2>
            <span className="rounded-md bg-primary/10 px-2 py-0.5 text-xs font-bold text-brand-dark dark:text-[#7dd3fc]">
              {summary.exempt ? "No plan limits" : summary.plan.name}
            </span>
          </div>
          {status && <p className={cn("mt-4 rounded-lg border px-3 py-2 text-sm", TONES[status.tone])}>{status.text}</p>}
          {canPortal && (
            <button type="button" className={cn(primaryButton, "mt-4")} onClick={manage} disabled={pending}>
              <CreditCard size={15} aria-hidden />
              {busy === "portal" ? "Opening…" : "Manage billing"}
            </button>
          )}
          {canPortal && (
            <p className={cn("mt-2 text-xs", mutedClass)}>Change plan, update your card, see invoices or cancel, on Stripe&apos;s secure page.</p>
          )}
          {!summary.canManage && !summary.exempt && (
            <p className={cn("mt-4 text-xs", mutedClass)}>Only the organization&apos;s Owner can change the plan or billing.</p>
          )}
        </section>

        <section className={cardClass} aria-labelledby="usage-title">
          <h2 id="usage-title" className={titleClass}>Usage</h2>
          <div className="mt-4 space-y-4">
            <UsageMeter label="Proposals" meter={usage.proposals} noun="proposal" plural="proposals" />
            {usage.aiCredits && <UsageMeter label="AI credits" meter={usage.aiCredits} noun="credit" plural="credits" />}
            <UsageMeter label="Members" meter={usage.seats} noun="member" plural="members" />
            <UsageMeter label="Teams" meter={usage.teams} noun="team" plural="teams" />
          </div>
          {!summary.exempt && <p className={cn("mt-4 text-xs", mutedClass)}>{monthlyNote} Deleting a proposal doesn&apos;t free it up.</p>}
        </section>
      </div>

      {!summary.exempt && summary.plans.length > 0 && (
        <section className={cardClass} aria-labelledby="plans-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="plans-title" className={titleClass}>Plans</h2>
            {yearlyOffered && (
              <div role="group" aria-label="Billing period" className="inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-[#2c4452]">
                {BILLING_INTERVALS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={interval === option}
                    onClick={() => setBillingInterval(option)}
                    className={cn(
                      "rounded-md px-3 py-1 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      interval === option ? "bg-brand-dark text-white" : "text-[#475569] dark:text-[#b8c6d1]",
                    )}
                  >
                    {option === "month" ? "Monthly" : "Yearly"}
                  </button>
                ))}
              </div>
            )}
          </div>
          <ul className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {summary.plans.map((plan) => {
              const price = plan.prices[interval];
              const buyable = Boolean(price?.buyable) && summary.canManage && summary.billingAvailable;
              return (
                <li key={plan.key} className={cn("flex flex-col rounded-xl border p-4", plan.current ? "border-brand-dark" : "border-slate-200 dark:border-[#22343f]")}>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-[#0f172a] dark:text-white">{plan.name}</h3>
                    {plan.current && <span className="rounded-md bg-primary/10 px-2 py-0.5 text-xs font-bold text-brand-dark dark:text-[#7dd3fc]">Current plan</span>}
                  </div>
                  <p className="mt-2 text-2xl font-black text-[#0f172a] dark:text-white">
                    {price ? priceLabel(price) : "—"}
                    {price && <span className={cn("ml-1 text-sm font-medium", mutedClass)}>{interval === "month" ? "per month" : "per year"}</span>}
                  </p>
                  {!price && <p className={cn("text-xs", mutedClass)}>Not offered {interval === "month" ? "monthly" : "yearly"}.</p>}
                  <ul className="mt-3 flex-1 space-y-1.5 text-sm">
                    {[
                      `${limitText(plan.limits.proposals, "proposal", "proposals")}${plan.allowancePeriod === "monthly" && plan.limits.proposals !== null ? " a month" : ""}`,
                      `${limitText(plan.limits.aiCredits, "AI credit", "AI credits")}${plan.allowancePeriod === "monthly" && plan.limits.aiCredits !== null ? " a month" : ""}`,
                      limitText(plan.limits.seats, "member", "members"),
                      limitText(plan.limits.teams, "team", "teams"),
                    ].map((line) => (
                      <li key={line} className="flex items-start gap-2">
                        <Check size={15} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden />
                        <span className="text-[#0f172a] dark:text-white">{line}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-4">
                    {plan.current ? null : subscribed ? (
                      canPortal ? (
                        <button type="button" className={cn(secondaryButton, "w-full")} onClick={manage} disabled={pending}>
                          Switch in Manage billing<span className="sr-only"> to {plan.name}</span>
                        </button>
                      ) : summary.canManage ? (
                        <Link href={UPGRADE_CONTACT_HREF} className={cn(secondaryButton, "w-full")}>
                          Contact us<span className="sr-only"> about {plan.name}</span> <ArrowUpRight size={15} aria-hidden />
                        </Link>
                      ) : null
                    ) : buyable ? (
                      <button type="button" className={cn(primaryButton, "w-full")} onClick={() => choose(plan)} disabled={pending}>
                        {busy === `plan:${plan.key}` ? "Opening checkout…" : `Choose ${plan.name}`}
                      </button>
                    ) : summary.canManage && price ? (
                      <Link href={UPGRADE_CONTACT_HREF} className={cn(secondaryButton, "w-full")}>
                        Contact us<span className="sr-only"> about {plan.name}</span> <ArrowUpRight size={15} aria-hidden />
                      </Link>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className={cn("mt-4 text-xs", mutedClass)}>
            Payment is taken by Stripe on its own secure page; RFPilot never sees your card.
          </p>
        </section>
      )}
    </div>
  );
}
