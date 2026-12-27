import RoleDashboardContent from "./RoleDashboardContent";
import VerifyDomainPrompt from "./VerifyDomainPrompt";
import { loadRoleDashboard, type SearchParams } from "./loadRoleDashboard";

// The dashboard rendered on the server for one query string (used by tests and as the reference
// for what RoleDashboardLive shows in the browser).
export default async function RoleDashboard({ searchParams }: { searchParams: SearchParams }) {
  const data = await loadRoleDashboard(searchParams);
  return <RoleDashboardContent data={data} domainPrompt={data.signedOut ? null : <VerifyDomainPrompt />} />;
}
