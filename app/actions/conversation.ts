"use server";


import { planRefusalMessage } from "@/lib/billing/limits";
import { BACKEND_URL } from "@/lib/config";
import { authenticatedBackendFetch } from "@/lib/server/backendClient";

type ActionResult<T> = { success: true; data: T; correlationId: string } | { success: false; code: string; message: string; correlationId: string };

const safeMessages: Record<string, string> = {
  AUTHENTICATION_REQUIRED: "Your session has expired. Please sign in again.",
  AUTHORIZATION_DENIED: "You do not have permission to perform this action.",
  CONVERSATIONS_DISABLED: "The assisted workspace is not available in this environment.",
  PROPOSAL_CONTEXT_DISABLED: "Requirement extraction is not available in this environment.",
  LIVE_AI_SOURCE_DISABLED: "Live AI processing of uploaded sources is not available in this environment.",
  PROPOSAL_DRAFT_DISABLED: "Draft generation is not available in this environment.",
  INVALID_MESSAGE_CONTENT: "Enter a message before sending.",
  INVALID_MESSAGE_SOURCES: "Choose between one and five approved, ready sources for extraction.",
  INVALID_PROPOSAL_VERSION: "The proposal version is missing or outdated. Refresh the page and try again.",
  IDEMPOTENCY_KEY_REQUIRED: "The message could not be sent safely. Try again.",
  PROPOSAL_VERSION_CONFLICT: "The proposal changed since you last loaded it. Refresh before generating a draft.",
  QUESTION_NOT_FOUND: "This question is no longer available.",
  QUESTION_NOT_OPEN: "This question was already resolved.",
  SOURCE_NOT_FOUND: "This document is no longer available.",
  CONVERSATION_NOT_FOUND: "This conversation is no longer available.",
};

// Backend problem+json titles for these codes are safe, user-facing validation
// messages that vary by field, so they pass through instead of a generic text.
const detailMessageCodes = new Set(["INVALID_CANDIDATE_VALUE", "INVALID_QUESTION_ANSWER"]);

const unknownFailureMessage = (correlationId: string) =>
  `We couldn't complete that request. Please try again. Reference: ${correlationId}`;

// Hard ceiling on any single backend call from these actions. The new backend
// returns chat acceptance immediately, but the wider bound preserves safe
// rolling compatibility with the previous synchronous backend image. Once
// accepted, model generation is outside the Vercel request entirely.
const BACKEND_REQUEST_TIMEOUT_MS = 45_000;

// Structured failure log: the path (which embeds the proposal id) and the
// correlation id only — never message content, headers, or tokens.
const logActionFailure = (path: string, correlationId: string, code: string, status?: number) => {
  console.error(JSON.stringify({ event: "conversation_action_failed", path, correlationId, code, ...(typeof status === "number" ? { status } : {}) }));
};

const request = async <T>(path: string, init?: RequestInit, parse?: (value: unknown) => T | null): Promise<ActionResult<T>> => {
  const correlationId = crypto.randomUUID();
  try {
    const response = await authenticatedBackendFetch(`${BACKEND_URL}${path}`, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(BACKEND_REQUEST_TIMEOUT_MS),
      headers: { "X-Correlation-ID": correlationId, ...(init?.headers ?? {}) },
    });
    const payload: unknown = await response.json().catch(() => null);
    const body = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
    const responseCorrelation = response.headers.get("x-correlation-id") || correlationId;
    if (!response.ok) {
      const code = typeof body.code === "string" ? body.code : `HTTP_${response.status}`;
      logActionFailure(path, responseCorrelation, code, response.status);
      // Field-validation problems carry a friendly, user-facing title from the
      // backend (e.g. "Candidate date must use the YYYY-MM-DD format.") that
      // the guided question flow shows verbatim so it can re-ask.
      const detail = detailMessageCodes.has(code) && typeof body.title === "string" && body.title.length > 0 && body.title.length <= 300 ? body.title : null;
      return { success: false, code, message: planRefusalMessage(body) ?? safeMessages[code] ?? detail ?? unknownFailureMessage(responseCorrelation), correlationId: responseCorrelation };
    }
    const value = parse ? parse(body.data) : body.data as T;
    if (value === null || value === undefined) return { success: false, code: "INVALID_RESPONSE", message: "The service returned an unexpected response.", correlationId: responseCorrelation };
    return { success: true, data: value, correlationId: responseCorrelation };
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    const code = timedOut ? "BACKEND_TIMEOUT" : "NETWORK_ERROR";
    logActionFailure(path, correlationId, code);
    return {
      success: false,
      code,
      message: timedOut
        ? "The assistant took too long to respond. Your message was not delivered — please try again."
        : "The service could not be reached. Try again shortly.",
      correlationId,
    };
  }
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

