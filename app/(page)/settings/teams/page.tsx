import { redirect } from "next/navigation";

// Teams moved to the Team page. Old links and bookmarks land there.
export default function SettingsTeamsPage() {
  redirect("/team");
}
