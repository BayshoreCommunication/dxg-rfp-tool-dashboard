"use client";

// The plan's limit states across the app (subscriptions phase 4c, D6): a notice at 80% and at 100%
// of the plan's proposals or AI credits, and when a payment has failed. It reads the same summary
// as Plan & billing (any member may read it) and shows nothing when that can't be read: the
// backend refuses what the plan doesn't allow whatever this shows.

import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { BILLING_HREF, usageAlerts, type UsageAlert } from "@/lib/billing/limits";
import { useBillingSummary } from "@/lib/billing/useBillingSummary";
import { queryKeys } from "@/lib/queries/actionQuery";
import { cn } from "@/lib/utils";

export const DISMISSED_KEY = "rfpilot.usageAlerts.dismissed";
const MAX_DISMISSED = 20;

// The dismissed notices live in localStorage, read as an external store: null on the server and in
// the first render, so nothing flashes before the browser's list is known.
const CHANGED = "rfpilot:usage-alerts-dismissed";
const subscribe = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGED, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGED, onChange);
  };
};
const rawDismissed = (): string => {
  try {
    return window.localStorage.getItem(DISMISSED_KEY) ?? "[]";
  } catch {
    return "[]";
  }
};
const parseDismissed = (raw: string): string[] => {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string").slice(-MAX_DISMISSED) : [];
  } catch {
    return [];
  }
};

// Dark mode comes from the amber and rose repaints in app/globals.css (unlayered, so they win over
// any dark: class here); only the hover backgrounds, which it doesn't repaint, are set.
const TONES: Record<UsageAlert["tone"], { box: string; icon: string; link: string; close: string }> = {
  warning: {
    box: "border-amber-200 bg-amber-50 text-amber-950",
    icon: "text-amber-600",
    link: "text-amber-950 decoration-amber-400 hover:decoration-amber-700",
    close: "text-amber-700 hover:bg-amber-100 hover:text-amber-950 dark:hover:bg-[#3a2f14]",
  },
  danger: {
    box: "border-rose-200 bg-rose-50 text-rose-950",
    icon: "text-rose-600",
    link: "text-rose-950 decoration-rose-400 hover:decoration-rose-700",
    close: "text-rose-700 hover:bg-rose-100 dark:hover:bg-[#3b1a20]",
  },
};

export default function UsageBanner({ className }: { className?: string }) {
  const pathname = usePathname();
  const client = useQueryClient();
  const query = useBillingSummary();
  const raw = useSyncExternalStore(subscribe, rawDismissed, () => null);
  const dismissed = useMemo(() => (raw === null ? null : parseDismissed(raw)), [raw]);
  // A page change reads the summary again once it is stale, so a limit reached on one page shows on the next.
  useEffect(() => {
    void client.refetchQueries({ queryKey: queryKeys.billingSummary, stale: true, type: "active" });
  }, [client, pathname]);

  const dismiss = useCallback((id: string, from: HTMLElement) => {
    // The button goes away with its notice: put focus on the page, not on <body>.
    const main = from.closest("main");
    const next = [...parseDismissed(rawDismissed()).filter((value) => value !== id), id].slice(-MAX_DISMISSED);
    try {
      window.localStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
    } catch {
      // Storage refused (private mode): the notice comes back on the next read.
    }
    window.dispatchEvent(new Event(CHANGED));
    if (main) {
      if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1");
      main.focus({ preventScroll: true });
    }
  }, []);

  // Plan & billing shows the same facts in full.
  if (dismissed === null || pathname === BILLING_HREF) return null;
  const alerts = usageAlerts(query.data ?? null).filter((alert) => !alert.dismissible || !dismissed.includes(alert.id));
  if (alerts.length === 0) return null;

  return (
    <section aria-label="Plan usage" data-testid="usage-banner" className={cn("mb-4 space-y-2", className)}>
      {alerts.map((alert) => {
        const tone = TONES[alert.tone];
        return (
          <div
            key={alert.id}
            // A standing state, not news: status, so a screen reader isn't interrupted on every page.
            role="status"
            data-alert={alert.id}
            className={cn("flex items-start gap-3 rounded-xl border px-4 py-3 text-sm leading-6", tone.box)}
          >
            <AlertTriangle size={17} aria-hidden className={cn("mt-1 shrink-0", tone.icon)} />
            <p className="min-w-0 flex-1">
              {alert.text}{" "}
              <Link
                href={alert.action.href}
                className={cn("inline-flex items-center gap-1 whitespace-nowrap font-semibold underline underline-offset-2", tone.link)}
              >
                {alert.action.label}
                <ArrowRight size={14} aria-hidden />
              </Link>
            </p>
            {alert.dismissible && (
              <button
                type="button"
                onClick={(event) => dismiss(alert.id, event.currentTarget)}
                aria-label="Dismiss this notice"
                className={cn("-mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500", tone.close)}
              >
                <X size={15} aria-hidden />
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}
