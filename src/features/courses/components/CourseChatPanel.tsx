"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { useEventCallback } from "@/shared/useEventCallback";
import type { TutorMode } from "@/contracts";
import {
  DEFAULT_CHAT_RUNTIME_OPTIONS,
  type ChatProviderOption,
  type ChatRuntimeOptions,
  type WorkspaceUiAction,
} from "@/features/chat";
import {
  createCourseChatSessionApi,
  deleteCourseChatSessionApi,
  getCourseChatSessionApi,
  listCourseChatActiveRunsApi,
  listCourseChatSessionsApi,
  switchCourseChatBranchApi,
  updateCourseChatSessionApi,
} from "../api";
import type {
  CourseChatMessage,
  CourseChatSessionSummary,
  CourseDetail,
  CourseOverview,
  CrossDocCitation,
} from "../schemas";
import { CourseChatComposer } from "./CourseChatComposer";
import { CourseChatHeader } from "./CourseChatHeader";
import { CourseConversation } from "./CourseConversation";
import { useCourseSend } from "./useCourseSend";

interface CourseChatPanelProps {
  course: CourseDetail;
  selectedDocIds: string[];
  active?: boolean;
  pendingPrompt?: { id: number; text: string } | null;
  onPendingPromptConsumed?: () => void;
  onOverviewUpdated: (overview: CourseOverview) => void;
  onInspectCitation: (citation: CrossDocCitation) => void;
  onPinToStudio: (payload: {
    title: string;
    contentMarkdown: string;
    citations: CrossDocCitation[];
  }) => Promise<void>;
  onCourseUiAction?: (action: WorkspaceUiAction) => void;
  onCourseStudioSaved?: (itemId?: string) => void;
}

