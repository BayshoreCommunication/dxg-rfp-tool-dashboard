"use client";

import { useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useCallback } from "react";
import { orgErrorMessage } from "@/components/organization/members/errorMessages";
import { settleAction } from "@/lib/settleAction";

type ActionResult<T> = {
  success: boolean;
  data?: T | null;
  message?: string;
  code?: string;
  status?: number;
  details?: Record<string, unknown>;
};

// A failed read, carrying the message the section shows and the original result for code checks.
export class ActionQueryError extends Error {
  constructor(
    message: string,
    readonly result: ActionResult<unknown>,
  ) {
    super(message);
  }
}

// Runs a server action read for React Query: resolves to its data, or throws ActionQueryError with
// the same message the section showed before, so a failure is never cached as data.
export const runActionQuery = async <T>(
  action: () => Promise<ActionResult<T>>,
  fallback: string,
  messageFor: (result: ActionResult<unknown>) => string = (result) => orgErrorMessage(result, fallback),
): Promise<T> => {
  const result = await settleAction(action, fallback);
  if (!result.success) throw new ActionQueryError(messageFor(result), result);
  return (result.data ?? null) as T;
};

// A section's server-action read, cached by key. `data` is the last loaded value (shown at once on
// a revisit); `refresh` reads again and resolves to the new value; `setData` writes a value an
// action returned straight into the cache.
export function useActionQuery<T>(
  key: QueryKey,
  action: () => Promise<ActionResult<T>>,
  fallback: string,
  // messageFor turns a failed result into the section's own wording (default: orgErrorMessage).
  options: { enabled?: boolean; messageFor?: (result: ActionResult<unknown>) => string } = {},
) {
  const client = useQueryClient();
  const query = useQuery<T, ActionQueryError>({
    queryKey: key,
    queryFn: () => runActionQuery(action, fallback, options.messageFor),
    enabled: options.enabled ?? true,
  });
  const keyString = JSON.stringify(key);
  const refresh = useCallback(async (): Promise<T | undefined> => {
    const parsed = JSON.parse(keyString) as QueryKey;
    await client.invalidateQueries({ queryKey: parsed, exact: true });
    return client.getQueryData<T>(parsed);
  }, [client, keyString]);
  const setData = useCallback(
    (next: T | ((previous: T | undefined) => T)) => client.setQueryData<T>(JSON.parse(keyString) as QueryKey, next as never),
    [client, keyString],
  );
  return {
    data: query.data,
    // A failed refresh keeps showing the last good data; the error only replaces the section when
    // there is nothing to show.
    error: query.error && query.data === undefined ? query.error.message : null,
    loading: query.isPending && (options.enabled ?? true),
    refresh,
    setData,
    query,
  };
}

// Every cache key in one place, so a save on one page refreshes what other pages show.
export const queryKeys = {
  orgAccess: ["org", "access"] as const,
  members: ["org", "members"] as const,
  teams: ["org", "teams"] as const,
  pendingInvitations: ["org", "invitations", "pending"] as const,
  entitlements: ["org", "entitlements"] as const,
  // The Plan & billing summary: the limit banners (phase 4c) and the invite dialog's seat count.
  billingSummary: ["org", "billing", "summary"] as const,
  settings: ["settings", "general"] as const,
  organizationProfile: ["settings", "organization"] as const,
  twoFactor: ["security", "two-factor"] as const,
  organizationSecurity: ["security", "organization"] as const,
  securityMembers: ["security", "members"] as const,
  domains: ["security", "domains"] as const,
  // First page of the default (unfiltered, active) list, so a revisit shows it at once.
  vendorList: ["settings", "vendors", "first-page"] as const,
  vendorCategories: ["settings", "vendors", "categories"] as const,
  templateList: ["settings", "templates", "first-page"] as const,
  // The dashboard for one query string (the params are appended to the key).
  dashboard: ["dashboard"] as const,
  // First page of the unfiltered Proposals list, and its filter counts.
  proposalList: ["proposals", "first-page"] as const,
  proposalCounts: ["proposals", "counts"] as const,
};
