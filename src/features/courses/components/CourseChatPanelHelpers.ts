import { useEffect, useRef } from "react";
import type React from "react";
import type { TutorMode } from "@/contracts";
import {
  DEFAULT_CHAT_RUNTIME_OPTIONS,
  consumeStatefulContinuationStream,
  type ChatProviderOption,
  type ChatRuntimeOptions,
  type HarnessStatefulResumeDetail,
} from "@/features/chat";
import {
  createCourseChatSessionApi,
  deleteCourseChatSessionApi,
  getCourseChatSessionApi,
  listCourseChatActiveRunsApi,
  switchCourseChatBranchApi,
} from "../api";
import type {
  CourseChatMessage,
  CourseChatSessionSummary,
} from "../schemas";

async function fetchCourseChatProviders(): Promise<ChatProviderOption[]> {
  try {
    const res = await fetch("/api/settings/providers");
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.providers)
      ? (data.providers as ChatProviderOption[])
      : [];
  } catch {
    return [];
  }
}

export async function runCourseStatefulResume(params: {
  abortRef: React.RefObject<AbortController | null>;
  detail: HarnessStatefulResumeDetail;
  activeSessionId: string | null;
  locale: "vi" | "en";
  setStreaming: React.Dispatch<React.SetStateAction<boolean>>;
  setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
  setMessages: React.Dispatch<React.SetStateAction<CourseChatMessage[]>>;
  scrollEndRef: React.RefObject<HTMLDivElement | null>;
  loadSessionDetail: (sid: string) => Promise<void>;
}) {
  const {
    detail,
    activeSessionId,
    locale,
    setStreaming,
    setErrorMsg,
    setMessages,
    scrollEndRef,
    loadSessionDetail,
  } = params;
  const sid = detail.sessionId || activeSessionId;
  if (!sid || sid !== activeSessionId || params.abortRef.current) return;
  setStreaming(true);
  setErrorMsg(null);
  const ctrl = new AbortController();
  params.abortRef.current = ctrl;
  try {
    const res = await consumeStatefulContinuationStream({
      detail,
      locale,
      signal: ctrl.signal,
      setMessages,
      onChunk: () => scrollEndRef.current?.scrollIntoView({ behavior: "auto" }),
    });
    if (!ctrl.signal.aborted && res.error) setErrorMsg(res.error);
    if (!ctrl.signal.aborted) {
      params.abortRef.current = null;
      setStreaming(false);
      await loadSessionDetail(sid);
    }
  } catch (err) {
    if (!ctrl.signal.aborted) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  } finally {
    if (params.abortRef.current === ctrl) {
      params.abortRef.current = null;
      setStreaming(false);
    }
  }
}

export async function reconnectCourseChatRun(params: {
  courseId: string;
  sessionId: string;
  seq: number;
  sessionLoadSeqRef: React.MutableRefObject<number>;
  abortRef: React.MutableRefObject<AbortController | null>;
  setReconnecting: React.Dispatch<React.SetStateAction<boolean>>;
  setStreaming: React.Dispatch<React.SetStateAction<boolean>>;
  setMessages: React.Dispatch<React.SetStateAction<CourseChatMessage[]>>;
  consumeResponseIntoMessage: (
    res: Response,
    assistantId: string,
    sessionId: string,
    controller: AbortController,
    refresh: boolean
  ) => Promise<void>;
}) {
  const {
    courseId,
    sessionId,
    seq,
    sessionLoadSeqRef,
    abortRef,
    setReconnecting,
    setStreaming,
    setMessages,
    consumeResponseIntoMessage,
  } = params;
  const controller = new AbortController();
  try {
    const { runs } = await listCourseChatActiveRunsApi(courseId, sessionId);
    if (seq !== sessionLoadSeqRef.current || runs.length === 0 || abortRef.current) return;
    const activeRun = runs[0];
    setReconnecting(true);
    setStreaming(true);
    abortRef.current = controller;

    setMessages((prev) => {
      if (prev.some((m) => m.id === activeRun.assistantId)) return prev;
      return [
        ...prev,
        {
          id: activeRun.assistantId,
          role: "assistant",
          content: "",
          citations: [],
          parts: [],
        },
      ];
    });

    const res = await fetch(
      `/api/courses/${encodeURIComponent(courseId)}/sessions/${encodeURIComponent(sessionId)}/runs?runId=${encodeURIComponent(activeRun.runId)}`,
      { method: "POST", signal: controller.signal }
    );
    if (!res.ok && seq === sessionLoadSeqRef.current && !controller.signal.aborted) {
      const detail = await getCourseChatSessionApi(courseId, sessionId);
      if (!controller.signal.aborted && seq === sessionLoadSeqRef.current) setMessages(detail.session.messages);
    } else if (res.ok && seq === sessionLoadSeqRef.current) {
      await consumeResponseIntoMessage(
        res,
        activeRun.assistantId,
        sessionId,
        controller,
        false
      );
    }
  } catch {
    // non-fatal on reconnect
  } finally {
    if (seq === sessionLoadSeqRef.current && controller.signal.aborted) setReconnecting(false);
    if (abortRef.current === controller) {
      setReconnecting(false);
      setStreaming(false);
      abortRef.current = null;
    }
  }
}

