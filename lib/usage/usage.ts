// The organization's usage page (subscriptions phase 4b, D4), from GET /api/organization/usage.
// The backend decides who may read it (Owner and Admin) and counts everything; this module only
// reads its answer defensively (no generated contract) and words it.

export const USAGE_MONTH_CHOICES = [3, 6, 12] as const;
export const DEFAULT_USAGE_MONTHS = 6;

export type UsageKind = string;
export type UsageMember = { key: string; name: string | null; email: string | null; active: boolean; former: boolean; credits: number; proposals: number };
export type UsageReport = {
  months: string[];
  total: { credits: number; proposals: number; adjustedCredits: number };
  byMonth: Array<{ month: string; credits: number; proposals: number; adjustedCredits: number }>;
  byFeature: Array<{ feature: string; credits: number }>;
  byMember: UsageMember[];
  lines: Array<{ month: string; member: string; email: string | null; kind: UsageKind; quantity: number; credits: number }>;
};

/** What each AI feature is called on the page. Unknown keys (a feature added later) get a generic name. */
export const FEATURE_LABELS: Record<string, string> = {
  proposal_context: "Reading proposal files",
  proposal_draft: "Proposal drafting",
  conversation_chat: "Proposal chat",
  vendor_response_analyze: "Vendor response analysis",
  vendor_requirement_facts: "Vendor requirement checks",
  platform_assistant: "AI Assistant",
};
export const featureLabel = (feature: string): string => FEATURE_LABELS[feature] ?? "Other AI features";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const whole = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : null;
const count = (value: unknown): number => Math.max(0, whole(value) ?? 0);
const text = (value: unknown, max: number): string | null =>
  typeof value === "string" && value.trim() && value.length <= max ? value.trim() : null;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const KEY = /^[a-z0-9_]{1,40}$/;

export const toUsageReport = (value: unknown): UsageReport | null => {
  if (!isRecord(value) || !Array.isArray(value.months) || !isRecord(value.total)) return null;
  const months = value.months.filter((month): month is string => typeof month === "string" && MONTH.test(month));
  if (!months.length) return null;
  const list = (field: unknown) => (Array.isArray(field) ? field.filter(isRecord) : []);
  return {
    months,
    total: { credits: count(value.total.credits), proposals: count(value.total.proposals), adjustedCredits: whole(value.total.adjustedCredits) ?? 0 },
    byMonth: list(value.byMonth)
      .filter((row) => typeof row.month === "string" && MONTH.test(row.month))
      .map((row) => ({ month: row.month as string, credits: count(row.credits), proposals: count(row.proposals), adjustedCredits: whole(row.adjustedCredits) ?? 0 })),
    byFeature: list(value.byFeature)
      .filter((row) => typeof row.feature === "string" && KEY.test(row.feature))
      .map((row) => ({ feature: row.feature as string, credits: count(row.credits) })),
    byMember: list(value.byMember)
      .filter((row) => typeof row.key === "string" && KEY.test(row.key))
      .map((row) => ({
        key: row.key as string,
        name: text(row.name, 200),
        email: text(row.email, 320),
        active: row.active === true,
        former: row.former === true,
        credits: count(row.credits),
        proposals: count(row.proposals),
      })),
    lines: list(value.lines)
      .filter((row) => typeof row.month === "string" && MONTH.test(row.month) && typeof row.kind === "string" && KEY.test(row.kind))
      .map((row) => ({
        month: row.month as string,
        member: text(row.member, 200) ?? "Member",
        email: text(row.email, 320),
        kind: row.kind as string,
        quantity: count(row.quantity),
        credits: whole(row.credits) ?? 0,
      })),
  };
};

/** "Dec 2026", in UTC so the server and the browser agree. */
export const monthLabel = (month: string): string =>
  new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));

export const memberLabel = (member: Pick<UsageMember, "key" | "name" | "email">): string =>
  member.key === "unattributed" ? "Not linked to a member" : member.name || member.email || "Member";

/** The months to show from ?months=, one of the choices; anything else is the default. */
export const monthsParam = (value: unknown): number => {
  const parsed = typeof value === "string" ? Number(value) : Number.NaN;
  return (USAGE_MONTH_CHOICES as readonly number[]).includes(parsed) ? parsed : DEFAULT_USAGE_MONTHS;
};

const kindLabel = (kind: UsageKind) =>
  kind === "proposals" ? "Proposals created" : kind === "adjustment" ? "Credit correction by RFPilot" : featureLabel(kind);

// A spreadsheet runs a cell that starts with = + - @ (or a tab or return) as a formula. Member
// names are typed by people, so every text cell is quoted and such a start is neutralised.
const csvCell = (value: string | number): string => {
  if (typeof value === "number") return String(value);
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
};

/** The CSV a member downloads: one row per month, member and kind of use. It starts with a UTF-8
    byte-order mark, or Excel reads names with accents wrongly. */
export const usageCsv = (report: UsageReport): string => {
  const rows: Array<Array<string | number>> = [["Month", "Member", "Email", "Use", "Count", "AI credits"]];
  for (const line of report.lines) {
    rows.push([line.month, line.member, line.email ?? "", kindLabel(line.kind), line.quantity, line.credits]);
  }
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
};

export const usageCsvName = (report: UsageReport): string =>
  `rfpilot-usage-${report.months[0]}-to-${report.months[report.months.length - 1]}.csv`;
