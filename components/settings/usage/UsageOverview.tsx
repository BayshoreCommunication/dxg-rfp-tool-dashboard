"use client";

import { Download, LoaderCircle } from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import {
  featureLabel,
  memberLabel,
  monthLabel,
  USAGE_MONTH_CHOICES,
  usageCsv,
  usageCsvName,
  type UsageReport,
} from "@/lib/usage/usage";
import { cn } from "@/lib/utils";

// While another period loads (the link renders the page again on the server). A route loading.tsx
// would do this too, but it makes the page stream, and a refused member then gets the not-found
// page with status 200 instead of 404.
function PeriodPending() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <>
      <LoaderCircle size={13} aria-hidden className="ml-1.5 inline-block animate-spin align-[-2px]" />
      <span role="status" className="sr-only">Loading usage…</span>
    </>
  );
}

const cardClass = "rounded-[14px] border border-slate-200 bg-[#ffffff] p-5 dark:border-[#22343f] dark:bg-[#0f2230]";
// Explicit colours: app/globals.css repaints the slate and white classes in dark mode.
const titleClass = "text-base font-bold text-[#0f172a] dark:text-white";
const mutedClass = "text-[#475569] dark:text-[#b8c6d1]";
const strongClass = "text-[#0f172a] dark:text-white";
const thClass = "px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-[#475569] dark:text-[#b8c6d1]";
const tdClass = "px-3 py-2.5 text-sm";
const numberClass = "text-right tabular-nums";
const n = (value: number) => value.toLocaleString("en-US");
const signed = (value: number) => (value > 0 ? `+${n(value)}` : n(value));

