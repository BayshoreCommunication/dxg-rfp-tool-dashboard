import SettingsTabs from "@/components/settings/SettingsTabs";

// Settings is a set of pages under one title and tab row. Each page keeps its own sections;
// `settings-page` (app/globals.css) gives their cards the quieter look of the settings design.
export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="settings-page mx-auto w-full max-w-6xl space-y-6">
      <SettingsTabs />
      <div data-settings-section>{children}</div>
    </div>
  );
}
