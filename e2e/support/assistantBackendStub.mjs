import crypto from "node:crypto";
import http from "node:http";
import { handleProposalOnboarding } from './proposalOnboardingFixture.mjs';
import { DASHBOARD_ACCOUNTS, dashboardAccessToken, handleRoleDashboard } from './roleDashboardFixture.mjs';
import { handleAuditLog } from './auditLogFixture.mjs';
import { handleVendorList } from './vendorListFixture.mjs';
import { handleSecurityPage } from './securityPageFixture.mjs';
import { handlePlanEntitlements } from './planEntitlementsFixture.mjs';
import { handleBillingSummary, resetBillingSummary } from './billingSummaryFixture.mjs';
import { handleUsageReport } from './usageReportFixture.mjs';
import { handleProposalTemplates } from './proposalTemplatesFixture.mjs';
import { handleVendorWorkspace } from './vendorWorkspaceFixture.mjs';
import { handleSettings, resetSettings } from './settingsFixture.mjs';
import { handleOrganizationBlocked, resetOrganizationBlocked } from './organizationBlockedFixture.mjs';

const port = Number(process.env.ASSISTANT_E2E_BACKEND_PORT || 8011);
/** @type {Map<string, import("../../lib/aiAssistant/types").AssistantThread>} */
const threads = new Map();
/** @type {Map<string, import("../../lib/aiAssistant/types").AssistantMessage[]>} */
const messages = new Map();
const messageRequests = [];
const proposals = new Map();
const proposalDeletionRequests = [];
let failNextDeletion = false;
let holdDeletion = false;
const pendingDeletions = new Set();

const now = () => new Date().toISOString();

const json = (response, status, body) => {
  response.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "X-Correlation-ID": crypto.randomUUID(),
  });
  response.end(JSON.stringify(body));
};

const readJson = async (request) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return {};
  }
};

/** @returns {import("../../lib/aiAssistant/types").AssistantThreadDetail} */
const threadDetail = (thread) => ({
  thread,
  messages: messages.get(thread.id) || [],
});

const writeEvent = (response, event, data) => {
  response.write(`event: ${event}\n`);
  response.write(`data: ${JSON.stringify(data)}\n\n`);
};

const wait = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

