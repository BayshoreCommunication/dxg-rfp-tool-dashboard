// Local-only stand-in for the backend's dashboard endpoints (GET /api/v1/rfps and
// /api/v1/rfps/summary, ORG-401), the member and team lists the Admin filters read, and the two
// row actions the dashboard calls for these accounts (archive and copy). Synthetic data only.
// Every listed row carries `permissions` the way the backend computes them (rfpRowPermissions),
// except one row that is served without, like an item from an API that doesn't send them yet.
// On request (POST /__e2e/dashboard?proposalsPage=on) the same rows are also served to the
// Proposals page (GET /api/proposals); a plain POST /__e2e/dashboard turns that off again.
// The stat cards' two reads are here too: GET /api/dashboard/overview (the signed-in member's own
// totals, whatever their role) and the totals of GET /api/vendor-responses, which
// planEntitlementsFixture.mjs answers after its plan gate. POST /__e2e/dashboard?overview=down
// makes the overview fail until the next plain POST.
// The product calls these "proposals"; the API paths and fields keep their older name. Like the real backend it scopes every answer to the signed-in member's
// role, and the summary is computed from the same filtered set as the list.

const id = (char) => char.repeat(24);

export const DASHBOARD_ACCOUNTS = {
  "owner-e2e@example.com": { userId: id("1"), name: "Olivia Owner", roles: ["owner"] },
  "admin-e2e@example.com": { userId: id("2"), name: "Adam Admin", roles: ["organization_admin"] },
  "manager-e2e@example.com": { userId: id("3"), name: "Maya Manager", roles: ["team_manager"] },
  "planner-e2e@example.com": { userId: id("4"), name: "Priya Planner", roles: ["planner"] },
  "viewer-e2e@example.com": { userId: id("5"), name: "Vera Viewer", roles: ["viewer"] },
};
const PETER = { userId: id("6"), name: "Peter Planner", roles: ["planner"] };
const FIONA = { userId: id("7"), name: "Fiona Field", roles: ["planner"] };
const MEMBERS = [...Object.entries(DASHBOARD_ACCOUNTS).map(([email, member]) => ({ email, ...member })),
  { email: "peter-e2e@example.com", ...PETER }, { email: "fiona-e2e@example.com", ...FIONA }];

const CORPORATE = { id: id("a"), name: "Corporate Events", managers: [id("3")], members: [id("3"), id("4"), id("6")] };
const FIELD = { id: id("b"), name: "Field Marketing", managers: [], members: [id("7")] };
const TEAMS = [CORPORATE, FIELD];
// A team id from "another organization": the stub refuses it the way the backend refuses
// anything outside the caller's organization.
const FOREIGN_TEAM = id("f");

/** @type {import("../../components/dashboard/rfpDashboardModel").RfpStage[]} */
const STAGES = ["draft", "sent", "receiving_responses", "under_review", "awarded", "archived"];
const ACTIVE = ["sent", "receiving_responses", "under_review"];

// Dates are relative to "now" so the deadlines panel always has upcoming rows.
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const at = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString();

/** A row before `publicRow` strips the sharing lists. @returns {import("../../components/dashboard/rfpDashboardModel").RfpListItem & { sharedWith: string[], editSharedWith: string[], withoutPermissions?: boolean }} */
const rfp = (n, eventName, stage, owner, team, city, startOffset, invited, responded, extra = {}) => ({
  id: n.toString(16).padStart(24, "0"),
  eventName,
  stage,
  status: stage === "draft" ? "unsubmitted" : "submitted",
  isDraft: stage === "draft",
  ownerUserId: owner.userId,
  ownerName: owner.name,
  teamId: team?.id ?? null,
  teamName: team?.name ?? null,
  eventStartDate: startOffset === null ? null : day(startOffset),
  eventEndDate: startOffset === null ? null : day(startOffset + 2),
  venueCity: city,
  vendorsInvited: invited,
  vendorsResponded: responded,
  reviewStartedAt: stage === "under_review" || stage === "awarded" ? at(-3) : null,
  awardedAt: stage === "awarded" ? at(-1) : null,
  createdAt: at(-30 - n),
  updatedAt: at(-n),
  sharedWith: [],
  editSharedWith: [],
  ...extra,
});

