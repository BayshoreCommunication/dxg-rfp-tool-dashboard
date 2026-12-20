"use client";

import { getProposalCountsAction } from "@/app/actions/proposals";
import type { ProposalCounts } from "@/app/actions/proposals";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { queryKeys } from "@/lib/queries/actionQuery";
import ProposalFilters from "./ProposalFilters";
import type { ProposalFilterType } from "./ProposalFilters";
import ProposalsTableList from "./ProposalTableList";
import TopHeader from "./TopHeader";
import type { RfpUsage } from "@/lib/entitlements/entitlements";

const ProposalsDetials = ({ canCreate = true, rfpUsage = null }: { canCreate?: boolean; rfpUsage?: RfpUsage | null }) => {
  const [searchValue, setSearchValue] = useState("");
  const [activeFilter, setActiveFilter] = useState<ProposalFilterType>("all");
  // null until the first answer, so the pills never claim "0" while cards show.
  // A revisit starts from the cached counts for the unsearched list, then reads them again.
  const queryClient = useQueryClient();
  const [counts, setCounts] = useState<ProposalCounts | null>(() => queryClient.getQueryData<ProposalCounts>(queryKeys.proposalCounts) ?? null);
  const [countsTick, setCountsTick] = useState(0);
  const lastSearch = useRef<string | null>(null);

  const refreshCounts = useCallback(() => {
    setCountsTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let mounted = true;
    // Typing is debounced; a refresh after archive or delete is not.
    const searchChanged = lastSearch.current !== null && lastSearch.current !== searchValue;
    lastSearch.current = searchValue;
    const timer = setTimeout(async () => {
      const res = await getProposalCountsAction(searchValue).catch(() => null);
      if (mounted && res?.success) {
        setCounts(res.counts);
        if (searchValue === "") queryClient.setQueryData(queryKeys.proposalCounts, res.counts);
      }
    }, searchChanged ? 300 : 0);

    return () => {
      mounted = false;
      clearTimeout(timer);
    };
  }, [searchValue, countsTick, queryClient]);

  return (
    <div className="space-y-5 pb-4 sm:space-y-8 sm:pb-6">
      <TopHeader canCreate={canCreate} rfpUsage={rfpUsage} />

      <ProposalFilters
        searchValue={searchValue}
        onSearchChange={setSearchValue}
        activeFilter={activeFilter}
        onFilterChange={setActiveFilter}
        counts={counts}
      />

      <ProposalsTableList
        searchValue={searchValue}
        activeFilter={activeFilter}
        onRefreshCounts={refreshCounts}
        rfpUsage={rfpUsage}
        readOnly={!canCreate}
      />
    </div>
  );
};

export default ProposalsDetials;
