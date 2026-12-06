"use client";
import { PenSquare, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

// The /email overview passes showCompose; the composer page itself reuses this header without it.
const TopHeader = ({ showCompose = false }: { showCompose?: boolean }) => {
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

  return (
    <div className="relative">
      {/* Ambient glow behind header */}
      <div className="absolute -inset-4 bg-gradient-to-r from-[#218ccb]/5 via-[#0ea5e9]/3 to-[#2563eb]/5 rounded-3xl blur-2xl pointer-events-none" />

      <div className="relative flex flex-col gap-4 px-1 sm:flex-row sm:items-center sm:px-2 lg:px-5">
        {/* Left: Title block */}
        <div className="flex flex-col gap-1">
          {/* Pill badge */}
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-widest uppercase text-[#218ccb] mb-1">
            <Sparkles size={10} className="fill-[#218ccb]" />
            Overview
          </span>

          <h1 className="text-[26px] font-black leading-[1.05] tracking-tight sm:text-[30px]">
            <span className="bg-gradient-to-r from-slate-900 via-slate-700 to-slate-900 bg-clip-text text-transparent">
              Email Templates & Reminders
            </span>
          </h1>

          <p className="mt-1 flex min-h-5 items-center gap-2 text-xs font-medium text-slate-400 sm:text-[13px]">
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

        {showCompose && (
          <Link
            href="/email/send-email"
            className="inline-flex min-h-10 items-center gap-2 self-start rounded-xl bg-[#218ccb] px-4 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-[#1b78ae] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#218ccb]/40 sm:ml-auto sm:self-center"
          >
            <PenSquare size={14} aria-hidden="true" />
            Compose email
          </Link>
        )}
      </div>
    </div>
  );
};

export default TopHeader;
