import SettingsDetials from "@/components/settings/SettingsDetials"
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Settings" };

const page = () => {
  return (
    <div><SettingsDetials/></div>
  )
}

export default page