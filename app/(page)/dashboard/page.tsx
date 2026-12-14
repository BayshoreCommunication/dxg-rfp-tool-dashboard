import { Suspense } from "react";
import DashboardSkeleton from "@/components/dashboard/DashboardSkeleton";
import RoleDashboardLive from "@/components/dashboard/RoleDashboardLive";
import VerifyDomainPrompt from "@/components/dashboard/VerifyDomainPrompt";
import TopHeader from "@/components/dashboard/TopHeader";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Dashboard" };

// The dashboard is filtered, sorted and paged by its query string. This server component only reads
// it; RoleDashboardLive loads the dashboard for it through the browser's query cache, so coming back
// shows the last dashboard at once while it is read again. The skeleton shows on a first visit only,
// and a filter change keeps the current list on screen while the next one loads. (There is no
// route-level loading file on purpose: it would show again on every change of the query string and
// take the search box away from under the person typing in it.)
const Loading = () => (
  <div className="relative min-h-screen">
    <div className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,rgba(47,198,245,0.07),transparent)]" />
    <div className="space-y-8 pb-12">
      {/* The role isn't known yet: no "New Proposal" button, so a Viewer never sees one flash. */}
      <TopHeader canCreate={false} />
      <DashboardSkeleton />
    </div>
  </div>
);

const Page = async ({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) => {
  const params = await searchParams;
  return (
    <RoleDashboardLive
      searchParams={params}
      loading={<Loading />}
      domainPrompt={
        <Suspense fallback={null}>
          <VerifyDomainPrompt />
        </Suspense>
      }
    />
  );
};

export default Page;
