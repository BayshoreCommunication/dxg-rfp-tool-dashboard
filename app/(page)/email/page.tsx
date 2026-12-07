import EmailDetials from "@/components/Email/EmailDetials";
import { isKnownViewer } from "@/components/dashboard/rfpDashboardModel";
import { getMemberIdentity } from "@/lib/server/memberIdentity";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Email" };

const page = async () => {
  // A Viewer can't send proposals to vendors, so no Compose button for them.
  const canCompose = !isKnownViewer((await getMemberIdentity()).roles);
  return (
    <div>
      <EmailDetials canCompose={canCompose} />
    </div>
  );
};

export default page;
