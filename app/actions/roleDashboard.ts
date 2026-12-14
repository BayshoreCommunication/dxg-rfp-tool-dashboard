"use server";

import { loadRoleDashboard, type RoleDashboardData, type SearchParams } from "@/components/dashboard/loadRoleDashboard";

// The dashboard's data for one query string, for the browser's query cache (RoleDashboardLive).
// The same reads the server-rendered dashboard made, under the caller's own session.
export async function loadRoleDashboardAction(searchParams: SearchParams): Promise<{ success: true; data: RoleDashboardData }> {
  return { success: true, data: await loadRoleDashboard(searchParams) };
}