export type ConversationAttachment = { sourceId: string; role: string; filename: string; sourceStatus: string };
export type ConversationRunType = "proposal_context" | "proposal_draft";
export type ConversationAssistantAction =
  | "download_room_schedule_template"
  | "open_room_specifications";
export type ConversationMessage = {
  id: string;
  ordinal: number;
  role: "user" | "assistant" | "system_event";
  kind: "note" | "instruction" | "action_request" | "run_result" | "status" | "question_answer";
  content: string;
  actions?: ConversationAssistantAction[];
  intent: string | null;
  runType: ConversationRunType | null;
  runId: string | null;
  jobId: string | null;
  status: "complete" | "pending" | "failed";
  createdAt: string;
  attachments: ConversationAttachment[];
};
export type ConversationQuestionImpact = "schedule" | "cost" | "production" | "scope";
// The control the guided question card renders. Anything the backend does not
// recognise (and every free-form question) falls back to a plain text box.
// `us_location` is one question over the venue city and state paths; its
// answer is submitted as `{ city, state }` with a two-letter state code.
export type ConversationAnswerType = "date" | "time" | "date_time" | "choice" | "number" | "text" | "us_location";
export type UsLocationAnswer = { city: string; state: string };
export type ConversationQuestionAnswer = string | { date: string; time: string } | UsLocationAnswer;
export type AppliedQuestionField = { path: string; mongoPath: string; value: unknown };
export type ConversationQuestion = {
  id: string;
  code: string;
  severity: "info" | "question" | "blocking";
  paths: string[];
  prompt: string;
  status: "open" | "answered" | "dismissed";
  impact?: ConversationQuestionImpact | null;
  answerType: ConversationAnswerType;
  options: string[];
  // Extraction-sourced default for the answer control: a normalized value the
  // workspace applies automatically and keeps available for later editing.
  // Optional so payloads and fixtures that predate the field stay valid.
  suggestedAnswer?: string | null;
  // Current value displayed in the persistent proposal-details review. This
  // includes both extracted defaults and answers supplied by the planner.
  reviewAnswer?: string | null;
  // The answer message this question produced, so the thread can show the
  // question above the answer it belongs to.
  answeredMessageId: string | null;
  contextRunId: string | null;
  createdAt: string;
};
export type ConversationSummary = { id: string; title: string; status: string; messageCount: number; updatedAt: string };
export type IntakeProgressItem = {
  key: string;
  paths: string[];
  prompt: string;
  status: "open" | "answered" | "dismissed" | "not_applicable";
  questionId: string | null;
};
export type IntakeProgress = {
  total: number;
  completed: number;
  items: IntakeProgressItem[];
  extraQuestionIds: string[];
};
export type ConversationData = {
  conversation: ConversationSummary | null;
  messages: ConversationMessage[];
  questions: ConversationQuestion[];
  intakeProgress?: IntakeProgress;
  capabilities?: { conversationExtraction: boolean };
};
export type ConversationRunRef = { runType: ConversationRunType; runId: string; jobId: string };
export type PostConversationMessageResult = { created: boolean; message: ConversationMessage | null; assistantMessageId: string | null; jobId?: string | null; run: ConversationRunRef | null };
export type ConversationIntent = "chat" | "extract_requirements" | "generate_draft";
export type NotesSource = { id: string; status: string };

const parseAttachment = (value: unknown): ConversationAttachment | null => {
  if (!isRecord(value) || typeof value.sourceId !== "string") return null;
  return {
    sourceId: value.sourceId,
    role: typeof value.role === "string" ? value.role : "",
    filename: typeof value.filename === "string" ? value.filename : "",
    sourceStatus: typeof value.sourceStatus === "string" ? value.sourceStatus : "",
  };
};

