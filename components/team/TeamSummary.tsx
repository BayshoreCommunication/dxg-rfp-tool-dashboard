import Link from "next/link";
import { planName, rfpUsageLabel, rfpUsageOf, type Entitlements } from "@/lib/entitlements/entitlements";

// The figures at the top of the Team page. Plans don't limit seats (ORG-601: priced by proposals),
// so this counts members and invitations without a cap. Members and invitations are null when the
// member's role can't read them (Planners and Viewers), and the figure is left out.
export default function TeamSummary({
  activeMembers,
  pendingInvites,
  entitlements,
}: {
  activeMembers: number | null;
  pendingInvites: number | null;
  entitlements: Entitlements | null;
}) {
  const usage = rfpUsageOf(entitlements);
  const figures: { label: string; value: string; note?: string }[] = [];
  if (activeMembers !== null) figures.push({ label: "Active members", value: String(activeMembers) });
  if (pendingInvites !== null) figures.push({ label: "Pending invitations", value: String(pendingInvites) });
  if (entitlements && !entitlements.exempt) {
    figures.push({
      label: "Plan",
      value: planName(entitlements.plan),
      note: usage ? rfpUsageLabel(usage) : "Unlimited proposals",
    });
  }
  if (figures.length === 0) return null;

  return (
    <section
      aria-label="Team summary"
      className="grid gap-4 rounded-[14px] border border-[#e2e8f0] bg-[#ffffff] p-5 sm:grid-cols-3 dark:border-[#22343f] dark:bg-[#0f2230]"
    >
      {figures.map((figure) => (
        <div key={figure.label}>
          <p className="text-xs font-medium text-[#475569] dark:text-[#b8c6d1]">{figure.label}</p>
          <p className="mt-1 text-lg font-extrabold text-[#0f172a] dark:text-white">{figure.value}</p>
          {figure.note &&
            (figure.label === "Plan" ? (
              <Link href="/settings/billing" className="text-xs text-[#0069a0] hover:underline dark:text-[#7dd3fc]">
                {figure.note}
              </Link>
            ) : (
              <p className="text-xs text-[#475569] dark:text-[#b8c6d1]">{figure.note}</p>
            ))}
        </div>
      ))}
    </section>
  );
}