export function CourseChatPanel({
  course,
  selectedDocIds,
  active = true,
  pendingPrompt,
  onPendingPromptConsumed,
  onOverviewUpdated,
  onInspectCitation,
  onPinToStudio,
  onCourseUiAction,
  onCourseStudioSaved,
}: CourseChatPanelProps) {
  const { locale } = useApp();
  const [sessions, setSessions] = useState<CourseChatSessionSummary[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [reconnecting, setReconnecting] = useState(false);
  const [messages, setMessages] = useState<CourseChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<TutorMode>("standard");
  const [providers, setProviders] = useState<ChatProviderOption[]>([]);
  const [selectedProviderId, setSelectedProviderId] = useState("");
  const [runtimeOptions, setRuntimeOptions] = useState<ChatRuntimeOptions>(() => ({
    ...DEFAULT_CHAT_RUNTIME_OPTIONS,
  }));
  const [streaming, setStreaming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set());

  const abortRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const sendingRef = useRef(false);
  const activeSessionIdRef = useRef<string | null>(null);
  const sessionLoadSeqRef = useRef(0);

  const hasDocuments = course.documents.length > 0;

  // Load configured AI providers for model selector popover
  useEffect(() => {
    let cancelled = false;
    fetch("/api/settings/providers")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.providers)) {
          setProviders(data.providers as ChatProviderOption[]);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    []
  );

  const prevActiveRef = useRef(active);
  useEffect(() => {
    const wasActive = prevActiveRef.current;
    prevActiveRef.current = active;
    if (!active) {
      abortRef.current?.abort();
    } else if (!wasActive && activeSessionIdRef.current && !sendingRef.current) {
      const seq = sessionLoadSeqRef.current;
      void reconnectActiveRunRef.current(activeSessionIdRef.current, seq);
    }
  }, [active]);

  const { sendMessage, stopGeneration, consumeResponseIntoMessage } = useCourseSend({
    input,
    streaming,
    sendingRef,
    hasDocuments,
    selectedDocIds,
    setErrorMsg,
    locale,
    setInput,
    activeSessionIdRef,
    activeSessionId,
    course,
    mode,
    selectedProviderId,
    runtimeOptions,
    sessionLoadSeqRef,
    setActiveSessionId,
    setSessions,
    messages,
    setMessages,
    setStreaming,
    abortRef,
    scrollEndRef,
    refreshSessions: async (selectFirst = false) => {
      await refreshSessionsRef.current(selectFirst);
    },
    onCourseUiAction,
  });

  const reconnectActiveRun = useCallback(
    async (sessionId: string, seq: number) => {
      try {
        const { runs } = await listCourseChatActiveRunsApi(course.id, sessionId);
        if (seq !== sessionLoadSeqRef.current || runs.length === 0) return;
        const activeRun = runs[0];
        setReconnecting(true);
        setStreaming(true);
        const controller = new AbortController();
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
          `/api/courses/${encodeURIComponent(course.id)}/sessions/${encodeURIComponent(sessionId)}/runs?runId=${encodeURIComponent(activeRun.runId)}`,
          { method: "POST", signal: controller.signal }
        );
        if (res.ok && seq === sessionLoadSeqRef.current) {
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
        setReconnecting(false);
        setStreaming(false);
        abortRef.current = null;
      }
    },
    [consumeResponseIntoMessage, course.id]
  );

  const reconnectActiveRunRef = useRef(reconnectActiveRun);
  reconnectActiveRunRef.current = reconnectActiveRun;

  const loadSessionDetail = useCallback(
    async (sessionId: string) => {
      const seq = ++sessionLoadSeqRef.current;
      try {
        const res = await getCourseChatSessionApi(course.id, sessionId);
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
        void reconnectActiveRun(res.session.id, seq);
      } catch (err) {
        if (seq !== sessionLoadSeqRef.current) return;
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to load chat session"
        );
      }
    },
    [course.id, reconnectActiveRun]
  );

  const refreshSessions = useCallback(
    async (selectFirst = false) => {
      try {
        const res = await listCourseChatSessionsApi(course.id);
        setSessions(res.sessions);
        if (
          selectFirst &&
          res.sessions.length > 0 &&
          !activeSessionIdRef.current
        ) {
          await loadSessionDetail(res.sessions[0].id);
        }
      } catch {
        // Non-fatal on initial load
      } finally {
        setLoadingSessions(false);
      }
    },
    [course.id, loadSessionDetail]
  );

  const refreshSessionsRef = useRef(refreshSessions);
  refreshSessionsRef.current = refreshSessions;

  useEffect(() => {
    sessionLoadSeqRef.current += 1;
    activeSessionIdRef.current = null;
    setLoadingSessions(true);
    setMessages([]);
    setActiveSessionId(null);
    void refreshSessionsRef.current(true);
  }, [course.id]);

  const handleNewChat = async () => {
    if (streaming || sendingRef.current) return;
    setErrorMsg(null);
    try {
      const res = await createCourseChatSessionApi(course.id, {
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
  };

  const handleDeleteSession = async () => {
    if (!activeSessionId || streaming || sendingRef.current) return;
    try {
      await deleteCourseChatSessionApi(course.id, activeSessionId);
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
  };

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
  }, [pendingPrompt, loadingSessions, streaming, onPendingPromptConsumed]);

  const handleModeChange = (nextMode: TutorMode) => {
    setMode(nextMode);
    if (activeSessionId) {
      void updateCourseChatSessionApi(course.id, activeSessionId, {
        mode: nextMode,
      }).catch(() => {});
    }
  };

  const handleChangeProvider = (providerId: string) => {
    setSelectedProviderId(providerId);
    if (activeSessionId) {
      void updateCourseChatSessionApi(course.id, activeSessionId, {
        providerId: providerId || null,
      }).catch(() => {});
    }
  };

  const handleChangeRuntime = (patch: Partial<ChatRuntimeOptions>) => {
    setRuntimeOptions((prev) => {
      const next = { ...prev, ...patch };
      if (activeSessionId) {
        void updateCourseChatSessionApi(course.id, activeSessionId, {
          settings: next,
        }).catch(() => {});
      }
      return next;
    });
  };

  const handleSwitchBranch = useEventCallback(async (targetMessageId: string) => {
    if (!activeSessionId || streaming) return;
    try {
      const res = await switchCourseChatBranchApi(
        course.id,
        activeSessionId,
        targetMessageId
      );
      setMessages(res.session.messages);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to switch branch");
    }
  });

  const handlePinMessage = useEventCallback(async (msg: CourseChatMessage, msgIdx: number) => {
    const prevUser =
      msgIdx > 0 && messages[msgIdx - 1]?.role === "user"
        ? messages[msgIdx - 1].content
        : "";
    const fallbackTitle = prevUser ? prevUser.slice(0, 72) : `${course.title} Note`;
    try {
      await onPinToStudio({
        title: fallbackTitle,
        contentMarkdown: msg.content,
        citations: msg.citations ?? [],
      });
      setPinnedIds((prev) => new Set(prev).add(msg.id));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to pin note to Studio"
      );
    }
  });

  const handleRegenerate = useEventCallback(() => {
    void sendMessage(undefined, {
      deep: false,
      web: Boolean(runtimeOptions.webSearch),
      save: false,
      regenerate: true,
    });
  });

  const handleEditMessage = useEventCallback((messageId: string, newContent: string) => {
    void sendMessage(newContent, {
      deep: false,
      web: Boolean(runtimeOptions.webSearch),
      save: false,
      editMessageId: messageId,
    });
  });

  const handleSwitchBranchStable = useEventCallback((id: string) => {
    void handleSwitchBranch(id);
  });

  const latestContextBudget = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const b = messages[i].meta?.contextBudget;
      if (b) return b;
    }
    return undefined;
  }, [messages]);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <CourseChatHeader
        course={course}
        sessions={sessions}
        activeSessionId={activeSessionId}
        mode={mode}
        streaming={streaming}
        providers={providers}
        selectedProviderId={selectedProviderId}
        runtimeOptions={runtimeOptions}
        contextBudget={latestContextBudget}
        onSelectSession={(sid) => void loadSessionDetail(sid)}
        onNewChat={() => void handleNewChat()}
        onDeleteSession={() => void handleDeleteSession()}
        onModeChange={handleModeChange}
        onChangeProvider={handleChangeProvider}
        onChangeRuntime={handleChangeRuntime}
      />

      <CourseConversation
        errorMsg={errorMsg}
        loadingSessions={loadingSessions}
        reconnecting={reconnecting}
        streaming={streaming}
        autoApproveSafeWrites={Boolean(runtimeOptions.autoApproveSafeWrites)}
        messages={messages}
        course={course}
        selectedDocIds={selectedDocIds}
        onOverviewUpdated={onOverviewUpdated}
        sendMessage={sendMessage}
        onInspectCitation={onInspectCitation}
        pinnedIds={pinnedIds}
        handlePinMessage={handlePinMessage}
        setCopiedId={setCopiedId}
        copiedId={copiedId}
        scrollEndRef={scrollEndRef}
        onRegenerate={handleRegenerate}
        onEditMessage={handleEditMessage}
        onSwitchBranch={handleSwitchBranchStable}
        onCourseStudioSaved={onCourseStudioSaved}
      />

      <CourseChatComposer
        course={course}
        input={input}
        setInput={setInput}
        sendMessage={sendMessage}
        streaming={streaming}
        stop={stopGeneration}
        runtimeOptions={runtimeOptions}
        onChangeRuntime={handleChangeRuntime}
      />
    </div>
  );
}
