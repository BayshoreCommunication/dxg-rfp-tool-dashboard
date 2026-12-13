import { customerRoleOf } from "@/components/organization/members/roleAccess";
import UsersSettings from "@/components/organization/members/UsersSettings";
import TeamsSettings from "@/components/organization/teams/TeamsSettings";
import { getMemberIdentity } from "@/lib/server/memberIdentity";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Team & access" };

// Team & access: the organization's members, then its teams. The member's own role comes from
// their session (no extra request), for the "Your role" line.
export default async function SettingsTeamAccessPage() {
  const { roles } = await getMemberIdentity();
  return (
    <div className="space-y-6">
      <UsersSettings sessionRole={customerRoleOf(roles)} />
      <div id="teams" className="scroll-mt-6">
        <TeamsSettings />
      </div>
    </div>
  );
}
