"use client";

import WorkspacePageHeader from "@/components/layout/WorkspacePageHeader";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isSectionActive, useSettingsSections } from "./useSettingsSections";

// The title and tabs above every Settings page (app/(page)/settings/layout.tsx).
export default function SettingsTabs() {
  const pathname = usePathname() ?? "/settings";
  const sections = useSettingsSections();

  // Explicit colours: app/globals.css repaints the slate and white classes in dark mode, which
  // would override the dark: variants here.
  return (
    <header className="border-b border-slate-200 pb-5 dark:border-[#22343f]">
      <WorkspacePageHeader
        page="Settings"
        title="Workspace settings"
        description="Set your workspace's defaults, security and vendors, and see your plan."
      />
      {/* Phones wrap the tabs onto a second line rather than hiding some behind a sideways scroll. */}
      <nav
        aria-label="Settings sections"
        className="mt-4 inline-flex max-w-full flex-wrap gap-1 rounded-xl bg-[#eef2f6] p-1 dark:bg-[#0f2230]"
      >
        {sections.map((section) => {
          const active = isSectionActive(section, pathname);
          return (
            <Link
              key={section.href}
              href={section.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                active
                  ? "bg-[#ffffff] text-[#0f172a] shadow-sm dark:bg-[#1b3a4f] dark:text-white"
                  : "text-[#475569] hover:text-[#0f172a] dark:text-[#b8c6d1] dark:hover:text-white",
              )}
            >
              {section.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