const A = DASHBOARD_ACCOUNTS;
// What the row actions changed since the last reset: proposals archived from the dashboard and
// the copies asked for. Copies are never listed by the dashboard endpoints (as in the backend).
/** @type {{ archived: Set<string>, copies: Array<{ sourceId: string, eventName: string | null }> }} */
const changes = { archived: new Set(), copies: [] };

// Stat cards: what only the overview knows about a member's own proposals, and how many of the
// responses to them are unread. Anyone not listed has none.
const OWN_ACTIVITY = {
  [id("1")]: { emailClicked: 1, proposalViews: 7, unread: 1 },
  [id("2")]: { emailClicked: 2, proposalViews: 18, unread: 0 },
  [id("4")]: { emailClicked: 9, proposalViews: 1234, unread: 3 },
};
let overviewDown = false;

// Built per request so "today" never drifts from the test's clock.
const rfps = () => seedRfps().map((row) => (changes.archived.has(row.id) ? { ...row, stage: "archived" } : row));

const seedRfps = () => [
  rfp(1, "Annual Sales Kickoff", "receiving_responses", A["planner-e2e@example.com"], CORPORATE, "Chicago", 45, 5, 3, { sharedWith: [id("5")] }),
  rfp(2, "Leadership Summit", "sent", A["planner-e2e@example.com"], CORPORATE, "Austin", 20, 4, 0),
  rfp(3, "Product Launch Evening", "draft", A["planner-e2e@example.com"], CORPORATE, null, null, 0, 0),
  rfp(4, "Customer Advisory Board", "under_review", A["planner-e2e@example.com"], CORPORATE, "New York", 70, 6, 6),
  rfp(5, "Holiday Town Hall", "awarded", A["planner-e2e@example.com"], CORPORATE, "Chicago", 30, 3, 3),
  rfp(6, "Partner Summit 2025", "archived", A["planner-e2e@example.com"], CORPORATE, "Denver", -200, 4, 2),
  rfp(7, "Engineering Offsite", "sent", PETER, CORPORATE, "Seattle", 12, 3, 0),
  // Served without `permissions` (older API): the dashboard falls back to its old rule for it.
  rfp(8, "Investor Day", "receiving_responses", PETER, CORPORATE, "New York", 60, 4, 1, { withoutPermissions: true }),
  rfp(9, "Regional Roadshow", "draft", A["manager-e2e@example.com"], CORPORATE, "Chicago", 90, 0, 0),
  rfp(10, "Trade Show Booth AV", "receiving_responses", FIONA, FIELD, "Las Vegas", 25, 5, 2, { sharedWith: [id("5")] }),
  // Shared to view with Priya (a Planner) and Maya (a Team Manager who doesn't manage Field
  // Marketing). A draft with no responses, so no other spec's totals for those accounts move.
  rfp(11, "Field Kickoff", "draft", FIONA, FIELD, "Dallas", 100, 0, 0, { sharedWith: [id("4"), id("3")] }),
  rfp(12, "Board Meeting AV", "awarded", A["owner-e2e@example.com"], null, "Chicago", 15, 2, 2),
  rfp(13, "All-Hands Broadcast", "sent", A["admin-e2e@example.com"], null, "Chicago", 8, 3, 0),
  // Three proposals with one name: two on the same dates and one with no dates yet.
  rfp(14, "Northstar Leadership Summit 2027", "sent", FIONA, FIELD, "Orlando", 150, 3, 0),
  rfp(15, "Northstar Leadership Summit 2027", "draft", FIONA, FIELD, "Orlando", 150, 0, 0),
  rfp(16, "Northstar Leadership Summit 2027", "draft", FIONA, FIELD, null, null, 0, 0),
  // Enough organization-wide rows for a second page.
  // The first one is shared for editing with Priya (a Planner): a draft with no responses.
  ...Array.from({ length: 20 }, (_, index) =>
    rfp(20 + index, `Regional Meetup ${String(index + 1).padStart(2, "0")}`, index % 2 ? "sent" : "draft", FIONA, FIELD, index % 3 ? "Dallas" : "Houston", 120 + index, index % 2 ? 2 : 0, 0,
      index === 0 ? { editSharedWith: [id("4")] } : {})),
];