const parseMessage = (value: unknown): ConversationMessage | null => {
  if (!isRecord(value) || typeof value.id !== "string") return null;
  const role = value.role === "user" || value.role === "assistant" || value.role === "system_event" ? value.role : "system_event";
  const kinds = ["note", "instruction", "action_request", "run_result", "status", "question_answer"] as const;
  const kind = kinds.includes(value.kind as (typeof kinds)[number]) ? value.kind as ConversationMessage["kind"] : "note";
  const status = value.status === "pending" || value.status === "failed" ? value.status : "complete";
  const runType = value.runType === "proposal_context" || value.runType === "proposal_draft" ? value.runType : null;
  const allowedActions: ConversationAssistantAction[] = [
    "download_room_schedule_template",
    "open_room_specifications",
  ];
  return {
    id: value.id,
    ordinal: typeof value.ordinal === "number" ? value.ordinal : 0,
    role,
    kind,
    content: typeof value.content === "string" ? value.content : "",
    actions: Array.isArray(value.actions)
      ? value.actions.filter((item): item is ConversationAssistantAction =>
          typeof item === "string" && allowedActions.includes(item as ConversationAssistantAction)).slice(0, 2)
      : [],
    intent: typeof value.intent === "string" ? value.intent : null,
    runType,
    runId: typeof value.runId === "string" ? value.runId : null,
    jobId: typeof value.jobId === "string" ? value.jobId : null,
    status,
    createdAt: typeof value.createdAt === "string" ? value.createdAt : "",
    attachments: Array.isArray(value.attachments) ? value.attachments.flatMap(item => { const parsed = parseAttachment(item); return parsed ? [parsed] : []; }) : [],
  };
};

const ANSWER_TYPES = ["date", "time", "date_time", "choice", "number", "text", "us_location"] as const;

const parseQuestion = (value: unknown): ConversationQuestion | null => {
  if (!isRecord(value) || typeof value.id !== "string") return null;
  const answerType = ANSWER_TYPES.includes(value.answerType as ConversationAnswerType) ? value.answerType as ConversationAnswerType : "text";
  // Options are submitted verbatim, so only clean strings are kept and a choice
  // without any usable option degrades to a text box rather than a dead card.
  const options = Array.isArray(value.options)
    ? value.options.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : [];
  return {
    id: value.id,
    code: typeof value.code === "string" ? value.code : "",
    severity: value.severity === "blocking" || value.severity === "info" ? value.severity : "question",
    paths: Array.isArray(value.paths) ? value.paths.filter((item): item is string => typeof item === "string") : [],
    prompt: typeof value.prompt === "string" ? value.prompt : "",
    status: value.status === "answered" || value.status === "dismissed" ? value.status : "open",
    impact: value.impact === "schedule" || value.impact === "cost" || value.impact === "production" || value.impact === "scope" ? value.impact : null,
    answerType: answerType === "choice" && options.length === 0 ? "text" : answerType,
    options,
    // Bounded like a typed answer (the backend caps answers at 4000 chars);
    // anything else is dropped rather than seeding a control with junk.
    suggestedAnswer:
      typeof value.suggestedAnswer === "string" && value.suggestedAnswer.trim().length > 0 && value.suggestedAnswer.length <= 4000
        ? value.suggestedAnswer
        : null,
    reviewAnswer:
      typeof value.reviewAnswer === "string" && value.reviewAnswer.trim().length > 0 && value.reviewAnswer.length <= 4000
        ? value.reviewAnswer
        : null,
    answeredMessageId: typeof value.answeredMessageId === "string" && value.answeredMessageId ? value.answeredMessageId : null,
    contextRunId: typeof value.contextRunId === "string" ? value.contextRunId : null,
    createdAt: typeof value.createdAt === "string" ? value.createdAt : "",
  };
};

