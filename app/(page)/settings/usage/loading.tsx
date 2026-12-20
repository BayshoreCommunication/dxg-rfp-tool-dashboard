// Shown while another period loads (the period links render the page again on the server).
export default function SettingsUsageLoading() {
  return (
    <div role="status" aria-live="polite" className="space-y-6">
      <span className="sr-only">Loading usage…</span>
      <div aria-hidden className="h-10 w-72 animate-pulse rounded-lg bg-[#eef2f6] dark:bg-[#1a3242]" />
      <div aria-hidden className="h-36 animate-pulse rounded-[14px] bg-[#eef2f6] dark:bg-[#1a3242]" />
      <div aria-hidden className="grid gap-6 lg:grid-cols-2">
        <div className="h-64 animate-pulse rounded-[14px] bg-[#eef2f6] dark:bg-[#1a3242]" />
        <div className="h-64 animate-pulse rounded-[14px] bg-[#eef2f6] dark:bg-[#1a3242]" />
      </div>
    </div>
  );
}
