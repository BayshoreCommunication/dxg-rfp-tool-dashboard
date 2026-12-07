"use client";

// Shared conversation/session hooks behind the chat-first assistant workspace:
// idempotent sends, durable polling, notes-as-source scanning, and
// private upload sessions. They stay a separate module so the conversation
// mechanics can be reasoned about (and tested) apart from the page that renders
// them.

import {
  createProposalNotesAction,
  patchConversationQuestionAction,
  postConversationMessageAction,
  type ConversationData,
  type ConversationIntent,
  type ConversationQuestionAnswer,
} from "@/app/actions/conversation";
import { readConversationSnapshot as getConversationAction } from '@/lib/proposals/conversationRead';
import {
  completePrivateUpload,
  createPrivateUploadSession,
  createSourceScanJob,
  getDurableJob,
  listPrivateDocumentSources,
  type PrivateDocumentSource,
} from "@/app/actions/durableJobs";
import { nextPollDelay, presentJob, type DurableJob } from "@/lib/asyncOperations";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

const uuidPattern = /^[0-9a-f-]{36}$/i;
const subscribeToHydration = () => () => {};
const browserSnapshot = () => true;
const serverSnapshot = () => false;

// Slightly wider than the server action deadline so a lost request can never
// leave the optimistic entry in "sending" indefinitely. The bound also keeps
// the dashboard compatible while an older synchronous API image drains during
// a rolling deployment.
export const SEND_TIMEOUT_MS = 60_000;
export const SOURCE_REQUEST_TIMEOUT_MS = 45_000;
// The scan watch's status read is cheap and repeated, so it gets a short
// deadline. A server action issued while the first-send route handoff is
// committing can be dropped without ever settling; with the long deadline the
// card sat on "Checking your file" for ~45 s after the scan had finished.
export const SCAN_STATUS_TIMEOUT_MS = 8_000;

async function withSourceDeadline<T>(request: Promise<T>, timeoutMs = SOURCE_REQUEST_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([request, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('SOURCE_REQUEST_TIMEOUT')), timeoutMs);
    })]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// Fast while an assistant generation is active, then progressively quieter.
// Polling is deliberately the correctness path in production: unlike a
// long-lived Vercel SSE proxy, every request is bounded and reconnect-safe.
export const conversationPollDelay = (pollCount: number, pending: boolean) => {
  if (!pending) return pollCount < 2 ? 30_000 : 60_000;
  if (pollCount < 3) return 2_000;
  if (pollCount < 9) return 5_000;
  return 10_000;
};

export const notesScanKey = (proposalId: string) => `rfpilot:notes-scan:${proposalId}`;
export const sourceScanKey = (proposalId: string) => `rfpilot:source-scan:${proposalId}`;
export const autoExtractKey = (proposalId: string) => `rfpilot:auto-extract:${proposalId}`;

export type PendingSend = {
  localId: string;
  proposalId: string;
  content: string;
  intent: ConversationIntent;
  sourceIds: string[];
  expectedProposalVersion?: number;
  idempotencyKey: string;
  acknowledgedMessageId?: string;
  state: "sending" | "failed";
  errorMessage?: string;
  afterOrdinal?: number;
};

export type SendInput = {
  /** Reconcile a composer turn shown before its files finish uploading. */
  localId?: string;
  content: string;
  intent: ConversationIntent;
  sourceIds?: string[];
  expectedProposalVersion?: number;
};