const streamAssistantResponse = async (request, response, thread) => {
  const body = await readJson(request);
  messageRequests.push(body);
  const content =
    typeof body.content === "string" && body.content.trim()
      ? body.content.trim()
      : "How do I use RFPilot?";
  const stamp = now();
  const existing = messages.get(thread.id) || [];
  /** @type {import("../../lib/aiAssistant/types").AssistantMessage} */
  const userMessage = {
    id: crypto.randomUUID(),
    threadId: thread.id,
    ordinal: existing.length + 1,
    role: "user",
    content,
    status: "complete",
    providerResponseId: null,
    model: null,
    inputTokens: null,
    outputTokens: null,
    safeErrorCode: null,
    citations: [],
    createdAt: stamp,
    updatedAt: stamp,
    completedAt: stamp,
  };
  const assistantMessageId = crypto.randomUUID();
  const fieldHelp = content.includes('"Event Name" field');
  const assistantContent = fieldHelp
    ? "**Event Overview: Event Name**\n\nEnter the clear, public-facing name people will recognize. Example: `2027 Sales Kickoff`."
    : "Open [Proposals](/proposals) to create or review proposals. Publication and sending remain explicit actions that you control.";
  /** @type {import("../../lib/aiAssistant/types").AssistantMessage} */
  const assistantMessage = {
    id: assistantMessageId,
    threadId: thread.id,
    ordinal: userMessage.ordinal + 1,
    role: "assistant",
    content: assistantContent,
    status: "complete",
    providerResponseId: "resp_e2e_synthetic",
    model: "e2e-synthetic-model",
    inputTokens: 120,
    outputTokens: 28,
    safeErrorCode: null,
    citations: fieldHelp
      ? [
          {
            sourceId:
              "form-field:event_overview:/content/event/name",
            title:
              "Event Overview: Event Name — Public-Facing Event Identity and Proposal Guidance",
            href: "/proposals/add-new-proposal",
          },
        ]
      : [
          {
            sourceId: "platform:navigation:proposals",
            title: "Proposals",
            href: "/proposals",
          },
        ],
    createdAt: stamp,
    updatedAt: stamp,
    completedAt: stamp,
  };

  response.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    "X-Accel-Buffering": "no",
    "X-Correlation-ID": "assistant-e2e-correlation",
  });
  writeEvent(response, "message.accepted", {
    type: "message.accepted",
    version: 1,
    userMessage,
    assistantMessageId,
    correlationId: "assistant-e2e-correlation",
  });
  writeEvent(response, "response.started", {
    type: "response.started",
    version: 1,
    assistantMessageId,
  });
  await wait(600);
  for (const delta of [
    "Open [Proposals](/proposals) to create or review proposals. ",
    "Publication and sending remain explicit actions that you control.",
  ]) {
    writeEvent(response, "response.delta", {
      type: "response.delta",
      version: 1,
      assistantMessageId,
      delta,
    });
    await wait(120);
  }

  messages.set(thread.id, [...existing, userMessage, assistantMessage]);
  const updated = {
    ...thread,
    messageCount: existing.length + 2,
    lastMessageAt: stamp,
    updatedAt: stamp,
  };
  threads.set(thread.id, updated);
  writeEvent(response, "response.completed", {
    type: "response.completed",
    version: 1,
    message: assistantMessage,
    correlationId: "assistant-e2e-correlation",
  });
  response.end();
};

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url || "/", `http://${request.headers.host}`);
  const pathname = url.pathname;
  // RFPilot paused the organization (organizationBlockedFixture.mjs). First, as the backend
  // decides it before any route. Off unless a spec switches it on.
  if (await handleOrganizationBlocked(request, response, url)) return;
  if (await handleProposalOnboarding(request, response, url)) return;
  // Settings > Security for the role accounts, and the support button's unread count
  // (securityPageFixture.mjs).
  if (await handleSecurityPage(request, response, url)) return;
  // ORG-407: the organization audit log for the role accounts (auditLogFixture.mjs).
  if (handleAuditLog(request, response, url)) return;
  if (handleRoleDashboard(request, response, url)) return;
  // Settings > Users for the role accounts (usersPageFixture.mjs).
  if ((await import('./usersPageFixture.mjs')).handleUsersPage(request, response, url)) return;
  // ORG-607: vendor list, its role accounts and the send step (vendorListFixture.mjs).
  if (await handleVendorList(request, response, url)) return;
  // The public vendor response page (vendorWorkspaceFixture.mjs).
  if (handleVendorWorkspace(request, response, url)) return;
  if (await handlePlanEntitlements(request, response, url)) return;
  // Subscriptions phase 4a: the Plan & billing page (billingSummaryFixture.mjs).
  if (await handleBillingSummary(request, response, url)) return;
  // Subscriptions phase 4b: the usage page (usageReportFixture.mjs).
  if (handleUsageReport(request, response, url)) return;
  // ORG-605: RFP templates and the plan limit on starting an RFP from one (proposalTemplatesFixture.mjs).
  if (await handleProposalTemplates(request, response, url)) return;

  // Settings > General: saved branding, proposal and signature settings (settingsFixture.mjs).
  if (await handleSettings(request, response, url)) return;

  if (request.method === "GET" && pathname === "/health") {
    json(response, 200, { status: "ok" });
    return;
  }

  if (request.method === "POST" && pathname === "/__e2e/reset") {
    threads.clear();
    messages.clear();
    messageRequests.length = 0;
    proposals.clear();
    proposalDeletionRequests.length = 0;
    failNextDeletion = false;
    holdDeletion = false;
    for (const release of pendingDeletions) release();
    pendingDeletions.clear();
    resetSettings();
    resetOrganizationBlocked();
    resetBillingSummary();
    json(response, 200, { reset: true });
    return;
  }

  if (
    request.method === "GET" &&
    pathname === "/__e2e/message-requests"
  ) {
    json(response, 200, { requests: messageRequests });
    return;
  }

  if (request.method === "POST" && pathname === "/api/auth/login") {
    const expiresAt = Date.now() + 60 * 60_000;
    // Role dashboards (ORG-402): one synthetic account per role, with the role in the token
    // the way the backend's access token carries it.
    const { email } = await readJson(request);
    const roleAccount = DASHBOARD_ACCOUNTS[String(email || "").toLowerCase()];
    json(response, 200, {
      user: {
        _id: roleAccount?.userId ?? "bbbbbbbbbbbbbbbbbbbbbbbb",
        email: roleAccount ? String(email).toLowerCase() : "assistant-e2e@example.com",
        name: roleAccount?.name ?? "Assistant E2E",
        avatar: "",
      },
      accessToken: roleAccount ? dashboardAccessToken(roleAccount) : "assistant-e2e-access-token",
      tokenExpiresAt: expiresAt,
      refreshToken: "assistant-e2e-refresh-token",
      refreshExpiresAt: expiresAt + 24 * 60 * 60_000,
      sessionId: crypto.randomUUID(),
    });
    return;
  }

  // Synthetic proposal fixtures: never forward deletion tests to a real API.
  if (pathname === "/__e2e/proposal-deletion") {
    if (request.method === "POST") {
      const body = await readJson(request);
      if (body.seed) {
        for (const archived of [false, true]) {
          const id = archived ? "eeeeeeeeeeeeeeeeeeeeeeee" : "dddddddddddddddddddddddd";
          proposals.set(id, {
            _id: id, status: "submitted", isDraft: false, isActive: true,
            isArchived: archived, archivedAt: archived ? now() : undefined,
            createdAt: now(), viewsCount: 0,
            event: { eventName: archived ? "Archived QA proposal" : (body.name || "QA ONLY — Annual Leadership Summit") },
            contact: { contactFirstName: "Product", contactLastName: "QA" },
          });
        }
      }
      failNextDeletion = body.failNext === true;
      holdDeletion = body.hold === true;
      if (body.release) {
        for (const release of pendingDeletions) release();
        pendingDeletions.clear();
      }
    }
    json(response, 200, { requests: proposalDeletionRequests });
    return;
  }

  if (request.method === "GET" && pathname === "/api/proposals") {
    const all = [...proposals.values()];
    const archived = url.searchParams.get("archived") === "true";
    const data = all.filter((proposal) => proposal.isArchived === archived);
    json(response, 200, {
      data,
      pagination: { total: data.length, page: 1, limit: 5, totalPages: 1 },
      counts: { all: all.filter((proposal) => !proposal.isArchived).length, archive: all.filter((proposal) => proposal.isArchived).length, live: all.filter((proposal) => !proposal.isArchived).length },
    });
    return;
  }

  const deletionMatch = /^\/api\/proposals\/([a-f0-9]{24})(\/permanent)?$/.exec(pathname);
  if (request.method === "DELETE" && deletionMatch) {
    proposalDeletionRequests.push({ id: deletionMatch[1], permanent: !!deletionMatch[2] });
    const shouldFail = failNextDeletion;
    failNextDeletion = false;
    if (holdDeletion) await new Promise((resolve) => pendingDeletions.add(resolve));
    if (shouldFail) {
      json(response, 503, { message: "Temporary test failure. Please try again." });
      return;
    }
    const proposal = proposals.get(deletionMatch[1]);
    if (!proposal) {
      json(response, 404, { message: "Synthetic proposal not found." });
    } else if (deletionMatch[2] && !proposal.isArchived) {
      json(response, 400, { message: "Archive the proposal first." });
    } else {
      if (deletionMatch[2]) proposals.delete(proposal._id);
      else proposals.set(proposal._id, { ...proposal, isArchived: true, archivedAt: now() });
      json(response, 200, { message: "Synthetic proposal updated." });
    }
    return;
  }

  if (
    request.method === "GET" &&
    pathname === "/api/v1/assistant/access"
  ) {
    json(response, 200, { data: { enabled: true } });
    return;
  }

  if (
    request.method === "GET" &&
    pathname === "/api/v1/assistant/threads"
  ) {
    json(response, 200, { data: [...threads.values()] });
    return;
  }

  if (
    request.method === "POST" &&
    pathname === "/api/v1/assistant/threads"
  ) {
    const body = await readJson(request);
    const stamp = now();
    /** @type {import("../../lib/aiAssistant/types").AssistantThread} */
    const thread = {
      id: crypto.randomUUID(),
      title:
        typeof body.title === "string" && body.title.trim()
          ? body.title.trim()
          : "New conversation",
      status: "active",
      messageCount: 0,
      lastMessageAt: null,
      deletedAt: null,
      purgeAfter: null,
      recoverable: true,
      createdAt: stamp,
      updatedAt: stamp,
    };
    threads.set(thread.id, thread);
    messages.set(thread.id, []);
    json(response, 201, { data: { created: true, thread } });
    return;
  }

  const match = /^\/api\/v1\/assistant\/threads\/([^/]+)(?:\/messages)?$/.exec(
    pathname,
  );
  if (match) {
    const thread = threads.get(match[1]);
    if (!thread) {
      json(response, 404, {
        code: "ASSISTANT_THREAD_NOT_FOUND",
        title: "The assistant conversation was not found.",
      });
      return;
    }
    if (request.method === "GET" && !pathname.endsWith("/messages")) {
      json(response, 200, { data: threadDetail(thread) });
      return;
    }
    if (request.method === "PATCH" && !pathname.endsWith("/messages")) {
      /** @type {import("../../lib/aiAssistant/types").AssistantThread} */
      const archived = { ...thread, status: "archived", updatedAt: now() };
      threads.set(thread.id, archived);
      json(response, 200, { data: archived });
      return;
    }
    if (request.method === "POST" && pathname.endsWith("/messages")) {
      await streamAssistantResponse(request, response, thread);
      return;
    }
  }

  json(response, 404, {
    code: "E2E_STUB_NOT_FOUND",
    title: "No synthetic backend route matched.",
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Assistant E2E backend stub listening on 127.0.0.1:${port}`);
});

const shutdown = () => {
  server.close(() => process.exit(0));
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
