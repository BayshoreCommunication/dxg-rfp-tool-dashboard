"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";

// How long data a page loaded counts as fresh. A revisit inside this window shows it without a
// request; after it, the page still shows it at once and refreshes it in the background.
export const QUERY_STALE_MS = 30_000;
// How long data no page is showing stays in memory before it is dropped.
export const QUERY_GC_MS = 5 * 60_000;

export const makeQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: QUERY_STALE_MS,
        gcTime: QUERY_GC_MS,
        // The backend's own errors (403, a rate limit) are answers, not glitches; the sections show them.
        retry: false,
        refetchOnWindowFocus: false,
      },
    },
  });

// One cache per signed-in member: the layout keys this by user id, so signing in as someone else
// starts empty and nothing from the previous member's organization is ever shown.
export default function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(makeQueryClient);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