// Loads the conversation for a proposal (when one exists), keeps it fresh via
// bounded polling, and manages idempotent message sends
// plus clarification-question resolution. Passing null defers everything until
// a proposal is lazily created.
export function useConversation(proposalId: string | null) {
  const [data, setData] = useState<ConversationData | null>(null);
  // The initial load is "settled" once the first fetch for this proposal id
  // resolves; deriving `loading` avoids synchronous setState inside effects.
  const [settledFor, setSettledFor] = useState<string | null>(null);
  const loading = !!proposalId && settledFor !== proposalId;
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingSend[]>([]);
  const [questionBusyId, setQuestionBusyId] = useState<string | null>(null);
  const [questionFailure, setQuestionFailure] = useState<{ questionId: string; message: string } | null>(null);
  // Initial load, mutation refreshes, polling, and visibility refreshes can
  // overlap. A slower request that started earlier must never replace a newer
  // conversation snapshot (it used to make the populated thread go blank
  // until the following poll restored it).
  const latestReadRef = useRef(0);
  const pollingUnauthorized = useRef(false);
  const pendingMessageCount = data?.messages.filter(item => item.status === "pending").length ?? 0;

  const refresh = useCallback(async (targetProposalId?: string) => {
    const target = targetProposalId ?? proposalId;
    if (!target) return null;
    const readId = ++latestReadRef.current;
    const result = await getConversationAction(target);
    if (readId !== latestReadRef.current) return null;
    if (!result.success) {
      setLoadError(result.message);
      pollingUnauthorized.current = result.code === 'AUTHENTICATION_REQUIRED' || result.code === 'AUTHORIZATION_DENIED';
      return null;
    }
    setSettledFor(target);
    setLoadError(null);
    pollingUnauthorized.current = false;
    setData(previous => JSON.stringify(previous) === JSON.stringify(result.data) ? previous : result.data);
    // A successful POST is only retired from the optimistic layer after its
    // persisted user message is visible in the authoritative conversation.
    // Atlas/read timing can briefly return an older empty snapshot; retaining
    // the entry across that gap prevents both a blank/loading frame and a
    // second send while the first turn is still settling.
    const persistedIds = new Set(result.data.messages.map(message => message.id));
    setPending(prev => prev.filter(item => {
      if (item.acknowledgedMessageId && persistedIds.has(item.acknowledgedMessageId)) return false;
      // A refused automatic extraction may subsequently succeed through its
      // safe retry. Retire the old error only when a newer persisted request
      // covers that exact batch, never merely because older runs exist.
      if (item.intent === 'extract_requirements' && item.state === 'failed' && item.sourceIds.length && item.afterOrdinal !== undefined) {
        return !result.data.messages.some(message => message.role === 'user' && message.intent === 'extract_requirements' && message.ordinal > item.afterOrdinal! && item.sourceIds.every(id => message.attachments.some(attachment => attachment.sourceId === id)));
      }
      return true;
    }));
    return result.data;
  }, [proposalId]);

  useEffect(() => {
    if (!proposalId) return;
    let active = true;
    const readId = ++latestReadRef.current;
    void getConversationAction(proposalId).then(result => {
      if (!active || readId !== latestReadRef.current) return;
      setSettledFor(proposalId);
      if (!result.success) { setLoadError(result.message); pollingUnauthorized.current = result.code === 'AUTHENTICATION_REQUIRED' || result.code === 'AUTHORIZATION_DENIED'; return; }
      setLoadError(null);
      pollingUnauthorized.current = false;
      setData(result.data);
    });
    return () => { active = false; };
  }, [proposalId]);

  // Durable live updates. The database owns generation state; the browser
  // periodically re-reads it with short, bounded requests. This survives
  // Vercel function limits, navigation, reloads, and transient disconnects.
  useEffect(() => {
    if (!proposalId || loading) return;
    let active = true;
    let reading = false;
    let pollTimer: ReturnType<typeof setTimeout> | undefined;
    let pollCount = 0;
    const schedule = () => {
      if (!active || pollingUnauthorized.current) return;
      pollTimer = setTimeout(poll, conversationPollDelay(pollCount, pendingMessageCount > 0));
    };
    const poll = async () => {
      if (!active || reading || pollingUnauthorized.current) return;
      if (document.hidden) { pollTimer = setTimeout(poll, 2_000); return; }
      reading = true;
      try { await refresh(); } finally { reading = false; }
      if (!active) return;
      pollCount += 1;
      schedule();
    };
    const onVisibility = () => {
      if (document.hidden || !active) return;
      if (pollTimer) clearTimeout(pollTimer);
      pollingUnauthorized.current = false;
      pollCount = 0;
      void poll();
    };
    document.addEventListener("visibilitychange", onVisibility);
    schedule();
    return () => {
      active = false;
      if (pollTimer) clearTimeout(pollTimer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [loading, pendingMessageCount, proposalId, refresh]);

  const performSend = useCallback(async (entry: PendingSend) => {
    let result: Awaited<ReturnType<typeof postConversationMessageAction>>;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    try {
      result = await Promise.race([
        postConversationMessageAction(entry.proposalId, {
          content: entry.content,
          intent: entry.intent,
          // Attachments ride along on any intent that has them (chat messages
          // with staged files, extraction with selected sources). The backend
          // accepts up to five source ids per message regardless of intent.
          ...(entry.sourceIds.length > 0 ? { sourceIds: entry.sourceIds } : {}),
          ...(entry.intent === "generate_draft" ? { expectedProposalVersion: entry.expectedProposalVersion } : {}),
        }, entry.idempotencyKey),
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => reject(new Error("SEND_TIMED_OUT")), SEND_TIMEOUT_MS);
        }),
      ]);
    } catch {
      // A server action call can reject without ever producing a structured
      // result — most commonly when its POST is aborted mid-flight (e.g. by a
      // navigation) or the connection drops — and it can also hang past any
      // useful wait. Both must land in "failed" so the composer recovers and
      // the planner gets a retry; the retry reuses the same idempotency key,
      // so a send that actually reached the backend is never duplicated.
      setPending(prev => prev.map(item => item.localId === entry.localId
        ? { ...item, state: "failed", errorMessage: "The message didn't go through. Retrying is safe — it won't send twice." }
        : item));
      return false;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
    if (!result.success) {
      setPending(prev => prev.map(item => item.localId === entry.localId ? { ...item, state: "failed", errorMessage: result.message } : item));
      return false;
    }
    const acknowledgedMessageId = result.data.message?.id;
    if (acknowledgedMessageId) {
      setPending(prev => prev.map(item => item.localId === entry.localId
        ? { ...item, acknowledgedMessageId }
        : item));
    }
    // Keep the optimistic turn mounted until the authoritative conversation
    // has been re-read. Retiring it first creates an empty intermediate frame:
    // loading can flash again and newly-synchronised questions can appear
    // before the user/assistant messages that explain them.
    const snapshot = await refresh(entry.proposalId);
    // Older backend versions may acknowledge without returning the created
    // message. Preserve their previous behaviour; current versions return the
    // id and use the authoritative reconciliation above.
    if (!acknowledgedMessageId || snapshot?.messages.some(message => message.id === acknowledgedMessageId)) {
      setPending(prev => prev.filter(item => item.localId !== entry.localId));
    }
    return true;
  }, [refresh]);

  // targetProposalId lets a caller send immediately after lazily creating the
  // proposal, before the hook re-renders with the new id.
  const sendMessage = useCallback(async (input: SendInput, targetProposalId?: string) => {
    const target = targetProposalId ?? proposalId;
    if (!target || !input.content.trim()) return false;
    const idempotencyKey = input.localId ?? crypto.randomUUID();
    const entry: PendingSend = {
      localId: idempotencyKey,
      proposalId: target,
      content: input.content,
      intent: input.intent,
      sourceIds: (input.sourceIds ?? []).slice(0, 5),
      expectedProposalVersion: input.expectedProposalVersion,
      idempotencyKey,
      state: "sending",
      afterOrdinal: Math.max(0, ...(data?.messages ?? []).map(message => message.ordinal)),
    };
    setPending(prev => [...prev, entry]);
    return performSend(entry);
  }, [proposalId, performSend, data?.messages]);

  const retrySend = useCallback(async (localId: string) => {
    const entry = pending.find(item => item.localId === localId);
    if (!entry || entry.state !== "failed") return;
    // A retry reuses the original idempotency key so the backend deduplicates.
    setPending(prev => prev.map(item => item.localId === localId ? { ...item, state: "sending", errorMessage: undefined } : item));
    await performSend({ ...entry, state: "sending" });
  }, [pending, performSend]);

  const resolveQuestion = useCallback(async (
    questionId: string,
    input: { status: "answered" | "dismissed"; answer?: ConversationQuestionAnswer; useOnlyIfEmpty?: boolean },
    options?: { refresh?: boolean },
  ) => {
    if (!proposalId) return false;
    setQuestionBusyId(questionId);
    setQuestionFailure(null);
    const result = await patchConversationQuestionAction(proposalId, questionId, input);
    setQuestionBusyId(null);
    if (!result.success) {
      // A question answer spans Mongo (proposal field) and Postgres
      // (conversation history). If Mongo succeeded and the live synchronizer
      // retired the question before Postgres recorded the answer, the request
      // can report a failure even though the authoritative conversation has
      // already advanced. Re-read once before showing an error; validation
      // failures deliberately stay on the same question and keep their useful
      // inline message.
      if (result.code !== "INVALID_CANDIDATE_VALUE" && result.code !== "INVALID_QUESTION_ANSWER") {
        const readId = ++latestReadRef.current;
        const latest = await getConversationAction(proposalId);
        if (readId === latestReadRef.current && latest.success) {
          setLoadError(null);
          setData(latest.data);
          const stillOpen = latest.data.questions.some(question => question.id === questionId && question.status === "open");
          if (!stillOpen) {
            setQuestionFailure(null);
            return true;
          }
        }
      }
      setQuestionFailure({ questionId, message: result.message });
      return false;
    }
    if (options?.refresh !== false) await refresh();
    return true;
  }, [proposalId, refresh]);

  const currentQuestionId = data?.questions.find(question => question.status === "open")?.id ?? null;
  const discardFailedSend = useCallback((localId: string) => {
    setPending(items => items.filter(item => item.localId !== localId || item.state !== 'failed'));
  }, []);
  const currentQuestionError = questionFailure?.questionId === currentQuestionId ? questionFailure.message : null;
  return {
    data, loading, loadError, refresh, pending, sendMessage, retrySend, discardFailedSend, resolveQuestion,
    questionBusyId, questionError: currentQuestionError,
  };
}

// Lists the private document sources of a proposal. refreshKey retriggers the
// fetch (for example when a scan job finishes and a new source becomes ready);
// refresh() re-reads the list on demand and can be awaited, so a caller that
// just mutated a source (removing one) can wait for the authoritative list
// instead of reloading the page or guessing optimistically.
export function useProposalSources(proposalId: string | null, refreshKey?: unknown) {
  const [sources, setSources] = useState<PrivateDocumentSource[]>([]);

  const refresh = useCallback(async () => {
    if (!proposalId) return;
    const result = await listPrivateDocumentSources(proposalId);
    if (result.success) setSources(result.data);
  }, [proposalId]);

  useEffect(() => {
    if (!proposalId) return;
    let active = true;
    void listPrivateDocumentSources(proposalId).then(result => {
      if (active && result.success) setSources(result.data);
    });
    return () => { active = false; };
  }, [proposalId, refreshKey]);
  return { sources, refresh };
}

// Generic durable-job tracker with sessionStorage persistence so an in-flight
// scan survives a reload, exponential backoff, and hidden-tab pauses.
function useScanJobTracker(proposalId: string | null, keyFor: (proposalId: string) => string) {
  const [job, setJob] = useState<DurableJob | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pollCount = useRef(0);
  const keyForRef = useRef(keyFor);
  useEffect(() => { keyForRef.current = keyFor; }, [keyFor]);

  // Restores an in-flight scan after a reload.
  useEffect(() => {
    if (!proposalId || typeof window === "undefined") return;
    const saved = window.sessionStorage.getItem(keyForRef.current(proposalId));
    if (saved && uuidPattern.test(saved)) setJobId(saved);
  }, [proposalId]);

  useEffect(() => {
    if (!jobId || !proposalId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      if (!active) return;
      if (document.hidden) { timer = setTimeout(poll, 2_000); return; }
      const result = await getDurableJob(jobId);
      if (!active) return;
      if (!result.success) { setError(result.message); return; }
      setJob(result.data);
      if (presentJob(result.data).terminal) {
        window.sessionStorage.removeItem(keyForRef.current(proposalId));
        setJobId(null);
        return;
      }
      pollCount.current += 1;
      timer = setTimeout(poll, nextPollDelay(pollCount.current));
    };
    void poll();
    return () => { active = false; if (timer) clearTimeout(timer); };
  }, [proposalId, jobId]);

  const track = useCallback((queued: DurableJob, forProposalId: string) => {
    window.sessionStorage.setItem(keyForRef.current(forProposalId), queued.id);
    pollCount.current = 0;
    setError(null);
    setJob(queued);
    setJobId(queued.id);
  }, []);

  return { job, jobId, error, setError, track };
}

// Saves pasted notes as a scanned private source and tracks the scan job.
export function useNotesScan(proposalId: string | null) {
  const tracker = useScanJobTracker(proposalId, notesScanKey);
  const [busy, setBusy] = useState(false);

  const submitNotes = useCallback(async (
    text: string,
    classification: "non_confidential" | "confidential",
    targetProposalId?: string,
  ) => {
    const target = targetProposalId ?? proposalId;
    const value = text.trim();
    if (!target || !value || busy) return null;
    setBusy(true);
    tracker.setError(null);
    const idempotencyKey = crypto.randomUUID();
    const created = await createProposalNotesAction(target, { text: value, classification }, idempotencyKey);
    if (!created.success) { tracker.setError(created.message); setBusy(false); return null; }
    const queued = await createSourceScanJob(created.data.source.id, idempotencyKey);
    if (!queued.success) { tracker.setError(queued.message); setBusy(false); return null; }
    tracker.track(queued.data, target);
    setBusy(false);
    return created.data.source.id;
  }, [proposalId, busy, tracker]);

  return {
    notesJob: tracker.job,
    notesJobId: tracker.jobId,
    notesError: tracker.error,
    notesBusy: busy,
    submitNotes,
  };
}

// Runs the private upload-session flow (session -> PUT -> complete -> scan job)
// and tracks the resulting scan job with the same persistence the status panel
// uses, so progress survives navigation between the two surfaces.
export function useSourceUpload(proposalId: string | null) {
  const tracker = useScanJobTracker(proposalId, sourceScanKey);
  const [busy, setBusy] = useState(false);
  // The send flow needs the reason straight after a failed upload, before the
  // tracker's state has re-rendered, so the last message is also kept here.
  const lastErrorRef = useRef<string | null>(null);
  const fail = useCallback((message: string) => {
    lastErrorRef.current = message;
    tracker.setError(message);
  }, [tracker]);

  const upload = useCallback(async (
    file: File,
    classification: "non_confidential" | "confidential",
    targetProposalId?: string,
  ): Promise<string | null> => {
    const target = targetProposalId ?? proposalId;
    if (!target || busy) return null;
    setBusy(true);
    tracker.setError(null);
    lastErrorRef.current = null;
    const operationKey = crypto.randomUUID();
    try {
    const session = await withSourceDeadline(createPrivateUploadSession(target, { name: file.name, type: file.type, size: file.size }, operationKey, classification));
    if (!session.success) { fail(session.message); setBusy(false); return null; }
    try {
      const putResponse = await fetch(session.data.uploadUrl, { method: "PUT", headers: session.data.requiredHeaders, body: file, signal: AbortSignal.timeout(120_000) });
      if (!putResponse.ok) throw new Error("upload failed");
    } catch {
      fail("The private upload could not be completed. Check your connection and try again.");
      setBusy(false);
      return null;
    }
    const completed = await withSourceDeadline(completePrivateUpload(session.data.sourceId));
    if (!completed.success) { fail(completed.message); setBusy(false); return null; }
    const queued = await withSourceDeadline(createSourceScanJob(session.data.sourceId, operationKey));
    if (!queued.success) { fail(queued.message); setBusy(false); return null; }
    tracker.track(queued.data, target);
    setBusy(false);
    return session.data.sourceId;
    } catch {
      fail("The private upload could not be completed. Please try again.");
      return null;
    } finally {
      setBusy(false);
    }
  }, [proposalId, busy, tracker, fail]);
  const readUploadError = useCallback(() => lastErrorRef.current, []);

  return {
    uploadJob: tracker.job,
    uploadJobId: tracker.jobId,
    uploadError: tracker.error,
    uploadBusy: busy,
    upload,
    readUploadError,
  };
}

// ── Auto-extraction orchestration ────────────────────────────────────────────
// After a chat send that carried attachments, the workspace watches the new
// sources' scans and — once ALL of them are ready — automatically sends one
// extract_requirements message for the batch. The intent survives a reload via
// sessionStorage; source ids that already triggered an extraction are recorded
// under the same key so the follow-up fires exactly once per originating send.

type AutoExtractStore = { pending: string[]; handled: string[]; failures?: AutoExtractNotice[] };

const stringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

// The intent outlives the tab: a planner who reloads, opens the proposal from
// the list later, or closes the tab while the scan runs must still get the
// automatic extraction. localStorage is shared across tabs, and the handled
// list it carries is what keeps two tabs from firing the same extraction.
const autoExtractStorage = (): Storage | null => {
  if (typeof window === "undefined") return null;
  try { return window.localStorage; } catch { /* blocked storage */ }
  try { return window.sessionStorage; } catch { return null; }
};

const readAutoExtractStore = (proposalId: string): AutoExtractStore => {
  const storage = autoExtractStorage();
  if (!storage) return { pending: [], handled: [] };
  try {
    let raw = storage.getItem(autoExtractKey(proposalId));
    // Earlier builds kept the intent in sessionStorage; a tab that sent its
    // attachments on that build and then reloaded onto this one must not lose it.
    if (raw === null && typeof window !== "undefined") {
      try {
        const legacy = window.sessionStorage.getItem(autoExtractKey(proposalId));
        if (legacy !== null) {
          raw = legacy;
          storage.setItem(autoExtractKey(proposalId), legacy);
          window.sessionStorage.removeItem(autoExtractKey(proposalId));
        }
      } catch { /* session storage unavailable */ }
    }
    if (!raw) return { pending: [], handled: [] };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return { pending: [], handled: [] };
    const record = parsed as Record<string, unknown>;
    const failures = Array.isArray(record.failures) ? record.failures.filter((item): item is AutoExtractNotice =>
      typeof item === "object" && item !== null && typeof item.sourceId === "string" && typeof item.filename === "string",
    ) : [];
    return { pending: stringArray(record.pending), handled: stringArray(record.handled), ...(failures.length ? { failures } : {}) };
  } catch {
    return { pending: [], handled: [] };
  }
};

const writeAutoExtractStore = (proposalId: string, store: AutoExtractStore) => {
  const storage = autoExtractStorage();
  if (!storage) return;
  try {
    storage.setItem(autoExtractKey(proposalId), JSON.stringify({ ...readAutoExtractStore(proposalId), ...store }));
  } catch {
    // Storage being unavailable only loses reload-resume, never the session.
  }
};

export type AutoExtractNotice = { sourceId: string; filename: string; reason?: "blocked" | "failed" | "timeout" };

// Backend scan outcomes: "ready" (clean), "blocked" (malware), "scan_failed"
// (scanner unavailable — the worker retries the job). Older responses used
// "failed"; keep it so the notice still shows.
const AUTO_EXTRACT_FAILED_STATUSES = ["failed", "blocked"];
// ~15 minutes at the 10 s polling ceiling. A scan that has not settled by then
// is stuck (dead-lettered job); stop polling and tell the planner.
const AUTO_EXTRACT_MAX_POLLS = 90;
// Surface recovery even when every source-list request fails. Poll-count-only
// limits used to leave these uploads waiting indefinitely with no explanation.
export const AUTO_EXTRACT_MAX_WAIT_MS = 120_000;
// A send that was refused (no healthy API target, expired session) is retried
// automatically after this delay, on top of the manual Retry action.
export const AUTO_EXTRACT_RETRY_DELAY_MS = 10_000;

export function useAutoExtraction(
  proposalId: string | null,
  sendMessage: (input: SendInput, targetProposalId?: string) => Promise<boolean>,
  // Source ids the thread already shows an extraction for. A watch resumed from
  // storage (or retried after a refused send that in fact landed) must never
  // start a second run for the same sources.
  extractedSourceIds: string[] = [],
  // Source ids attached to recent chat messages that the thread shows no
  // extraction for. The thread is the durable record: a planner who sent the
  // attachment from another device, a tab on an older build, or a browser
  // that lost its storage still gets the extraction when they open the
  // proposal.
  unextractedAttachmentSourceIds: string[] = [],
) {
  // Storage is browser-only. Hydration must first match the server markup;
  // React then reads the browser snapshot before the restored flow continues.
  const hydrated = useSyncExternalStore(subscribeToHydration, browserSnapshot, serverSnapshot);
  // The watch carries its own proposal id so a send right after lazy proposal
  // creation is tracked even before the hook re-renders with the new id.
  const [watch, setWatch] = useState<{ proposalId: string; sourceIds: string[] } | null>(null);
  const [failedNotices, setFailedNotices] = useState<AutoExtractNotice[]>(() => hydrated && proposalId ? readAutoExtractStore(proposalId).failures ?? [] : []);
  const sendRef = useRef(sendMessage);
  useEffect(() => { sendRef.current = sendMessage; }, [sendMessage]);
  const extractedRef = useRef(extractedSourceIds);
  useEffect(() => { extractedRef.current = extractedSourceIds; }, [extractedSourceIds]);
  const firingRef = useRef(false);
  const pollCount = useRef(0);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (retryTimer.current) clearTimeout(retryTimer.current); }, []);

  // Thread-derived intent: attachments nobody extracted yet become pending
  // unless this browser already handled or is already watching them.
  const unextractedKey = unextractedAttachmentSourceIds.join("|");
  useEffect(() => {
    if (!proposalId || !unextractedKey) return;
    const candidates = unextractedKey.split("|");
    const timer = setTimeout(() => {
      const store = readAutoExtractStore(proposalId);
      const fresh = candidates.filter(id => !store.handled.includes(id) && !store.pending.includes(id));
      const pending = [...new Set([...store.pending, ...fresh])];
      if (pending.length === 0) return;
      if (fresh.length > 0) writeAutoExtractStore(proposalId, { pending, handled: store.handled });
      // During the first-send route handoff, the originating workspace may
      // persist intent after this workspace's initial restore already ran.
      // Existing pending ids still need a live watch, not just a progress UI.
      setWatch(current => {
        if (current?.proposalId === proposalId && pending.every(id => current.sourceIds.includes(id))) return current;
        pollCount.current = 0;
        return current?.proposalId === proposalId
          ? { ...current, sourceIds: [...new Set([...current.sourceIds, ...pending])] }
          : { proposalId, sourceIds: pending };
      });
    }, 0);
    return () => clearTimeout(timer);
  }, [proposalId, unextractedKey]);

  // Resumes a persisted intent after a reload. The setState is deferred to a
  // macrotask so the effect itself never sets state synchronously.
  useEffect(() => {
    if (!proposalId) return;
    const timer = setTimeout(() => {
      const stored = readAutoExtractStore(proposalId);
      setFailedNotices(stored.failures ?? []);
      if (stored.pending.length === 0) return;
      pollCount.current = 0;
      setWatch(current => current ?? { proposalId, sourceIds: stored.pending });
    }, 0);
    return () => clearTimeout(timer);
  }, [proposalId]);

  useEffect(() => {
    if (!watch) return;
    let active = true;
    const startedAt = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      if (!active) return;
      if (document.hidden) { timer = setTimeout(poll, 2_000); return; }
      if (firingRef.current) { timer = setTimeout(poll, 500); return; }
      const result = await withSourceDeadline(listPrivateDocumentSources(watch.proposalId), SCAN_STATUS_TIMEOUT_MS).catch(() => null);
      if (!active) return;
      const timedOut = Date.now() - startedAt >= AUTO_EXTRACT_MAX_WAIT_MS || pollCount.current >= AUTO_EXTRACT_MAX_POLLS;
      if (result?.success || timedOut) {
        const byId = new Map(result?.success ? result.data.map(source => [source.id, source]) : []);
        const failed = watch.sourceIds.filter(id =>
          AUTO_EXTRACT_FAILED_STATUSES.includes(byId.get(id)?.status ?? "") ||
          timedOut);
        if (failed.length > 0) {
          const store = readAutoExtractStore(watch.proposalId);
          const notices: AutoExtractNotice[] = failed.map(id => ({
            sourceId: id,
            filename: byId.get(id)?.originalFilename || "Your attachment",
            reason: byId.get(id)?.status === "blocked" ? "blocked" : timedOut ? "timeout" : "failed",
          }));
          const failures = [...(store.failures ?? []).filter(item => !failed.includes(item.sourceId)), ...notices];
          const remaining = watch.sourceIds.filter(id => !failed.includes(id));
          // Preserve the failure across reloads and keep healthy files in the
          // batch moving. A failed file must not silently cancel every source.
          writeAutoExtractStore(watch.proposalId, { pending: remaining, handled: [...new Set([...store.handled, ...failed])], failures });
          setFailedNotices(failures);
          setWatch(remaining.length ? { ...watch, sourceIds: remaining } : null);
          return;
        }
        if (watch.sourceIds.every(id => byId.get(id)?.status === "ready")) {
          const store = readAutoExtractStore(watch.proposalId);
          const alreadyExtracted = extractedRef.current;
          const toExtract = watch.sourceIds.filter(id => !store.handled.includes(id) && !alreadyExtracted.includes(id));
          // The handled ids are recorded BEFORE the send so a re-render or a
          // reload during the send can never fire the extraction twice.
          writeAutoExtractStore(watch.proposalId, { pending: [], handled: [...store.handled, ...watch.sourceIds] });
          setWatch(null);
          if (toExtract.length > 0 && !firingRef.current) {
            firingRef.current = true;
            void sendRef.current({
              content: "Extracting requirements from the attached files.",
              intent: "extract_requirements",
              sourceIds: toExtract,
            }, watch.proposalId).then((sent) => {
              if (sent) return;
              // Acceptance failed before a run existed (for example while the
              // API had no healthy target). Do not permanently consume these
              // sources: put them back in the pending intent so a reload or
              // the automatic retry below submits them again; the thread's
              // extraction messages guard against a send that did land.
              const latest = readAutoExtractStore(watch.proposalId);
              writeAutoExtractStore(watch.proposalId, {
                pending: [...new Set([...latest.pending, ...toExtract])],
                handled: latest.handled.filter(id => !toExtract.includes(id)),
              });
              if (retryTimer.current) clearTimeout(retryTimer.current);
              retryTimer.current = setTimeout(() => {
                retryTimer.current = null;
                pollCount.current = 0;
                setWatch(current => current ?? { proposalId: watch.proposalId, sourceIds: toExtract });
              }, AUTO_EXTRACT_RETRY_DELAY_MS);
            }).finally(() => { firingRef.current = false; });
          }
          return;
        }
      }
      pollCount.current += 1;
      timer = setTimeout(poll, nextPollDelay(pollCount.current));
    };
    void poll();
    return () => { active = false; if (timer) clearTimeout(timer); };
  }, [watch]);

  const queueAutoExtract = useCallback((targetProposalId: string, sourceIds: string[]) => {
    if (sourceIds.length === 0) return;
    const store = readAutoExtractStore(targetProposalId);
    const fresh = sourceIds.filter(id => !store.handled.includes(id));
    if (fresh.length === 0) return;
    const pending = [...new Set([...store.pending, ...fresh])];
    writeAutoExtractStore(targetProposalId, { pending, handled: store.handled });
    pollCount.current = 0;
    setWatch({ proposalId: targetProposalId, sourceIds: pending });
  }, []);

  const retryFileCheck = useCallback((sourceId: string) => {
    if (!proposalId) return;
    const store = readAutoExtractStore(proposalId);
    if (store.failures?.some(item => item.sourceId === sourceId && item.reason === "blocked")) return;
    const failures = (store.failures ?? []).filter(item => item.sourceId !== sourceId);
    writeAutoExtractStore(proposalId, { ...store, handled: store.handled.filter(id => id !== sourceId), failures });
    setFailedNotices(failures);
    queueAutoExtract(proposalId, [sourceId]);
  }, [proposalId, queueAutoExtract]);

  const continueWithoutFiles = useCallback(() => {
    if (!proposalId) return;
    const store = readAutoExtractStore(proposalId);
    writeAutoExtractStore(proposalId, { ...store, failures: [] });
    setFailedNotices([]);
  }, [proposalId]);

  const skipSources = useCallback((sourceIds: string[]) => {
    if (!proposalId) return;
    if (retryTimer.current) { clearTimeout(retryTimer.current); retryTimer.current = null; }
    const store = readAutoExtractStore(proposalId);
    const pending = store.pending.filter(id => !sourceIds.includes(id));
    writeAutoExtractStore(proposalId, { ...store, pending, handled: [...new Set([...store.handled, ...sourceIds])] });
    setWatch(current => {
      const remaining = current?.sourceIds.filter(id => !sourceIds.includes(id)) ?? [];
      return current && remaining.length ? { ...current, sourceIds: remaining } : null;
    });
  }, [proposalId]);

  // A source that no longer exists (it was removed from the rail) must leave
  // the pending extraction selection, in memory and in the persisted intent,
  // or the watch would wait forever for a scan that can never become ready.
  const dropSource = useCallback((sourceId: string) => {
    setWatch(current => {
      if (!current) return current;
      const remaining = current.sourceIds.filter(id => id !== sourceId);
      return remaining.length > 0 ? { ...current, sourceIds: remaining } : null;
    });
    if (!proposalId) return;
    const store = readAutoExtractStore(proposalId);
    if (!store.pending.includes(sourceId)) return;
    writeAutoExtractStore(proposalId, { pending: store.pending.filter(id => id !== sourceId), handled: store.handled });
  }, [proposalId]);

  // Cover the first render of a restored attachment too, before the effects
  // resume its watch. Otherwise the empty event-name question flashes first.
  const stored = hydrated && proposalId ? readAutoExtractStore(proposalId) : { pending: [], handled: [] };
  const waitingIds = [...new Set([...stored.pending, ...unextractedAttachmentSourceIds.filter(id => !stored.handled.includes(id))])];
  const visibleFailures = hydrated ? stored.failures ?? failedNotices : [];
  return { queueAutoExtract, dropSource, retryFileCheck, continueWithoutFiles, skipSources, autoScanning: watch !== null || waitingIds.length > 0, scanCount: watch?.sourceIds.length ?? waitingIds.length, failedNotices: visibleFailures };
}
