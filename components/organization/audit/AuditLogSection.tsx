"use client";

import { useEffect, useState } from "react";
import { getAuditFilterOptionsAction, listAuditEventsAction } from "@/app/actions/auditLog";
import { listMembersAction } from "@/app/actions/organizationMembers";
import { settleAction } from "@/lib/settleAction";
import AuditLogSettings from "./AuditLogSettings";
import { auditErrorMessage, type AuditFilterOptions, type AuditPage } from "./auditLogModel";
import { InlineError, TableSkeleton } from "../members/ui";

type Loaded = {
  page: AuditPage | null;
  error: string | null;
  options: AuditFilterOptions | null;
  members: { userId: string; name: string | null; email: string | null }[];
};

// The audit log inside the settings dialog. The full page (app/(page)/settings/audit) loads the
// same three reads on the server; here they run once the panel is shown. The backend still
// decides who may read it: a 403 shows a message instead of the log.
export default function AuditLogSection() {
  const [loaded, setLoaded] = useState<Loaded | "denied" | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      const fallback = "The audit log couldn't be loaded. Try again.";
      const page = await settleAction(() => listAuditEventsAction(), fallback);
      if (!active) return;
      if (page.status === 403) {
        setLoaded("denied");
        return;
      }
      const [options, members] = await Promise.all([
        settleAction(() => getAuditFilterOptionsAction(), fallback),
        settleAction(() => listMembersAction(), fallback),
      ]);
      if (!active) return;
      setLoaded({
        page: page.success ? (page.data ?? null) : null,
        error: page.success ? null : auditErrorMessage(page, fallback),
        options: options.success ? (options.data ?? null) : null,
        members: members.success
          ? (members.data ?? []).map((member) => ({ userId: member.userId, name: member.name, email: member.email }))
          : [],
      });
    })();
    return () => {
      active = false;
    };
  }, []);

  if (loaded === null) return <TableSkeleton />;
  if (loaded === "denied") return <InlineError>Only an Owner or Admin can read the audit log.</InlineError>;
  return (
    <AuditLogSettings
      initialPage={loaded.page}
      initialError={loaded.error}
      options={loaded.options}
      members={loaded.members}
    />
  );
}
