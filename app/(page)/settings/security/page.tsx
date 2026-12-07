import SecuritySettings from "@/components/organization/security/SecuritySettings";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Security" };

const page = () => <SecuritySettings />;

export default page;
