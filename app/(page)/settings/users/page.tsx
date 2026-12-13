import { redirect } from "next/navigation";

// Members moved to the Team page. Old links and bookmarks land there.
export default function SettingsUsersPage() {
  redirect("/team");
}
