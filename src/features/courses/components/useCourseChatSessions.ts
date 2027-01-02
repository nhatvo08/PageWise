"use client";

import { useCallback, useRef } from "react";
import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type { TutorMode } from "@/contracts";
import type { ChatProviderOption, ChatRuntimeOptions } from "@/features/chat";
import { listCourseChatSessionsApi } from "../api";
import type { CourseChatMessage, CourseChatSessionSummary } from "../schemas";
import {
  createNewCourseChatSession,
  loadCourseChatSession,
  reconnectCourseChatRun,
  removeCourseChatSession,
  useCourseChatLifecycleEffects,
} from "./CourseChatPanelHelpers";

interface CourseChatSessionControlsParams {
  courseId: string;
  locale: "vi" | "en";
  active: boolean;
  streaming: boolean;
  loadingSessions: boolean;
  sessions: CourseChatSessionSummary[];
  activeSessionId: string | null;
  mode: TutorMode;
  selectedDocIds: string[];
  selectedProviderId: string;
  runtimeOptions: ChatRuntimeOptions;
  pendingPrompt?: { id: number; text: string } | null;
  onPendingPromptConsumed?: () => void;
  abortRef: MutableRefObject<AbortController | null>;
  sendingRef: MutableRefObject<boolean>;
  activeSessionIdRef: MutableRefObject<string | null>;
  sessionLoadSeqRef: MutableRefObject<number>;
  setSessions: Dispatch<SetStateAction<CourseChatSessionSummary[]>>;
  setActiveSessionId: Dispatch<SetStateAction<string | null>>;
  setLoadingSessions: Dispatch<SetStateAction<boolean>>;
  setReconnecting: Dispatch<SetStateAction<boolean>>;
  setMode: Dispatch<SetStateAction<TutorMode>>;
  setSelectedProviderId: Dispatch<SetStateAction<string>>;
  setRuntimeOptions: Dispatch<SetStateAction<ChatRuntimeOptions>>;
  setMessages: Dispatch<SetStateAction<CourseChatMessage[]>>;
  setStreaming: Dispatch<SetStateAction<boolean>>;
  setErrorMsg: Dispatch<SetStateAction<string | null>>;
  setProviders: Dispatch<SetStateAction<ChatProviderOption[]>>;
  setInput: Dispatch<SetStateAction<string>>;
  consumeResponseIntoMessage: Parameters<typeof reconnectCourseChatRun>[0]["consumeResponseIntoMessage"];
}

function useCourseSessionLoaders(params: CourseChatSessionControlsParams) {
  const {
    courseId,
    abortRef,
    activeSessionIdRef,
    sessionLoadSeqRef,
    setSessions,
    setActiveSessionId,
    setLoadingSessions,
    setReconnecting,
    setMode,
    setSelectedProviderId,
    setRuntimeOptions,
    setMessages,
    setStreaming,
    setErrorMsg,
    consumeResponseIntoMessage,
  } = params;

  const reconnectActiveRun = useCallback(
    (sessionId: string, seq: number) =>
      reconnectCourseChatRun({
        courseId,
        sessionId,
        seq,
        sessionLoadSeqRef,
        abortRef,
        setReconnecting,
        setStreaming,
        setMessages,
        consumeResponseIntoMessage,
      }),
    [abortRef, consumeResponseIntoMessage, courseId, sessionLoadSeqRef, setMessages, setReconnecting, setStreaming]
  );

  const reconnectActiveRunRef = useRef(reconnectActiveRun);
  reconnectActiveRunRef.current = reconnectActiveRun;

  const loadSessionDetail = useCallback(
    (sessionId: string) => {
      abortRef.current?.abort();
      return loadCourseChatSession({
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
        onReconnect: (id, seq) => {
          void reconnectActiveRun(id, seq);
        },
      });
    },
    [
      abortRef,
      activeSessionIdRef,
      courseId,
      reconnectActiveRun,
      sessionLoadSeqRef,
      setActiveSessionId,
      setErrorMsg,
      setMessages,
      setMode,
      setRuntimeOptions,
      setSelectedProviderId,
    ]
  );

  const refreshSeq = useRef(0);
  const refreshSessions = useCallback(
    async (selectFirst = false) => {
      const requestId = ++refreshSeq.current;
      try {
        const res = await listCourseChatSessionsApi(courseId);
        if (requestId !== refreshSeq.current) return;
        setSessions(res.sessions);
        if (selectFirst && res.sessions.length > 0 && !activeSessionIdRef.current) {
          await loadSessionDetail(res.sessions[0].id);
        }
      } catch {
        // Non-fatal on initial load
      } finally {
        if (requestId === refreshSeq.current) setLoadingSessions(false);
      }
    },
    [activeSessionIdRef, courseId, loadSessionDetail, setLoadingSessions, setSessions]
  );

  const refreshSessionsRef = useRef(refreshSessions);
  refreshSessionsRef.current = refreshSessions;

  return { reconnectActiveRunRef, loadSessionDetail, refreshSessions, refreshSessionsRef };
}

export function useCourseChatSessionControls(params: CourseChatSessionControlsParams) {
  const {
    courseId,
    locale,
    active,
    streaming,
    loadingSessions,
    sessions,
    activeSessionId,
    mode,
    selectedDocIds,
    selectedProviderId,
    runtimeOptions,
    pendingPrompt,
    onPendingPromptConsumed,
    abortRef,
    sendingRef,
    activeSessionIdRef,
    sessionLoadSeqRef,
    setSessions,
    setActiveSessionId,
    setLoadingSessions,
    setMessages,
    setErrorMsg,
    setProviders,
    setInput,
  } = params;

  const { reconnectActiveRunRef, loadSessionDetail, refreshSessions, refreshSessionsRef } =
    useCourseSessionLoaders(params);

  useCourseChatLifecycleEffects({
    courseId,
    active,
    loadingSessions,
    streaming,
    pendingPrompt,
    onPendingPromptConsumed,
    abortRef,
    sendingRef,
    activeSessionIdRef,
    sessionLoadSeqRef,
    reconnectActiveRunRef,
    refreshSessionsRef,
    setProviders,
    setLoadingSessions,
    setMessages,
    setActiveSessionId,
    setInput,
  });

  const handleNewChat = () => {
    if (streaming || sendingRef.current) return;
    void createNewCourseChatSession({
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
    });
  };

  const handleDeleteSession = () => {
    if (!activeSessionId || streaming || sendingRef.current) return;
    void removeCourseChatSession({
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
    });
  };

  return {
    loadSessionDetail,
    refreshSessionsRef,
    handleNewChat,
    handleDeleteSession,
  };
}
