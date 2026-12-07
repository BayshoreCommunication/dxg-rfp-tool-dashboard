"use client";
import { Sparkles } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useInSettingsModal } from "./SettingsModalContext";
import { useSettingsSections } from "./useSettingsSections";

const TopHeader = () => {
  const pathname = usePathname();
  const inModal = useInSettingsModal();
  const sections = useSettingsSections();
  const [currentTime, setCurrentTime] = useState<Date | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // Hydration guard: date/time text must be initialized on the client.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
    setCurrentTime(new Date());
    const timer = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  const formattedDate = currentTime
    ? currentTime.toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
      })
    : "";

  const greeting = () => {
    if (!currentTime) return "Welcome back";
    const h = currentTime.getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  };

  // The settings modal has its own section list and title.
  if (inModal) return null;

  return (
    <div className="relative">
      {/* Ambient glow behind header */}
      <div className="absolute -inset-4 bg-gradient-to-r from-[#218ccb]/5 via-[#0ea5e9]/3 to-[#2563eb]/5 rounded-3xl blur-2xl pointer-events-none" />

      <div className="relative flex items-center justify-between">
        {/* Left: Title block */}
        <div className="flex flex-col gap-1">
          {/* Pill badge */}
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-widest uppercase text-[#218ccb] mb-1">
            <Sparkles size={10} className="fill-[#218ccb]" />
            Overview
          </span>

          <h1 className="text-[30px] font-black tracking-tight leading-none">
            <span className="bg-gradient-to-r from-slate-900 via-slate-700 to-slate-900 bg-clip-text text-transparent">
              Settings
            </span>
          </h1>

          <p className="mt-1 text-[13px] text-slate-400 font-medium flex items-center gap-2 min-h-[20px]">
            {mounted && (
              <>
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                {greeting()}
                {formattedDate ? ` · ${formattedDate}` : ""}
              </>
            )}
            {!mounted && <span className="opacity-0">Loading date...</span>}
          </p>
        </div>
      </div>

      {/* Phones wrap the six sections onto two lines; a sideways scroll hid Templates and cut
          Vendors in half with nothing to show there was more. */}
      <nav aria-label="Settings sections" className="relative mt-5 flex flex-wrap gap-x-1 border-b border-[#e4e4e4] sm:flex-nowrap sm:overflow-x-auto">
        {sections.map((link) => {
          const active = (pathname ?? "/settings") === link.href;
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-[13px] font-semibold transition-colors ${active ? "border-[#218ccb] text-[#218ccb]" : "border-transparent text-slate-500 hover:text-slate-800"}`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
};

export default TopHeader;