const parseIntakeProgress = (value: unknown): IntakeProgress | undefined => {
  if (!isRecord(value) || !Array.isArray(value.items) || !value.items.length) return undefined;
  const items: IntakeProgressItem[] = [];
  for (const item of value.items) {
    if (!isRecord(item) || typeof item.key !== "string" || typeof item.prompt !== "string" ||
      !Array.isArray(item.paths) || !item.paths.length || !item.paths.every(path => typeof path === "string") ||
      !["open", "answered", "dismissed", "not_applicable"].includes(String(item.status))) return undefined;
    items.push({ key: item.key, prompt: item.prompt, paths: item.paths as string[],
      status: item.status as IntakeProgressItem["status"],
      questionId: typeof item.questionId === "string" ? item.questionId : null });
  }
  if (new Set(items.map(item => item.key)).size !== items.length) return undefined;
  return {
    // Derive both counts from the same validated catalog, never a stale pair
    // of separately returned counters. Old servers remain supported below.
    total: items.length,
    completed: items.filter(item => item.status !== "open").length,
    items,
    extraQuestionIds: Array.isArray(value.extraQuestionIds)
      ? value.extraQuestionIds.filter((id): id is string => typeof id === "string") : [],
  };
};

const parseConversationData = (value: unknown): ConversationData | null => {
  if (!isRecord(value)) return null;
  const conversation = isRecord(value.conversation) && typeof value.conversation.id === "string"
    ? {
      id: value.conversation.id,
      title: typeof value.conversation.title === "string" ? value.conversation.title : "",
      status: typeof value.conversation.status === "string" ? value.conversation.status : "",
      messageCount: typeof value.conversation.messageCount === "number" ? value.conversation.messageCount : 0,
      updatedAt: typeof value.conversation.updatedAt === "string" ? value.conversation.updatedAt : "",
    }
    : null;
  return {
    conversation,
    messages: Array.isArray(value.messages) ? value.messages.flatMap(item => { const parsed = parseMessage(item); return parsed ? [parsed] : []; }) : [],
    questions: Array.isArray(value.questions) ? value.questions.flatMap(item => { const parsed = parseQuestion(item); return parsed ? [parsed] : []; }) : [],
    intakeProgress: parseIntakeProgress(value.intakeProgress),
    capabilities: isRecord(value.capabilities)
      ? { conversationExtraction: value.capabilities.conversationExtraction === true }
      : undefined,
  };
};

export const getConversationAction = async (proposalId: string): Promise<ActionResult<ConversationData>> =>
  request(`/api/v1/proposals/${encodeURIComponent(proposalId)}/conversation`, undefined, parseConversationData);

export const postConversationMessageAction = async (
  proposalId: string,
  input: { content: string; intent: ConversationIntent; sourceIds?: string[]; expectedProposalVersion?: number },
  idempotencyKey: string,
): Promise<ActionResult<PostConversationMessageResult>> =>
  request(`/api/v1/proposals/${encodeURIComponent(proposalId)}/conversation/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({
      content: input.content,
      intent: input.intent,
      ...(input.sourceIds ? { sourceIds: input.sourceIds } : {}),
      ...(typeof input.expectedProposalVersion === "number" ? { expectedProposalVersion: input.expectedProposalVersion } : {}),
    }),
  }, value => {
    if (!isRecord(value)) return null;
    let run: ConversationRunRef | null = null;
    if (isRecord(value.run) && typeof value.run.runId === "string" && (value.run.runType === "proposal_context" || value.run.runType === "proposal_draft")) {
      run = { runType: value.run.runType as ConversationRunType, runId: value.run.runId, jobId: typeof value.run.jobId === "string" ? value.run.jobId : "" };
    }
    return {
      created: value.created !== false,
      message: parseMessage(value.message),
      assistantMessageId: typeof value.assistantMessageId === "string" ? value.assistantMessageId : null,
      jobId: typeof value.jobId === "string" ? value.jobId : null,
      run,
    };
  });

/**
 * Ask the assistant to use what has been typed so far.
 *
 * Segments otherwise close on idle or turn count, so without this a planner who
 * has just finished describing their event waits on a timer with no way to say
 * "now". `created: false` is a normal answer — there may be nothing new since
 * the last segment, or nothing substantive enough — so callers must
 * distinguish it from a failure.
 */
export const closeConversationSegmentAction = async (
  proposalId: string,
): Promise<ActionResult<{ created: boolean; reason?: string }>> =>
  request(`/api/v1/proposals/${encodeURIComponent(proposalId)}/conversation/segments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  }, value => {
    if (!isRecord(value)) return null;
    return {
      created: value.created === true,
      reason: typeof value.reason === "string" ? value.reason : undefined,
    };
  });

