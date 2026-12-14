"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { getOrganizationAccessAction } from "@/app/actions/organizationMembers";
import { queryKeys, useActionQuery } from "@/lib/queries/actionQuery";
import type { OrgAccess } from "./types";

// The signed-in user's organization role, cached for every section that asks; reload() after an
// ownership transfer changes it.
export const useOrgAccess = () => {
  const client = useQueryClient();
  const { data, error } = useActionQuery<OrgAccess>(
    queryKeys.orgAccess,
    () => getOrganizationAccessAction(),
    "We couldn't load your organization. Try again.",
  );
  // Resetting drops the cached role, so the screen goes back to its loading state while it reads again.
  const reload = useCallback(() => {
    void client.resetQueries({ queryKey: queryKeys.orgAccess, exact: true });
  }, [client]);
  return { access: data ?? null, error, reload };
};
