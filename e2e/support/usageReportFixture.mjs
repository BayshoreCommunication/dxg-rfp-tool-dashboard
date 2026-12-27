// Local-only stand-in for the organization's usage page (subscriptions phase 4b,
// GET /api/organization/usage). Synthetic data only. Like the backend, only the Owner and Admins
// may read it (usage:read); every other role gets 403.

const json = (response, status, body) => {
  response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  response.end(JSON.stringify(body));
};

const rolesOf = (request) => {
  const token = String(request.headers.authorization || "").replace(/^Bearer\s+/i, "");
  try {
    const claims = JSON.parse(Buffer.from(token.split(".")[1] || "", "base64url").toString("utf8"));
    return Array.isArray(claims.roles) ? claims.roles : [];
  } catch {
    return [];
  }
};

const monthsEnding = (count) => {
  const now = new Date();
  return Array.from({ length: count }, (_, index) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (count - 1 - index), 1)).toISOString().slice(0, 7));
};

/** @param {number} count @returns {import("../../lib/usage/usage").UsageReport} */
const report = (count) => {
  const months = monthsEnding(count);
  const last = months[months.length - 1];
  const before = months[months.length - 2] ?? last;
  return {
    months,
    total: { credits: 180, proposals: 5, adjustedCredits: -20 },
    byMonth: months.map((month) => ({
      month,
      credits: month === last ? 120 : month === before ? 60 : 0,
      proposals: month === last ? 5 : 0,
      adjustedCredits: month === last ? -20 : 0,
    })),
    byFeature: [
      { feature: "conversation_chat", credits: 110 },
      { feature: "proposal_draft", credits: 50 },
      { feature: "platform_assistant", credits: 20 },
    ],
    byMember: [
      { key: "m1", name: "Olivia Owner", email: "owner-e2e@example.com", active: true, former: false, credits: 130, proposals: 4 },
      { key: "m2", name: "Pat Formerplanner With A Very Long Name", email: "pat.formerplanner.with.a.long.address@example.com", active: false, former: true, credits: 40, proposals: 1 },
      { key: "unattributed", name: null, email: null, active: false, former: false, credits: 10, proposals: 0 },
      { key: "m3", name: "Vera Viewer", email: "viewer-e2e@example.com", active: true, former: false, credits: 0, proposals: 0 },
    ],
    lines: [
      { month: before, member: "Olivia Owner", email: "owner-e2e@example.com", kind: "conversation_chat", quantity: 6, credits: 60 },
      { month: last, member: "Olivia Owner", email: "owner-e2e@example.com", kind: "proposals", quantity: 4, credits: 0 },
      { month: last, member: "RFPilot adjustment", email: null, kind: "adjustment", quantity: 1, credits: -20 },
    ],
  };
};

export function handleUsageReport(request, response, url) {
  if (request.method !== "GET" || url.pathname !== "/api/organization/usage") return false;
  const roles = rolesOf(request);
  if (!roles.includes("owner") && !roles.includes("organization_admin")) {
    json(response, 403, { success: false, code: "FORBIDDEN", message: "Forbidden" });
    return true;
  }
  const months = Number(url.searchParams.get("months") || 6);
  json(response, 200, { success: true, data: report(Number.isInteger(months) && months >= 1 && months <= 12 ? months : 6) });
  return true;
}