export const dashboardAccessToken = (account) =>
  `e2e.${Buffer.from(JSON.stringify({ userId: account.userId, roles: account.roles })).toString("base64url")}.stub`;

const actorOf = (request) => {
  const token = String(request.headers.authorization || "").replace(/^Bearer\s+/i, "");
  try {
    const claims = JSON.parse(Buffer.from(token.split(".")[1] || "", "base64url").toString("utf8"));
    if (typeof claims.userId === "string" && Array.isArray(claims.roles)) return claims;
  } catch {
    // Not one of this fixture's tokens.
  }
  return null;
};

const isAdmin = (actor) => actor.roles.includes("owner") || actor.roles.includes("organization_admin");

// rfpListScope: everything for Owners and Admins, managed teams' proposals for Team Managers,
// own proposals for Planners, plus anything shared with the member.
const visibleTo = (actor) => (row) => {
  if (isAdmin(actor)) return true;
  if (row.sharedWith.includes(actor.userId) || row.editSharedWith.includes(actor.userId)) return true;
  if (actor.roles.includes("viewer")) return false;
  if (row.ownerUserId === actor.userId) return true;
  return actor.roles.includes("team_manager") && TEAMS.some((team) => team.id === row.teamId && team.managers.includes(actor.userId));
};

// The proposals a member owns, archived ones included: shares and managed teams don't count.
const ownedBy = (actor) => rfps().filter((row) => row.ownerUserId === actor.userId);

// GET /api/dashboard/overview. An opaque token (the older specs) is a member with no proposals.
const handleOverview = (request, response, url) => {
  if (request.method !== "GET" || url.pathname !== "/api/dashboard/overview") return false;
  if (overviewDown) {
    json(response, 500, { success: false, message: "Error fetching dashboard overview" });
    return true;
  }
  const actor = actorOf(request);
  const own = actor ? ownedBy(actor) : [];
  const activity = (actor && OWN_ACTIVITY[actor.userId]) || { emailClicked: 0, proposalViews: 0 };
  json(response, 200, {
    success: true,
    message: "Dashboard overview fetched successfully",
    data: {
      totals: {
        totalProposals: own.length,
        totalEmailSent: own.reduce((sum, row) => sum + row.vendorsInvited, 0),
        totalEmailClicked: activity.emailClicked,
        totalProposalViews: activity.proposalViews,
      },
      latestProposals: [],
    },
  });
  return true;
};

// The stat cards' read of GET /api/vendor-responses (every response to a proposal the member
// owns, no proposal or campaign filter): its total and unread count, or null for any other
// request. The sidebar's own unread read sends no `unreadOnly` and keeps its answer of 0, so
// other specs' sidebars don't change.
export const dashboardVendorResponseTotals = (request, url) => {
  const params = url.searchParams;
  if (!params.has("unreadOnly") || params.has("proposalId") || params.has("campaignId")) return null;
  const actor = actorOf(request);
  if (!actor) return null;
  return {
    total: ownedBy(actor).reduce((sum, row) => sum + row.vendorsResponded, 0),
    unreadCount: OWN_ACTIVITY[actor.userId]?.unread ?? 0,
  };
};

