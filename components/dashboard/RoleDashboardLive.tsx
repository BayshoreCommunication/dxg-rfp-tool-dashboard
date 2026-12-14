"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { loadRoleDashboardAction } from "@/app/actions/roleDashboard";
import { InlineError } from "@/components/organization/members/ui";
import { queryKeys } from "@/lib/queries/actionQuery";
import RoleDashboardContent from "./RoleDashboardContent";
import { parseDashboardState } from "./rfpDashboardModel";
import type { SearchParams } from "./loadRoleDashboard";

// The dashboard through the browser's query cache. Coming back shows the last dashboard for the
// same query string at once and reads it again straight away (proposals change often, so it is
// never treated as fresh). A filter or page change keeps the current list on screen while the
// next one loads, as the old Suspense boundary did.
export default function RoleDashboardLive({
  searchParams,
  loading,
  domainPrompt,
}: {
  searchParams: SearchParams;
  loading: ReactNode;
  domainPrompt: ReactNode;
}) {
  const query = useQuery({
    queryKey: [...queryKeys.dashboard, searchParams],
    queryFn: async () => (await loadRoleDashboardAction(searchParams)).data,
    placeholderData: keepPreviousData,
    staleTime: 0,
  });

  if (query.data) {
    // While the next query string loads, the previous dashboard stays on screen, but the filters,
    // tabs and chips already follow the address: the search box and the chips never jump back to
    // the old values (the box would otherwise drop what is being typed).
    const data = query.isPlaceholderData
      ? { ...query.data, view: { ...query.data.view, state: parseDashboardState(searchParams, query.data.view.role) } }
      : query.data;
    return <RoleDashboardContent data={data} domainPrompt={data.signedOut ? null : domainPrompt} />;
  }
  if (query.isError) {
    return (
      <div className="mx-auto w-full max-w-[1800px] pt-6">
        <InlineError onRetry={() => void query.refetch()}>The dashboard couldn&apos;t be loaded. Try again.</InlineError>
      </div>
    );
  }
  return loading;
}