export async function loadCourseChatSession(params: {
  courseId: string;
  sessionId: string;
  sessionLoadSeqRef: React.MutableRefObject<number>;
  activeSessionIdRef: React.MutableRefObject<string | null>;
  setActiveSessionId: React.Dispatch<React.SetStateAction<string | null>>;
  setMode: React.Dispatch<React.SetStateAction<TutorMode>>;
  setSelectedProviderId: React.Dispatch<React.SetStateAction<string>>;
  setRuntimeOptions: React.Dispatch<React.SetStateAction<ChatRuntimeOptions>>;
  setMessages: React.Dispatch<React.SetStateAction<CourseChatMessage[]>>;
  setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
  onReconnect: (sessionId: string, seq: number) => void;
}) {
  const {
    courseId,
    sessionId,
    sessionLoadSeqRef,
    activeSessionIdRef,
    setActiveSessionId,
    setMode,
    setSelectedProviderId,
    setRuntimeOptions,
    setMessages,
    setErrorMsg,
    onReconnect,
  } = params;
  const seq = ++sessionLoadSeqRef.current;
  try {
    const res = await getCourseChatSessionApi(courseId, sessionId);
    if (seq !== sessionLoadSeqRef.current) return;
    activeSessionIdRef.current = res.session.id;
    setActiveSessionId(res.session.id);
    setMode(res.session.mode);
    setSelectedProviderId(res.session.providerId ?? "");
    setRuntimeOptions({
      ...DEFAULT_CHAT_RUNTIME_OPTIONS,
      ...(res.session.settings ?? {}),
    });
    setMessages(res.session.messages);
    onReconnect(res.session.id, seq);
  } catch (err) {
    if (seq !== sessionLoadSeqRef.current) return;
    setErrorMsg(
      err instanceof Error ? err.message : "Failed to load chat session"
    );
  }
}

export async function createNewCourseChatSession(params: {
  courseId: string;
  locale: "vi" | "en";
  mode: TutorMode;
  selectedDocIds: string[];
  selectedProviderId: string;
  runtimeOptions: ChatRuntimeOptions;
  sessionLoadSeqRef: React.MutableRefObject<number>;
  activeSessionIdRef: React.MutableRefObject<string | null>;
  setActiveSessionId: React.Dispatch<React.SetStateAction<string | null>>;
  setMessages: React.Dispatch<React.SetStateAction<CourseChatMessage[]>>;
  setSessions: React.Dispatch<React.SetStateAction<CourseChatSessionSummary[]>>;
  setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
  refreshSessions: (selectFirst?: boolean) => Promise<void>;
}) {
  const {
    courseId,
    locale,
    mode,
    selectedDocIds,
    selectedProviderId,
    runtimeOptions,
    sessionLoadSeqRef,
    activeSessionIdRef,
    setActiveSessionId,
    setMessages,
    setSessions,
    setErrorMsg,
    refreshSessions,
  } = params;
  setErrorMsg(null);
  try {
    const res = await createCourseChatSessionApi(courseId, {
      title: locale === "vi" ? "Cuộc trò chuyện mới" : "New Chat",
      mode,
      selectedDocIds,
      providerId: selectedProviderId || null,
      settings: runtimeOptions,
    });
    sessionLoadSeqRef.current += 1;
    activeSessionIdRef.current = res.session.id;
    setActiveSessionId(res.session.id);
    setMessages([]);
    setSessions((prev) =>
      prev.some((s) => s.id === res.session.id) ? prev : [res.session, ...prev]
    );
    await refreshSessions(false);
  } catch (err) {
    setErrorMsg(
      err instanceof Error ? err.message : "Failed to create chat session"
    );
  }
}

