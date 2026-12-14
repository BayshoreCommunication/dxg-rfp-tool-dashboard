"use client";

import Link from "next/link";
import { getEntitlementsAction } from "@/app/actions/entitlements";
import { listInvitationsAction } from "@/app/actions/invitations";
import { listMembersAction } from "@/app/actions/organizationMembers";
import type { Invitation, OrgMember } from "@/components/organization/members/types";
import { useOrgAccess } from "@/components/organization/members/useOrgAccess";
import { planName, rfpUsageLabel, rfpUsageOf, type Entitlements } from "@/lib/entitlements/entitlements";
import { queryKeys, useActionQuery } from "@/lib/queries/actionQuery";

type Figure = { label: string; value: string; note?: string; href?: string };

// The figures at the top of the Team page. Plans don't limit seats (ORG-601: priced by proposals),
// so this counts members and invitations without a cap.
export function teamFigures({
  activeMembers,
  pendingInvites,
  entitlements,
}: {
  activeMembers: number | null;
  pendingInvites: number | null;
  entitlements: Entitlements | null;
}): Figure[] {
  const figures: Figure[] = [];
  if (activeMembers !== null) figures.push({ label: "Active members", value: String(activeMembers) });
  if (pendingInvites !== null) figures.push({ label: "Pending invitations", value: String(pendingInvites) });
  if (entitlements && !entitlements.exempt) {
    const usage = rfpUsageOf(entitlements);
    figures.push({
      label: "Plan",
      value: planName(entitlements.plan),
      note: usage ? rfpUsageLabel(usage) : "Unlimited proposals",
      href: "/settings/billing",
    });
  }
  return figures;
}

export function TeamSummaryView({ figures }: { figures: Figure[] }) {
  if (figures.length === 0) return null;
  return (
    <section
      aria-label="Team summary"
      className="grid gap-4 rounded-[14px] border border-[#e2e8f0] bg-[#ffffff] p-5 sm:grid-cols-3 dark:border-[#22343f] dark:bg-[#0f2230]"
    >
      {figures.map((figure) => (
        <div key={figure.label}>
          <p className="text-xs font-medium text-[#475569] dark:text-[#b8c6d1]">{figure.label}</p>
          <p className="mt-1 text-lg font-extrabold text-[#0f172a] dark:text-white">{figure.value}</p>
          {figure.note &&
            (figure.href ? (
              <Link href={figure.href} className="text-xs text-[#0069a0] hover:underline dark:text-[#7dd3fc]">
                {figure.note}
              </Link>
            ) : (
              <p className="text-xs text-[#475569] dark:text-[#b8c6d1]">{figure.note}</p>
            ))}
        </div>
      ))}
    </section>
  );
}

// Reads the same cached members and invitations as the Users section below it, so the Team page
// asks the backend once for each. Planners and Viewers can't read either list; those figures are
// left out for them.
export default function TeamSummary() {
  const { access } = useOrgAccess();
  const admin = Boolean(access?.canManageMembers);
  const members = useActionQuery<OrgMember[]>(queryKeys.members, () => listMembersAction(), "Members couldn't be loaded.", {
    enabled: admin,
  });
  const invitations = useActionQuery<Invitation[]>(
    queryKeys.pendingInvitations,
    () => listInvitationsAction("pending"),
    "Pending invitations couldn't be loaded.",
    { enabled: admin },
  );
  const entitlements = useActionQuery<Entitlements | null>(queryKeys.entitlements, () => getEntitlementsAction(), "Your plan couldn't be loaded.");

  const figures = teamFigures({
    activeMembers: admin && members.data ? members.data.filter((member) => member.status === "active").length : null,
    pendingInvites: admin && invitations.data ? invitations.data.length : null,
    entitlements: entitlements.data ?? null,
  });
  return <TeamSummaryView figures={figures} />;
}