export const patchConversationQuestionAction = async (
  proposalId: string,
  questionId: string,
  input: { status: "answered" | "dismissed"; answer?: ConversationQuestionAnswer; useOnlyIfEmpty?: boolean },
): Promise<ActionResult<{ id: string; status: string; answeredMessageId: string | null; appliedField: AppliedQuestionField | null; appliedFields?: AppliedQuestionField[] }>> =>
  request(`/api/v1/proposals/${encodeURIComponent(proposalId)}/conversation/questions/${encodeURIComponent(questionId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  }, value => {
    if (!isRecord(value) || typeof value.id !== "string") return null;
    // appliedField reports when the answer was also written into the proposal
    // (single whitelisted-field questions), so the UI can confirm the value.
    const appliedField = isRecord(value.appliedField) && typeof value.appliedField.path === "string"
      ? { path: value.appliedField.path, mongoPath: typeof value.appliedField.mongoPath === "string" ? value.appliedField.mongoPath : "", value: value.appliedField.value }
      : null;
    const appliedFields = Array.isArray(value.appliedFields)
      ? value.appliedFields.flatMap(item => isRecord(item) && typeof item.path === "string"
        ? [{ path: item.path, mongoPath: typeof item.mongoPath === "string" ? item.mongoPath : "", value: item.value }]
        : [])
      : appliedField ? [appliedField] : [];
    return {
      id: value.id,
      status: typeof value.status === "string" ? value.status : "",
      answeredMessageId: typeof value.answeredMessageId === "string" ? value.answeredMessageId : null,
      appliedField,
      appliedFields,
    };
  });

export type UsCitySuggestion = { city: string; state: string; stateName: string };
export type UsCitySearchResult = { suggestions: UsCitySuggestion[]; states: string[] };

const STATE_CODE = /^[A-Z]{2}$/;

const parseUsCitySearch = (value: unknown): UsCitySearchResult | null => {
  if (!isRecord(value)) return null;
  const suggestions = Array.isArray(value.suggestions)
    ? value.suggestions.flatMap(item =>
      isRecord(item) && typeof item.city === "string" && item.city.trim() &&
        typeof item.state === "string" && STATE_CODE.test(item.state)
        ? [{ city: item.city, state: item.state, stateName: typeof item.stateName === "string" ? item.stateName : item.state }]
        : [])
    : [];
  const states = Array.isArray(value.states)
    ? [...new Set(value.states.filter((item): item is string => typeof item === "string" && STATE_CODE.test(item)))]
    : [];
  return { suggestions, states };
};

/**
 * City suggestions for the guided location question. `states` lists every
 * state with a place named exactly `query`, so the card can narrow (or
 * preselect) the state picker. Queries under two characters return nothing
 * without a backend call.
 */
export const searchUsCitiesAction = async (
  query: string,
  limit = 8,
): Promise<ActionResult<UsCitySearchResult>> => {
  const q = query.trim().slice(0, 100);
  if (q.length < 2) return { success: true, data: { suggestions: [], states: [] }, correlationId: "" };
  const boundedLimit = Math.min(20, Math.max(1, Math.floor(limit)));
  const params = new URLSearchParams({ q, limit: String(boundedLimit) });
  return request(`/api/v1/locations/us-cities?${params.toString()}`, undefined, parseUsCitySearch);
};

export const createProposalNotesAction = async (
  proposalId: string,
  input: { title?: string; text: string; classification?: "non_confidential" | "confidential" },
  idempotencyKey: string,
): Promise<ActionResult<{ source: NotesSource; created: boolean }>> =>
  request(`/api/v1/proposals/${encodeURIComponent(proposalId)}/notes`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(input),
  }, value => {
    if (!isRecord(value) || !isRecord(value.source) || typeof value.source.id !== "string") return null;
    return {
      source: { id: value.source.id, status: typeof value.source.status === "string" ? value.source.status : "" },
      created: value.created !== false,
    };
  });