const OBJECT_ID = /^[0-9a-f]{24}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const filtered = (actor, params) => {
  const stages = (params.get("stage") || "").split(",").map((stage) => stage.trim()).filter(Boolean);
  if (stages.some((stage) => !STAGES.includes(stage))) return { error: "Unknown stage" };
  const owner = params.get("owner");
  const team = params.get("team");
  if (owner && !OBJECT_ID.test(owner)) return { error: "owner must be a user id" };
  if (team && !OBJECT_ID.test(team)) return { error: "team must be a team id" };
  const eventFrom = params.get("eventFrom");
  const eventTo = params.get("eventTo");
  if ([eventFrom, eventTo].some((value) => value && !DATE.test(value))) return { error: "dates must be YYYY-MM-DD" };
  const city = (params.get("venueCity") || "").trim().toLowerCase();
  const search = (params.get("search") || "").trim().toLowerCase();
  const rows = rfps().filter(visibleTo(actor)).filter((row) =>
    (stages.length ? stages.includes(row.stage) : row.stage !== "archived")
    && (!owner || row.ownerUserId === owner)
    && (!team || row.teamId === team)
    && (!(eventFrom || eventTo) || (row.eventStartDate && (!eventFrom || row.eventStartDate >= eventFrom) && (!eventTo || row.eventStartDate <= eventTo)))
    && (!city || (row.venueCity || "").toLowerCase() === city)
    && (!search || row.eventName.toLowerCase().includes(search)));
  return { rows };
};

const SORT_KEYS = { updatedAt: "updatedAt", createdAt: "createdAt", eventStartDate: "eventStartDate", eventName: "eventName" };

const json = (response, status, body) => {
  response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  response.end(JSON.stringify(body));
};

// May this member change the proposal (rfpAccessPolicy "edit" and "archive": organization-wide
// roles, the owner, a manager of its team)? A Viewer never may, and a view-only share adds nothing.
const mayWrite = (actor) => !actor.roles.includes("viewer");
const mayChange = (actor, row) =>
  mayWrite(actor)
  && (isAdmin(actor)
    || row.ownerUserId === actor.userId
    || (actor.roles.includes("team_manager") && TEAMS.some((team) => team.id === row.teamId && team.managers.includes(actor.userId))));

// rfpRowPermissions: each flag is the answer the mutation endpoint below gives. A copy only
// reads its source, so it follows view access plus a role that can write.
// An edit share lets a role that can write edit, and nothing else: archive is never shared.
const permissionsFor = (actor, row) => ({
  canEdit: mayChange(actor, row) || (mayWrite(actor) && row.editSharedWith.includes(actor.userId)),
  canDuplicate: mayWrite(actor) && visibleTo(actor)(row),
  canArchive: mayChange(actor, row),
});

const withPermissions = (actor, row, item) => (row.withoutPermissions ? item : { ...item, permissions: permissionsFor(actor, row) });

const publicRow = (actor) => (row) => {
  const copy = { ...row };
  delete copy.sharedWith;
  delete copy.editSharedWith;
  delete copy.withoutPermissions;
  return withPermissions(actor, row, copy);
};

// The Proposals page's list (GET /api/proposals), in that endpoint's own shape, for the role
// accounts. Off unless a spec asks for it: other specs sign in with these accounts and seed the
// stub's generic proposal list instead.
let proposalsPage = false;

const proposalsPageRow = (actor) => (row) => withPermissions(actor, row, {
  _id: row.id,
  status: row.status,
  isDraft: row.isDraft,
  isActive: true,
  isFavorite: false,
  isCopy: false,
  isArchived: row.stage === "archived",
  ...(row.stage === "archived" ? { archivedAt: row.updatedAt } : {}),
  viewsCount: row.vendorsResponded,
  createdAt: row.createdAt,
  event: { eventName: row.eventName },
});

