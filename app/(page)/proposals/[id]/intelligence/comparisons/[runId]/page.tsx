import { redirect } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Vendor comparison" };

export default async function ComparisonRunPage({ params }: { params: Promise<{ id: string; runId: string }> }) {
  const { id, runId } = await params;
  redirect(`/proposals/${id}/intelligence/comparisons/${runId}/overview`);
}
