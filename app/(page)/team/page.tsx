import { getEntitlementsAction } from "@/app/actions/entitlements";
import { listInvitationsAction } from "@/app/actions/invitations";
import { listMembersAction } from "@/app/actions/organizationMembers";
import WorkspacePageHeader from "@/components/layout/WorkspacePageHeader";
import { customerRoleOf } from "@/components/organization/members/roleAccess";
import UsersSettings from "@/components/organization/members/UsersSettings";
import TeamsSettings from "@/components/organization/teams/TeamsSettings";
import TeamSummary from "@/components/team/TeamSummary";
import { getMemberIdentity } from "@/lib/server/memberIdentity";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Team & access" };

// Team & access, its own Workspace page beside Settings: a summary, the members (with invitations
// and the role guide) and the teams. The backend decides what each role may read; a figure a role
// can't read is left out of the summary.
export default async function TeamPage() {
  const [identity, members, invitations, entitlements] = await Promise.all([
    getMemberIdentity(),
    listMembersAction(),
    listInvitationsAction("pending"),
    getEntitlementsAction(),
  ]);
  const activeMembers = members.success
    ? (members.data ?? []).filter((member) => member.status === "active").length
    : null;

  return (
    <div className="settings-page mx-auto w-full max-w-6xl space-y-6">
      <WorkspacePageHeader
        page="Team"
        title="Team & access"
        description="Manage workspace members, invitations and teams, and what each person can do."
      />
      <TeamSummary
        activeMembers={activeMembers}
        pendingInvites={invitations.success ? (invitations.data ?? []).length : null}
        entitlements={entitlements.success ? entitlements.data ?? null : null}
      />
      <UsersSettings sessionRole={customerRoleOf(identity.roles)} />
      <div id="teams" className="scroll-mt-6">
        <TeamsSettings />
      </div>
    </div>
  );
}
