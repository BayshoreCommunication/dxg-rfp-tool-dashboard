import type { ReactNode } from "react";
import RoleDashboardView from "./RoleDashboardView";
import TopHeader from "./TopHeader";
import type { RoleDashboardData } from "./loadRoleDashboard";

// The dashboard for one loaded query string. The domain prompt is passed in because it is a server
// component that reads the session; the browser-side dashboard gets it from the page.
export default function RoleDashboardContent({ data, domainPrompt = null }: { data: RoleDashboardData; domainPrompt?: ReactNode }) {
  if (data.signedOut) {
    return (
      <div className="relative mx-auto min-h-full w-full max-w-[1800px] space-y-5 pb-6">
        <TopHeader canCreate={false} />
        <RoleDashboardView {...data.view} />
      </div>
    );
  }
  return (
    <div className="relative mx-auto min-h-full w-full max-w-[1800px]">
      <div className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,rgba(33,140,203,0.07),transparent)]" />
      <div className="space-y-5 pb-6 sm:space-y-7 sm:pb-10 lg:space-y-8 lg:pb-12">
        <TopHeader canCreate={data.canCreate} rfpUsage={data.rfpUsage} />
        {domainPrompt}
        <RoleDashboardView {...data.view} />
      </div>
    </div>
  );
}
