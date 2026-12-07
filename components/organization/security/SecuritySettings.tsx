"use client";

import { Lock } from "lucide-react";
import TopHeader from "@/components/settings/TopHeaser";
import { useCallback, useEffect, useState } from "react";
import {
  getOrganizationSecurityAction,
  getTwoFactorStatusAction,
  type OrganizationSecurity,
  type TwoFactorStatus,
} from "@/app/actions/security";
import DomainsCard from "./DomainsCard";
import OrganizationSecurityCard from "./OrganizationSecurityCard";
import SingleSignOnSection from "./SingleSignOnCard";
import { securityErrorMessage } from "./securityMessages";
import TwoFactorCard from "./TwoFactorCard";
import AuditLogLink from "../audit/AuditLogLink";
import { settleAction } from "@/lib/settleAction";
import { RetryButton } from "../members/ui";

type OrgAccess = { state: "loading" } | { state: "denied" } | { state: "error"; message: string } | { state: "ok"; settings: OrganizationSecurity };

const SecuritySettings = () => {
  const [status, setStatus] = useState<TwoFactorStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [org, setOrg] = useState<OrgAccess>({ state: "loading" });
  const [startSignal, setStartSignal] = useState(0);

  const loadStatus = useCallback(async () => {
    const res = await settleAction(() => getTwoFactorStatusAction(), "Two-factor status couldn't be loaded.");
    if (res.success && res.data) {
      setStatus(res.data);
      setStatusError(null);
    } else {
      setStatusError(securityErrorMessage(res.code, "enrol", res.status));
    }
  }, []);

  const loadOrg = useCallback(async () => {
    const res = await settleAction(() => getOrganizationSecurityAction(), "Security settings couldn't be loaded.");
    if (res.success && res.data) setOrg({ state: "ok", settings: res.data });
    // organization:manage refuses everyone but Owners and Admins.
    else if (res.status === 403 || res.status === 401) setOrg({ state: "denied" });
    else setOrg({ state: "error", message: securityErrorMessage(res.code, "orgSecurity", res.status) });
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadStatus();
    void loadOrg();
  }, [loadStatus, loadOrg]);

  const refresh = () => {
    void loadStatus();
    if (org.state === "ok") void loadOrg();
  };

  return (
    <div className="space-y-6 px-6 pb-10">
      {/* The shared header gives the full page the same Settings tabs as the
          other sections; inside the dialog it renders nothing. */}
      <TopHeader />
      <div>
        <h2 className="flex items-center gap-2 text-xl font-semibold leading-none text-[#222628] md:text-[26px]">
          <Lock size={22} className="text-[#218ccb]" aria-hidden="true" />
          Security
        </h2>
        <p className="mt-2 text-[13px] font-medium text-slate-400">
          Two-factor sign-in for your account
          {org.state === "ok" ? ", your organization's security rules, verified domains and single sign-on" : ""}.
        </p>
      </div>

      {status === null && !statusError ? (
        <div className="h-40 animate-pulse rounded-md border border-[#e4e4e4] bg-white" />
      ) : (
        <TwoFactorCard status={status} loadError={statusError} startSignal={startSignal} onChanged={refresh} onRetry={loadStatus} />
      )}

      {org.state === "loading" ? <div className="h-40 animate-pulse rounded-md border border-[#e4e4e4] bg-white" /> : null}
      {org.state === "error" ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <p className="min-w-0 break-words">{org.message}</p>
          <RetryButton onRetry={loadOrg} />
        </div>
      ) : null}
      {org.state === "ok" ? (
        <>
          <AuditLogLink />
          <OrganizationSecurityCard
            settings={org.settings}
            myTwoFactorEnabled={Boolean(status?.enabled)}
            onSettingsChanged={(settings) => setOrg({ state: "ok", settings })}
            onSetUpMyTwoFactor={() => setStartSignal((n) => n + 1)}
          />
          <DomainsCard />
        </>
      ) : null}
      {org.state === "denied" ? (
        <p className="text-sm text-slate-500">
          Organization security and verified domains are managed by your organization&apos;s Owner and Admins.
        </p>
      ) : null}
      {org.state === "ok" || org.state === "denied" ? <SingleSignOnSection /> : null}
    </div>
  );
};

export default SecuritySettings;