// Subscriptions phase 4b (D4): the organization's usage, for the Owner and Admins. AI credits by
// month, feature and member, proposals created by member, and RFPilot's credit corrections, as the
// plan limits count them. A CSV of the same numbers downloads from the browser; nothing new is
// fetched for it.
export default function UsageOverview({ report, months }: { report: UsageReport; months: number }) {
  const maxFeature = Math.max(1, ...report.byFeature.map((row) => row.credits));
  const download = () => {
    const blob = new Blob([usageCsv(report)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = usageCsvName(report);
    document.body.appendChild(link);
    link.click();
    link.remove();
    // Some browsers cancel the download if the address goes away in the same tick.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const range = `${monthLabel(report.months[0])} – ${monthLabel(report.months[report.months.length - 1])}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Usage period" className="inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-[#2c4452]">
          {USAGE_MONTH_CHOICES.map((choice) => (
            <Link
              key={choice}
              href={`/settings/usage?months=${choice}`}
              aria-current={choice === months ? "page" : undefined}
              scroll={false}
              className={cn(
                "rounded-md px-3 py-1 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                choice === months ? "bg-brand-dark text-white" : mutedClass,
              )}
            >
              {choice} months
              <PeriodPending />
            </Link>
          ))}
        </nav>
        <button
          type="button"
          onClick={download}
          disabled={report.lines.length === 0}
          title={report.lines.length === 0 ? "Nothing was used in this period." : undefined}
          className="disabled:opacity-60 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-semibold text-[#0f172a] transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 dark:border-[#2c4452] dark:text-white dark:hover:bg-[#13293a]"
        >
          <Download size={15} aria-hidden /> Download CSV
        </button>
      </div>

      <section className={cardClass} aria-labelledby="usage-totals-title">
        <h2 id="usage-totals-title" className={titleClass}>{range}</h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <dt className={cn("text-sm", mutedClass)}>AI credits used</dt>
            <dd className={cn("mt-1 text-2xl font-black tabular-nums", strongClass)}>{n(report.total.credits)}</dd>
          </div>
          <div>
            <dt className={cn("text-sm", mutedClass)}>Proposals created</dt>
            <dd className={cn("mt-1 text-2xl font-black tabular-nums", strongClass)}>{n(report.total.proposals)}</dd>
          </div>
          <div>
            <dt className={cn("text-sm", mutedClass)}>Credit corrections by RFPilot</dt>
            <dd className={cn("mt-1 text-2xl font-black tabular-nums", strongClass)}>{report.total.adjustedCredits ? signed(report.total.adjustedCredits) : "None"}</dd>
          </div>
        </dl>
        <p className={cn("mt-4 text-xs", mutedClass)}>
          Calendar months in UTC. AI credits are counted when a request succeeds, the same way your plan&apos;s limit counts them.
        </p>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className={cardClass} aria-labelledby="usage-months-title">
          <h2 id="usage-months-title" className={titleClass}>By month</h2>
          {/* Scrolls sideways on a narrow screen: focusable so a keyboard can scroll it too. */}
          <div className="mt-3 overflow-x-auto" tabIndex={0} role="group" aria-labelledby="usage-months-title">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#22343f]">
                  <th scope="col" className={thClass}>Month</th>
                  <th scope="col" className={cn(thClass, "text-right")}>AI credits</th>
                  <th scope="col" className={cn(thClass, "text-right")}>Proposals</th>
                  <th scope="col" className={cn(thClass, "text-right")}>Corrections</th>
                </tr>
              </thead>
              <tbody>
                {[...report.byMonth].reverse().map((row) => (
                  <tr key={row.month} className="border-b border-slate-100 last:border-0 dark:border-[#1a3242]">
                    <th scope="row" className={cn(tdClass, "text-left font-medium", strongClass)}>{monthLabel(row.month)}</th>
                    <td className={cn(tdClass, numberClass, strongClass)}>{n(row.credits)}</td>
                    <td className={cn(tdClass, numberClass, strongClass)}>{n(row.proposals)}</td>
                    <td className={cn(tdClass, numberClass, mutedClass)}>{row.adjustedCredits ? signed(row.adjustedCredits) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className={cardClass} aria-labelledby="usage-features-title">
          <h2 id="usage-features-title" className={titleClass}>AI credits by feature</h2>
          {report.byFeature.length === 0 ? (
            <p className={cn("mt-3 text-sm", mutedClass)}>No AI credits used in this period.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {report.byFeature.map((row) => (
                <li key={row.feature}>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className={strongClass}>{featureLabel(row.feature)}</span>
                    <span className={cn("font-semibold tabular-nums", strongClass)}>{n(row.credits)}</span>
                  </div>
                  <div aria-hidden className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#eef2f6] dark:bg-[#1a3242]">
                    <div className="h-full rounded-full bg-brand-dark" style={{ width: `${Math.round((row.credits / maxFeature) * 100)}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className={cardClass} aria-labelledby="usage-members-title">
        <h2 id="usage-members-title" className={titleClass}>By member</h2>
        <div className="mt-3 overflow-x-auto" tabIndex={0} role="group" aria-labelledby="usage-members-title">
          <table className="w-full min-w-[28rem]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#22343f]">
                <th scope="col" className={thClass}>Member</th>
                <th scope="col" className={cn(thClass, "text-right")}>AI credits</th>
                <th scope="col" className={cn(thClass, "text-right")}>Proposals</th>
              </tr>
            </thead>
            <tbody>
              {report.byMember.length === 0 && (
                <tr>
                  <td colSpan={3} className={cn(tdClass, mutedClass)}>No members to show.</td>
                </tr>
              )}
              {report.byMember.map((member) => (
                <tr key={member.key} className="border-b border-slate-100 last:border-0 dark:border-[#1a3242]">
                  <th scope="row" className={cn(tdClass, "text-left font-normal")}>
                    <span className={cn("block font-medium", strongClass)}>
                      {memberLabel(member)}
                      {member.former && <span className={cn("ml-2 text-xs font-normal", mutedClass)}>Former member</span>}
                    </span>
                    {member.email && member.name && <span className={cn("block break-all text-xs", mutedClass)}>{member.email}</span>}
                  </th>
                  <td className={cn(tdClass, numberClass, strongClass)}>{n(member.credits)}</td>
                  <td className={cn(tdClass, numberClass, strongClass)}>{n(member.proposals)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={cn("mt-4 text-xs", mutedClass)}>
          Usage by someone who isn&apos;t a member of this organization, or by RFPilot on its behalf, shows as &quot;Not linked to a member&quot;.
        </p>
      </section>
    </div>
  );
}
