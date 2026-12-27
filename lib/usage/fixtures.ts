import type { UsageReport } from "./usage";

// A usage answer as the backend gives it (GET /api/organization/usage), for tests.
export const usageReportFixture = (overrides: Partial<UsageReport> = {}): UsageReport => ({
  months: ["2026-10", "2026-11", "2026-12"],
  total: { credits: 80, proposals: 4, adjustedCredits: -15 },
  byMonth: [
    { month: "2026-10", credits: 0, proposals: 0, adjustedCredits: 0 },
    { month: "2026-11", credits: 40, proposals: 0, adjustedCredits: 0 },
    { month: "2026-12", credits: 40, proposals: 4, adjustedCredits: -15 },
  ],
  byFeature: [{ feature: "conversation_chat", credits: 50 }, { feature: "proposal_draft", credits: 25 }, { feature: "platform_assistant", credits: 5 }],
  byMember: [
    { key: "m1", name: "Ana Planner", email: "ana@example.com", active: true, former: false, credits: 65, proposals: 3 },
    { key: "m3", name: "Lee Left", email: "lee@example.com", active: false, former: true, credits: 10, proposals: 0 },
    { key: "unattributed", name: null, email: null, active: false, former: false, credits: 5, proposals: 1 },
    { key: "m2", name: "Ben Idle", email: "ben@example.com", active: true, former: false, credits: 0, proposals: 0 },
  ],
  lines: [
    { month: "2026-11", member: "Ana Planner", email: "ana@example.com", kind: "conversation_chat", quantity: 4, credits: 40 },
    { month: "2026-12", member: "=HYPERLINK(\"x\")", email: null, kind: "proposals", quantity: 1, credits: 0 },
    { month: "2026-12", member: "RFPilot adjustment", email: null, kind: "adjustment", quantity: 1, credits: -15 },
  ],
  ...overrides,
});
