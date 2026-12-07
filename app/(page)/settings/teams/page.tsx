import TeamsSettings from "@/components/organization/teams/TeamsSettings";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Teams" };

export default function SettingsTeamsPage() {
  return <TeamsSettings />;
}
