"use client";

import type { ProposalCounts } from "@/app/actions/proposals";
import { Search, SlidersHorizontal } from "lucide-react";
import { useState } from "react";

export type ProposalFilterType = "all" | "draft" | "live" | "favorite" | "expired" | "archive" | "saved";

const TAB_CONFIG: Array<{
  key: ProposalFilterType;
  label: string;
  activeClass: string;
  badgeClass: string;
}> = [
  {
    key: "all",
    label: "ALL",
    activeClass: "bg-slate-800 text-white border-transparent shadow-md",
    badgeClass: "bg-white/20 text-white",
  },
  {
    key: "draft",
    label: "DRAFT",
    activeClass: "bg-amber-500 text-white border-transparent shadow-md shadow-amber-200",
    badgeClass: "bg-white/25 text-white",
  },
  {
    key: "live",
    label: "LIVE",
    activeClass: "bg-emerald-500 text-white border-transparent shadow-md shadow-emerald-200",
    badgeClass: "bg-white/25 text-white",
  },
  {
    key: "favorite",
    label: "FAVORITE",
    activeClass: "bg-rose-500 text-white border-transparent shadow-md shadow-rose-200",
    badgeClass: "bg-white/25 text-white",
  },
  {
    key: "expired",
    label: "EXPIRED",
    activeClass: "bg-red-600 text-white border-transparent shadow-md shadow-red-200",
    badgeClass: "bg-white/25 text-white",
  },
  {
    key: "archive",
    label: "ARCHIVE",
    activeClass: "bg-slate-500 text-white border-transparent shadow-md shadow-slate-200",
    badgeClass: "bg-white/25 text-white",
  },
  {
    key: "saved",
    label: "SAVED",
    activeClass: "bg-violet-500 text-white border-transparent shadow-md shadow-violet-200",
    badgeClass: "bg-white/25 text-white",
  },
];

type ProposalFiltersProps = {
  searchValue: string;
  onSearchChange: (value: string) => void;
  activeFilter: ProposalFilterType;
  onFilterChange: (filter: ProposalFilterType) => void;
  counts: ProposalCounts | null;
};

export default function ProposalFilters({
  searchValue,
  onSearchChange,
  activeFilter,
  onFilterChange,
  counts,
}: ProposalFiltersProps) {
  const [filtersOpen, setFiltersOpen] = useState(true);

  return (
    <div className="w-full space-y-5 px-1 py-2 sm:px-2 sm:py-4 lg:px-6">
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1 group">
          <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none">
            <Search
              size={18}
              className="text-slate-400 group-focus-within:text-[#218ccb] transition-colors duration-200"
            />
          </div>
          <input
            type="text"
            value={searchValue}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search proposals by name, client, or ID..."
            className="w-full h-12 pl-11 pr-5 bg-white border border-slate-200 rounded-xl shadow-sm text-[13px] text-slate-700 placeholder:text-slate-400 outline-none focus:ring-4 focus:ring-[#218ccb]/10 focus:border-[#218ccb] transition-all"
          />
        </div>

        <button
          type="button"
          aria-controls="proposal-status-filters"
          aria-expanded={filtersOpen}
          onClick={() => setFiltersOpen((open) => !open)}
          className="flex items-center justify-center gap-2 h-12 px-5 bg-white border border-slate-200 rounded-xl text-slate-600 text-[13px] font-bold shadow-sm hover:bg-slate-50 hover:text-[#218ccb] hover:border-[#218ccb]/30 transition-all duration-200 shrink-0"
        >
          <SlidersHorizontal size={16} />
          Filters
        </button>
      </div>

      <div
        id="proposal-status-filters"
        className={`${filtersOpen ? "flex" : "hidden"} -mb-2 items-center gap-2 overflow-x-auto pb-2`}
      >
        {TAB_CONFIG.map((tab) => {
          const isActive = activeFilter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => onFilterChange(tab.key)}
              className={`flex flex-shrink-0 items-center justify-center gap-2 px-4 py-2 rounded-lg text-[11px] font-black tracking-widest uppercase transition-all duration-200 ${
                isActive
                  ? tab.activeClass
                  : "bg-white text-slate-500 border border-slate-200 hover:bg-slate-50 hover:text-slate-700"
              }`}
            >
              {tab.label}
              <span
                className={`flex items-center justify-center px-1.5 py-0.5 rounded-md text-[10px] ${
                  isActive ? tab.badgeClass : "bg-slate-100 text-slate-500"
                }`}
              >
                {counts ? counts[tab.key] : <span aria-label="Loading count">–</span>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
