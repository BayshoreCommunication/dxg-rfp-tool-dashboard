import { redirect } from "next/navigation";

// Teams now sit under Team & access, below the members. Old links and bookmarks land there.
export default function SettingsTeamsPage() {
  redirect("/settings/users");
}