const handleProposalsPage = (request, response, url) => {
  if (!proposalsPage || request.method !== "GET" || url.pathname !== "/api/proposals") return false;
  const actor = actorOf(request);
  if (!actor) return false;
  const params = url.searchParams;
  const search = (params.get("search") || "").trim().toLowerCase();
  const seen = rfps().filter(visibleTo(actor)).filter((row) => !search || row.eventName.toLowerCase().includes(search));
  const open = seen.filter((row) => row.stage !== "archived");
  const archived = seen.filter((row) => row.stage === "archived");
  const drafts = open.filter((row) => row.isDraft);
  const live = open.filter((row) => !row.isDraft);
  // Saved copies, favourites and expired proposals: this fixture has none.
  const rows = params.get("archived") === "true" ? archived
    : params.get("isCopy") === "true" || params.get("favorite") === "true" || params.get("isActive") === "false" ? []
    : params.get("isDraft") === "true" ? drafts
    : params.get("status") === "submitted" ? live
    : open;
  const page = Math.max(1, Number.parseInt(params.get("page") || "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(params.get("limit") || "10", 10) || 10));
  json(response, 200, {
    success: true,
    data: rows.slice((page - 1) * limit, page * limit).map(proposalsPageRow(actor)),
    pagination: { total: rows.length, page, limit, totalPages: Math.max(1, Math.ceil(rows.length / limit)) },
    counts: { all: open.length, draft: drafts.length, live: live.length, favorite: 0, expired: 0, archive: archived.length, saved: 0 },
  });
  return true;
};

const readBody = async (request) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
  } catch {
    return {};
  }
};

// Archive (DELETE /api/proposals/:id) and copy (POST /api/proposals/:id/copy) for the role
// accounts, plus /__e2e/dashboard for a spec to read or reset what they changed.
const handleRowActions = (request, response, url) => {
  const pathname = url.pathname;
  if (pathname === "/__e2e/dashboard") {
    if (request.method === "POST") {
      changes.archived.clear();
      changes.copies.length = 0;
      proposalsPage = url.searchParams.get("proposalsPage") === "on";
      overviewDown = url.searchParams.get("overview") === "down";
    }
    json(response, 200, { archived: [...changes.archived], copies: changes.copies });
    return true;
  }
  const match = /^\/api\/proposals\/([a-f0-9]{24})(\/copy)?$/.exec(pathname);
  if (!match || !((request.method === "DELETE" && !match[2]) || (request.method === "POST" && match[2]))) return false;
  const actor = actorOf(request);
  if (!actor) return false;
  const row = rfps().find((candidate) => candidate.id === match[1]);
  if (!row || !visibleTo(actor)(row)) {
    json(response, 404, { success: false, message: "Proposal not found" });
    return true;
  }
  // Archiving needs the right to change the proposal; a copy only a role that can write.
  if (!(request.method === "DELETE" ? mayChange(actor, row) : mayWrite(actor))) {
    json(response, 403, { success: false, code: "FORBIDDEN", message: "Your role doesn't allow this." });
    return true;
  }
  if (request.method === "DELETE") {
    changes.archived.add(row.id);
    json(response, 200, { success: true, message: "Proposal archived", data: { _id: row.id } });
    return true;
  }
  void readBody(request).then((body) => {
    changes.copies.push({ sourceId: row.id, eventName: typeof body.eventName === "string" ? body.eventName : null });
    json(response, 201, { success: true, message: "Proposal copied", data: { _id: "c".repeat(24), isCopy: true, event: { eventName: body.eventName ?? row.eventName } } });
  });
  return true;
};

