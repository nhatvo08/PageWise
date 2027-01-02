import { useEffect } from "react";
import {
  DEFAULT_CHAT_RUNTIME_OPTIONS, type ChatRuntimeOptions, type ChatSessionItem,
} from "../schemas";
import { translations } from "@/lib/i18n/translations";
import { consumeChatReply } from "../stream-reply";
import type { ReaderChatState } from "./useReaderChatState";

// Deduplicates initial session fetch/creation per documentId across React 19 StrictMode remounts
const inFlightSessionInit = new Map<string, Promise<{
  sessions: ChatSessionItem[];
  running: string[];
} | null>>();

function fetchOrCreateDocumentSessions(
  documentId: string,
  locale: "vi" | "en"
): Promise<{ sessions: ChatSessionItem[]; running: string[] } | null> {
  const existing = inFlightSessionInit.get(documentId);
  if (existing) return existing;

  const promise = (async () => {
    const res = await fetch(`/api/ai/sessions?documentId=${encodeURIComponent(documentId)}`);
    if (!res.ok) return null;
    const data = await res.json();
    const running: string[] = Array.isArray(data.runningSessionIds) ? data.runningSessionIds : [];
    const list: ChatSessionItem[] = data.sessions || [];
    if (list.length > 0) return { sessions: list, running };

    const createRes = await fetch("/api/ai/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        documentId,
        title: locale === "vi" ? "Hỏi đáp chính" : "Main Chat",
      }),
    });
    if (!createRes.ok) return null;
    const created = await createRes.json();
    return created?.session ? { sessions: [created.session], running } : null;
  })().finally(() => {
    inFlightSessionInit.delete(documentId);
  });

  inFlightSessionInit.set(documentId, promise);
  return promise;
}

async function reconnectActiveRun(opts: {
  runId: string;
  assistantId: string;
  targetSessionId: string;
  isCancelled: () => boolean;
  abortControllerRef: ReaderChatState["abortControllerRef"];
  isStreamingRef: ReaderChatState["isStreamingRef"];
  activeSessionIdRef: ReaderChatState["activeSessionIdRef"];
  localeRef: ReaderChatState["localeRef"];
  setStreaming: ReaderChatState["setStreaming"];
  setMessages: ReaderChatState["setMessages"];
  setErrorMsg: ReaderChatState["setErrorMsg"];
  setRunningSessionIds: ReaderChatState["setRunningSessionIds"];
}) {
  const {
    runId, assistantId, targetSessionId, isCancelled, abortControllerRef, isStreamingRef,
    activeSessionIdRef, localeRef, setStreaming, setMessages, setErrorMsg, setRunningSessionIds,
  } = opts;
  const ctrl = new AbortController();
  abortControllerRef.current = ctrl;
  isStreamingRef.current = true;
  setStreaming(true);
  setMessages((prev) =>
    prev.some((m) => m.id === assistantId)
      ? prev
      : [...prev, { id: assistantId, role: "assistant", content: "", citations: [] }]
  );
  try {
    const runRes = await fetch(
      `/api/ai/chat?runId=${encodeURIComponent(runId)}`,
      { signal: ctrl.signal }
    );
    if (runRes.ok) {
      // Replay may include old navigation and UI actions. Restore the message only.
      const reply = await consumeChatReply(runRes, {
        initialId: assistantId,
        locale: localeRef.current,
        signal: ctrl.signal,
        onUpdate: (snapshot) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, ...snapshot } : m))
          );
        },
      });
      if (reply.error && !ctrl.signal.aborted) setErrorMsg(reply.error);
    }
    ctrl.signal.throwIfAborted();
    if (activeSessionIdRef.current === targetSessionId && !isCancelled()) {
      const finalRes = await fetch(
        `/api/ai/sessions?sessionId=${encodeURIComponent(targetSessionId)}`,
        { signal: ctrl.signal }
      );
      if (!finalRes.ok) throw new Error();
      const finalData = await finalRes.json();
      if (
        !ctrl.signal.aborted &&
        !isCancelled() && Array.isArray(finalData?.messages) && !finalData.activeRuns?.length &&
        activeSessionIdRef.current === targetSessionId
      ) {
        setMessages(finalData.messages);
      }
    }
  } catch {
    if (!ctrl.signal.aborted) {
      setErrorMsg(translations[localeRef.current].chatInterrupted);
      setMessages((prev) =>
        prev.filter((msg) => msg.id !== assistantId || msg.content || msg.parts?.length)
      );
    }
  } finally {
    if (abortControllerRef.current === ctrl) {
      abortControllerRef.current = null;
      setRunningSessionIds((prev) => {
        const next = new Set(prev);
        next.delete(targetSessionId);
        return next;
      });
      isStreamingRef.current = false;
      setStreaming(false);
    }
  }
}

