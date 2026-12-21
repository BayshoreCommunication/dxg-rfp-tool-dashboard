"use client";

import { useQuery } from "@tanstack/react-query";
import { getBillingSummaryAction } from "@/app/actions/billing";
import { queryKeys } from "@/lib/queries/actionQuery";
import type { BillingSummary } from "./billing";

// Fresh for two minutes: the limit banner reads it on page changes, and this keeps a busy member
// well inside the summary's rate limit (120 reads in 15 minutes).
export const BILLING_SUMMARY_STALE_MS = 2 * 60_000;

// null when it can't be read or this server has none: the limit states then show nothing, and the
// backend still refuses what the plan doesn't allow.
const loadBillingSummary = async (): Promise<BillingSummary | null> => {
  try {
    const result = await getBillingSummaryAction();
    return result.ok ? result.data : null;
  } catch {
    return null;
  }
};

/** The Plan & billing summary, shared by the limit banner and the invite dialog's seat count. */
export const useBillingSummary = () =>
  useQuery({ queryKey: queryKeys.billingSummary, queryFn: loadBillingSummary, staleTime: BILLING_SUMMARY_STALE_MS });