export function handleRoleDashboard(request, response, url) {
  if (handleRowActions(request, response, url)) return true;
  if (handleProposalsPage(request, response, url)) return true;
  if (handleOverview(request, response, url)) return true;
  if (request.method !== "GET") return false;
  const pathname = url.pathname;
  const handled = ["/api/v1/rfps", "/api/v1/rfps/summary", "/api/organization/members", "/api/v1/teams"].includes(pathname);
  if (!handled) return false;
  const actor = actorOf(request);
  // The older specs sign in with an opaque token: a member with no proposals.
  if (!actor) {
    if (pathname === "/api/v1/rfps") json(response, 200, { success: true, data: { items: [], pagination: { total: 0, page: 1, limit: 25, totalPages: 0 } } });
    else if (pathname === "/api/v1/rfps/summary") json(response, 200, { success: true, data: { total: 0, activeRfps: 0, responsesReceived: 0, awardedThisQuarter: 0, byStage: Object.fromEntries(STAGES.map((stage) => [stage, 0])), quarter: { label: "2026-Q4", start: at(-30), end: at(30), timeZone: "UTC" } } });
    else json(response, 403, { success: false, code: "FORBIDDEN", message: "Not allowed" });
    return true;
  }

  if (pathname === "/api/organization/members") {
    if (!isAdmin(actor)) {
      json(response, 403, { success: false, code: "FORBIDDEN", message: "Not allowed" });
      return true;
    }
    json(response, 200, {
      success: true,
      data: {
        members: MEMBERS.map((member, index) => ({
          userId: member.userId, membershipId: `m${index}`, name: member.name, email: member.email,
          role: member.roles[0], roles: member.roles, status: "active", version: 1, lastSignedInAt: null, joinedAt: null,
          teams: TEAMS.filter((team) => team.members.includes(member.userId)).map((team) => ({ id: team.id, name: team.name })),
        })),
      },
    });
    return true;
  }

  if (pathname === "/api/v1/teams") {
    json(response, 200, {
      success: true,
      data: TEAMS.map((team) => isAdmin(actor)
        ? { id: team.id, name: team.name, archived: false, members: team.members.map((userId) => ({ userId, isManager: team.managers.includes(userId) })) }
        : { id: team.id, name: team.name }),
    });
    return true;
  }

  if (url.searchParams.get("team") === FOREIGN_TEAM) {
    json(response, 404, { success: false, code: "NOT_FOUND", message: "Not found" });
    return true;
  }
  const result = filtered(actor, url.searchParams);
  if (!result.rows) {
    json(response, 400, { success: false, code: "DASHBOARD_FILTER_INVALID", message: result.error });
    return true;
  }
  const rows = result.rows;

  if (pathname === "/api/v1/rfps/summary") {
    const byStage = /** @type {import("../../components/dashboard/rfpDashboardModel").RfpSummary["byStage"]} */ (Object.fromEntries(STAGES.map((stage) => [stage, rows.filter((row) => row.stage === stage).length])));
    /** @type {import("../../components/dashboard/rfpDashboardModel").RfpSummary & { total: number, activeRfps: number, awardedThisQuarter: number }} */
    const data = {
      total: rows.length,
      activeRfps: rows.filter((row) => ACTIVE.includes(row.stage)).length,
      responsesReceived: rows.reduce((sum, row) => sum + row.vendorsResponded, 0),
      awardedThisQuarter: rows.filter((row) => row.stage === "awarded").length,
      byStage,
      quarter: { label: "2026-Q4", start: at(-40), end: at(50), timeZone: "UTC" },
    };
    json(response, 200, { success: true, data });
    return true;
  }

  const page = Math.max(1, Number.parseInt(url.searchParams.get("page") || "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(url.searchParams.get("limit") || "25", 10) || 25));
  const key = SORT_KEYS[url.searchParams.get("sortBy") || "updatedAt"] || "updatedAt";
  const direction = url.searchParams.get("sortOrder") === "asc" ? 1 : -1;
  const sorted = [...rows].sort((a, b) => String(a[key] ?? "").localeCompare(String(b[key] ?? "")) * direction);
  /** @type {import("../../components/dashboard/rfpDashboardModel").RfpList} */
  const data = {
    items: sorted.slice((page - 1) * limit, page * limit).map(publicRow(actor)),
    pagination: { total: rows.length, page, limit, totalPages: Math.ceil(rows.length / limit) },
  };
  json(response, 200, { success: true, data });
  return true;
}
