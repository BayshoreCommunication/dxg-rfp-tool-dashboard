import ForgotPasswordPage from "@/components/auth/ForgotPasswordPage";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Reset your password | RFPilot" };

const page = () => {
  return (
    <div>
      <ForgotPasswordPage />
    </div>
  );
};

export default page;
