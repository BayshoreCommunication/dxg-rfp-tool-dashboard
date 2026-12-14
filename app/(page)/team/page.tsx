import WorkspacePageHeader from "@/components/layout/WorkspacePageHeader";
import { customerRoleOf } from "@/components/organization/members/roleAccess";
import UsersSettings from "@/components/organization/members/UsersSettings";
import TeamsSettings from "@/components/organization/teams/TeamsSettings";
import TeamSummary from "@/components/team/TeamSummary";
import { getMemberIdentity } from "@/lib/server/memberIdentity";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Team & access" };

// Team & access, its own Workspace page beside Settings: a summary, the members (with invitations
// and the role guide) and the teams. The lists load in the browser through the shared query cache,
// so a revisit shows the last data at once and refreshes it in the background.
export default async function TeamPage() {
  const identity = await getMemberIdentity();

  return (
    <div className="settings-page mx-auto w-full max-w-6xl space-y-6">
      <WorkspacePageHeader
        page="Team"
        title="Team & access"
        description="Manage workspace members, invitations and teams, and what each person can do."
      />
      <TeamSummary />
      <UsersSettings sessionRole={customerRoleOf(identity.roles)} />
      <div id="teams" className="scroll-mt-6">
        <TeamsSettings />
      </div>
    </div>
  );
}