export async function removeCourseChatSession(params: {
  courseId: string;
  activeSessionId: string;
  sessions: CourseChatSessionSummary[];
  sessionLoadSeqRef: React.MutableRefObject<number>;
  activeSessionIdRef: React.MutableRefObject<string | null>;
  setSessions: React.Dispatch<React.SetStateAction<CourseChatSessionSummary[]>>;
  setActiveSessionId: React.Dispatch<React.SetStateAction<string | null>>;
  setMessages: React.Dispatch<React.SetStateAction<CourseChatMessage[]>>;
  setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
  loadSessionDetail: (sessionId: string) => Promise<void>;
}) {
  const {
    courseId,
    activeSessionId,
    sessions,
    sessionLoadSeqRef,
    activeSessionIdRef,
    setSessions,
    setActiveSessionId,
    setMessages,
    setErrorMsg,
    loadSessionDetail,
  } = params;
  try {
    await deleteCourseChatSessionApi(courseId, activeSessionId);
    const next = sessions.filter((s) => s.id !== activeSessionId);
    setSessions(next);
    if (next.length > 0) {
      await loadSessionDetail(next[0].id);
    } else {
      sessionLoadSeqRef.current += 1;
      activeSessionIdRef.current = null;
      setActiveSessionId(null);
      setMessages([]);
    }
  } catch (err) {
    setErrorMsg(
      err instanceof Error ? err.message : "Failed to delete session"
    );
  }
}

export async function switchSessionBranch(params: {
  courseId: string;
  sessionId: string;
  targetMessageId: string;
  setMessages: React.Dispatch<React.SetStateAction<CourseChatMessage[]>>;
  setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
}) {
  try {
    const res = await switchCourseChatBranchApi(
      params.courseId,
      params.sessionId,
      params.targetMessageId
    );
    params.setMessages(res.session.messages);
  } catch (err) {
    params.setErrorMsg(
      err instanceof Error ? err.message : "Failed to switch branch"
    );
  }
}

export function useCourseChatLifecycleEffects(params: {
  courseId: string;
  active: boolean;
  loadingSessions: boolean;
  streaming: boolean;
  pendingPrompt?: { id: number; text: string } | null;
  onPendingPromptConsumed?: () => void;
  abortRef: React.MutableRefObject<AbortController | null>;
  sendingRef: React.MutableRefObject<boolean>;
  activeSessionIdRef: React.MutableRefObject<string | null>;
  sessionLoadSeqRef: React.MutableRefObject<number>;
  reconnectActiveRunRef: React.MutableRefObject<(sessionId: string, seq: number) => Promise<void>>;
  refreshSessionsRef: React.MutableRefObject<(selectFirst?: boolean) => Promise<void>>;
  setProviders: React.Dispatch<React.SetStateAction<ChatProviderOption[]>>;
  setLoadingSessions: React.Dispatch<React.SetStateAction<boolean>>;
  setMessages: React.Dispatch<React.SetStateAction<CourseChatMessage[]>>;
  setActiveSessionId: React.Dispatch<React.SetStateAction<string | null>>;
  setInput: React.Dispatch<React.SetStateAction<string>>;
}) {
  const {
    courseId, active, loadingSessions, streaming, pendingPrompt, onPendingPromptConsumed,
    abortRef, sendingRef, activeSessionIdRef, sessionLoadSeqRef, reconnectActiveRunRef,
    refreshSessionsRef, setProviders, setLoadingSessions, setMessages, setActiveSessionId, setInput,
  } = params;

  useEffect(() => {
    let cancelled = false;
    void fetchCourseChatProviders().then((list) => {
      if (!cancelled && list.length > 0) setProviders(list);
    });
    return () => { cancelled = true; };
  }, [setProviders]);

  useEffect(() => () => {
    sessionLoadSeqRef.current += 1;
    abortRef.current?.abort();
  }, [abortRef, courseId, sessionLoadSeqRef]);

  const prevActiveRef = useRef(active);
  useEffect(() => {
    const wasActive = prevActiveRef.current;
    prevActiveRef.current = active;
    if (!active) {
      abortRef.current?.abort();
    } else if (!wasActive && activeSessionIdRef.current && !sendingRef.current) {
      void reconnectActiveRunRef.current(activeSessionIdRef.current, sessionLoadSeqRef.current);
    }
  }, [active, abortRef, activeSessionIdRef, sendingRef, sessionLoadSeqRef, reconnectActiveRunRef]);

  useEffect(() => {
    sessionLoadSeqRef.current += 1;
    activeSessionIdRef.current = null;
    setLoadingSessions(true);
    setMessages([]);
    setActiveSessionId(null);
    void refreshSessionsRef.current(true);
  }, [courseId, sessionLoadSeqRef, activeSessionIdRef, setLoadingSessions, setMessages, setActiveSessionId, refreshSessionsRef]);

  const consumedPromptIdRef = useRef<number>(0);
  useEffect(() => {
    if (
      pendingPrompt &&
      pendingPrompt.id !== consumedPromptIdRef.current &&
      !loadingSessions &&
      !streaming &&
      !sendingRef.current
    ) {
      consumedPromptIdRef.current = pendingPrompt.id;
      onPendingPromptConsumed?.();
      setInput(pendingPrompt.text);
    }
  }, [pendingPrompt, loadingSessions, streaming, sendingRef, onPendingPromptConsumed, setInput]);
}