function useInitReaderSessions({
  cancelPendingAsync, resetComposerContext, lastUserSelectionRef, sessionsRef,
  activeSessionIdRef, setRunningSessionIds, setLoadedSessionId, setLoadError, setSessions,
  setActiveSessionId, setMessages, setFollowups, setAttachedSelection, setAttachedImage,
  setAttachments, setPageSnapshot, setPinnedContexts, setErrorMsg, setIsEditingTitle, setScope,
  lastNonSelectionScopeRef, documentId, localeRef, listRetry,
}: ReaderChatState) {
  useEffect(() => {
    cancelPendingAsync();
    resetComposerContext();
    lastUserSelectionRef.current = null;
    sessionsRef.current = [];
    activeSessionIdRef.current = "";
    setRunningSessionIds(new Set());
    setLoadedSessionId("");
    setLoadError(null);
    setSessions([]);
    setActiveSessionId("");
    setMessages([]);
    setFollowups([]);
    setAttachedSelection(null);
    setAttachedImage(null);
    setAttachments([]);
    setPageSnapshot(null);
    setPinnedContexts([]);
    setErrorMsg(null);
    setIsEditingTitle(false);
    setScope((prev) =>
      prev === "selection" ? lastNonSelectionScopeRef.current : prev
    );

    let cancelled = false;
    async function initSessions() {
      const result = await fetchOrCreateDocumentSessions(documentId, localeRef.current).catch(
        () => null
      );
      if (cancelled) return;
      if (!result) {
        setLoadError("list");
        return;
      }
      const { sessions: list, running } = result;
      setRunningSessionIds(new Set(running));
      sessionsRef.current = list;
      setSessions(list);
      setActiveSessionId((prev) =>
        list.some((s) => s.id === prev) ? prev : list[0].id
      );
    }
    void initSessions();
    return () => {
      cancelled = true;
    };
  }, [
    documentId, listRetry, cancelPendingAsync, resetComposerContext, lastUserSelectionRef,
    sessionsRef, activeSessionIdRef, setRunningSessionIds, setLoadedSessionId, setLoadError,
    setSessions, setActiveSessionId, setMessages, setFollowups, setAttachedSelection,
    setAttachedImage, setAttachments, setPageSnapshot, setPinnedContexts, setErrorMsg,
    setIsEditingTitle, setScope, lastNonSelectionScopeRef, localeRef,
  ]);
}

function useLoadReaderSessionMessages({
  abortControllerRef, activeSessionId, activeSessionIdRef, defaultAutoApproveRef,
  isStreamingRef, localeRef, messageRetry, sessionsRef, setCustomSystemPrompt, setErrorMsg,
  setFollowups, setIsEditingTitle, setLoadError, setLoadedSessionId, setMessages,
  setPinnedContexts, setRunningSessionIds, setRuntimeOptions, setStreaming, setTutorMode,
}: ReaderChatState) {
  // Load messages when activeSessionId changes, reconnecting to any active background run
  useEffect(() => {
    if (!activeSessionId) return;
    setLoadedSessionId("");
    setLoadError(null);
    setIsEditingTitle(false);
    setFollowups([]);
    const sess = sessionsRef.current.find((s) => s.id === activeSessionId);
    if (sess?.mode) setTutorMode(sess.mode);
    setCustomSystemPrompt(sess?.customSystemPrompt ?? "");
    const nextRuntime: ChatRuntimeOptions = {
      ...DEFAULT_CHAT_RUNTIME_OPTIONS,
      autoApproveSafeWrites: defaultAutoApproveRef.current,
      ...(sess?.settings ?? {}),
    };
    setRuntimeOptions(nextRuntime);
    setPinnedContexts(
      Array.isArray(nextRuntime.pinnedContexts) ? nextRuntime.pinnedContexts : []
    );

    let cancelled = false;
    const targetSessionId = activeSessionId;
    const request = new AbortController();
    fetch(`/api/ai/sessions?sessionId=${encodeURIComponent(targetSessionId)}`, {
      signal: request.signal,
    })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(async (data) => {
        if (!Array.isArray(data?.messages)) throw new Error("Invalid session");
        if (
          cancelled ||
          isStreamingRef.current ||
          activeSessionIdRef.current !== targetSessionId
        ) {
          return;
        }
        setMessages(data.messages);
        setLoadedSessionId(targetSessionId);

        // Reconnect to a still-running background stream if the user switched tabs/sessions
        const activeRuns = Array.isArray(data.activeRuns) ? data.activeRuns : [];
        const firstRun = activeRuns[0] as
          | { runId?: string; assistantId?: string }
          | undefined;
        if (
          firstRun?.runId &&
          firstRun.assistantId &&
          activeSessionIdRef.current === targetSessionId &&
          !isStreamingRef.current
        ) {
          await reconnectActiveRun({
            runId: firstRun.runId,
            assistantId: firstRun.assistantId,
            targetSessionId,
            isCancelled: () => cancelled,
            abortControllerRef,
            isStreamingRef,
            activeSessionIdRef,
            localeRef,
            setStreaming,
            setMessages,
            setErrorMsg,
            setRunningSessionIds,
          });
        }
      })
      .catch(() => {
        if (
          !cancelled &&
          activeSessionIdRef.current === targetSessionId &&
          !isStreamingRef.current
        ) {
          setLoadError("messages");
        }
      });
    return () => {
      cancelled = true;
      request.abort();
    };
  }, [
    abortControllerRef, activeSessionId, activeSessionIdRef, defaultAutoApproveRef,
    isStreamingRef, localeRef, messageRetry, sessionsRef, setCustomSystemPrompt, setErrorMsg,
    setFollowups, setIsEditingTitle, setLoadError, setLoadedSessionId, setMessages,
    setPinnedContexts, setRunningSessionIds, setRuntimeOptions, setStreaming, setTutorMode,
  ]);
}

export function useReaderSessionHistory(state: ReaderChatState) {
  useInitReaderSessions(state);
  useLoadReaderSessionMessages(state);
}
