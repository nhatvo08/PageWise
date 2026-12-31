"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useApp } from "@/components/providers/AppProvider";
import { subscribeOpenSandbox } from "@/features/sandbox";
import { useEventCallback } from "@/shared/useEventCallback";
import type { TutorMode } from "@/contracts";
import {
  DEFAULT_CHAT_RUNTIME_OPTIONS,
  useChatFollowups,
  useHarnessClientBridge,
  type ChatProviderOption,
  type ChatRuntimeOptions,
  type HarnessStatefulResumeDetail,
  type WorkspaceUiAction,
} from "@/features/chat";
import { listCourseChatSessionsApi, updateCourseChatSessionApi } from "../api";
import {
  createNewCourseChatSession,
  loadCourseChatSession,
  reconnectCourseChatRun,
  removeCourseChatSession,
  runCourseStatefulResume,
  switchSessionBranch,
  useCourseChatLifecycleEffects,
} from "./CourseChatPanelHelpers";
import type {
  CourseChatMessage,
  CourseChatSessionSummary,
  CourseDetail,
  CourseOverview,
  CrossDocCitation,
} from "../schemas";
import { CourseChatComposer, type TurnOptions } from "./CourseChatComposer";
import { CourseChatHeader } from "./CourseChatHeader";
import { CourseConversation } from "./CourseConversation";
import { useCourseSend } from "./useCourseSend";

const SandboxDrawer = dynamic(
  () => import("@/features/sandbox").then((m) => m.SandboxDrawer),
  { ssr: false }
);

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
  const { locale, theme } = useApp();
  const [sandboxOpen, setSandboxOpen] = useState(false);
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
    (sessionId: string, seq: number) =>
      reconnectCourseChatRun({
        courseId: course.id,
        sessionId,
        seq,
        sessionLoadSeqRef,
        abortRef,
        setReconnecting,
        setStreaming,
        setMessages,
        consumeResponseIntoMessage,
      }),
    [consumeResponseIntoMessage, course.id]
  );

  const reconnectActiveRunRef = useRef(reconnectActiveRun);
  reconnectActiveRunRef.current = reconnectActiveRun;

  const loadSessionDetail = useCallback(
    (sessionId: string) =>
      loadCourseChatSession({
        courseId: course.id,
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
      }),
    [course.id, reconnectActiveRun]
  );

  const refreshSessions = useCallback(
    async (selectFirst = false) => {
      try {
        const res = await listCourseChatSessionsApi(course.id);
        setSessions(res.sessions);
        if (selectFirst && res.sessions.length > 0 && !activeSessionIdRef.current) {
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

  useCourseChatLifecycleEffects({
    courseId: course.id,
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
      courseId: course.id,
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
      courseId: course.id,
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

  const {
    handleModeChange,
    handleChangeProvider,
    handleChangeRuntime,
    handlePinMessage,
    handleRegenerate,
    handleEditMessage,
    handleSwitchBranchStable,
    latestContextBudget,
  } = useCourseChatTurnActions({
    courseId: course.id,
    courseTitle: course.title,
    activeSessionId,
    streaming,
    runtimeOptions,
    messages,
    setMode,
    setSelectedProviderId,
    setRuntimeOptions,
    setMessages,
    setErrorMsg,
    setPinnedIds,
    onPinToStudio,
    sendMessage,
  });

  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  const lastUser = [...messages].reverse().find((m) => m.role === "user");
  const { suggestions: followups, clearSuggestions } = useChatFollowups({
    surface: "course",
    courseId: course.id,
    sessionId: activeSessionId,
    streaming,
    lastUserText: lastUser?.content,
    lastAssistantText: lastAssistant?.content,
    lastAssistantId: lastAssistant?.id,
    locale,
  });

  useEffect(() => subscribeOpenSandbox(() => setSandboxOpen(true)), []);
  const handleHarnessAutoResume = useEventCallback((prompt: string) => {
    void sendMessage(prompt, { deep: false, web: Boolean(runtimeOptions.webSearch), save: false });
  });
  const handleHarnessStatefulResume = useEventCallback(
    (detail: HarnessStatefulResumeDetail) => {
      if (streaming) return;
      void runCourseStatefulResume({
        detail,
        activeSessionId,
        locale,
        setStreaming,
        setErrorMsg,
        setMessages,
        scrollEndRef,
        loadSessionDetail,
      });
    }
  );
  useHarnessClientBridge({
    sessionId: activeSessionId,
    streaming,
    onAutoResume: handleHarnessAutoResume,
    onStatefulResume: handleHarnessStatefulResume,
  });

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
        sandboxOpen={sandboxOpen}
        onToggleSandbox={() => setSandboxOpen((v) => !v)}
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

      {!streaming && followups.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-3 py-1.5 border-t" style={{ borderColor: "var(--border-subtle)" }}>
          {followups.map((q, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                clearSuggestions();
                void sendMessage(q, { deep: false, web: Boolean(runtimeOptions.webSearch), save: false });
              }}
              className="rounded-full border px-2.5 py-0.5 text-[11px] cursor-pointer transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              {q}
            </button>
          ))}
        </div>
      )}

      <CourseChatComposer
        sessionId={activeSessionId}
        course={course}
        input={input}
        setInput={setInput}
        sendMessage={sendMessage}
        streaming={streaming}
        stop={stopGeneration}
        runtimeOptions={runtimeOptions}
        onChangeRuntime={handleChangeRuntime}
      />

      {sandboxOpen && (
        <SandboxDrawer
          sessionId={activeSessionId}
          locale={locale}
          isDark={theme === "dark"}
          mode="drawer"
          onAskAiPrompt={(prompt) => {
            setSandboxOpen(false);
            void sendMessage(prompt, {
              deep: false,
              web: Boolean(runtimeOptions.webSearch),
              save: false,
            });
          }}
          onClose={() => setSandboxOpen(false)}
        />
      )}
    </div>
  );
}

function useCourseChatTurnActions(params: {
  courseId: string;
  courseTitle: string;
  activeSessionId: string | null;
  streaming: boolean;
  runtimeOptions: ChatRuntimeOptions;
  messages: CourseChatMessage[];
  setMode: React.Dispatch<React.SetStateAction<TutorMode>>;
  setSelectedProviderId: React.Dispatch<React.SetStateAction<string>>;
  setRuntimeOptions: React.Dispatch<React.SetStateAction<ChatRuntimeOptions>>;
  setMessages: React.Dispatch<React.SetStateAction<CourseChatMessage[]>>;
  setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
  setPinnedIds: React.Dispatch<React.SetStateAction<Set<string>>>;
  onPinToStudio: (payload: {
    title: string;
    contentMarkdown: string;
    citations: CrossDocCitation[];
  }) => Promise<void>;
  sendMessage: (
    override?: string,
    options?: TurnOptions & { regenerate?: boolean; editMessageId?: string }
  ) => Promise<void>;
}) {
  const {
    courseId, courseTitle, activeSessionId, streaming, runtimeOptions, messages,
    setMode, setSelectedProviderId, setRuntimeOptions, setMessages, setErrorMsg,
    setPinnedIds, onPinToStudio, sendMessage,
  } = params;

  const handleModeChange = (nextMode: TutorMode) => {
    setMode(nextMode);
    if (activeSessionId) void updateCourseChatSessionApi(courseId, activeSessionId, { mode: nextMode }).catch(() => {});
  };

  const handleChangeProvider = (providerId: string) => {
    setSelectedProviderId(providerId);
    if (activeSessionId) void updateCourseChatSessionApi(courseId, activeSessionId, { providerId: providerId || null }).catch(() => {});
  };

  const handleChangeRuntime = (patch: Partial<ChatRuntimeOptions>) => {
    setRuntimeOptions((prev) => {
      const next = { ...prev, ...patch };
      if (activeSessionId) void updateCourseChatSessionApi(courseId, activeSessionId, { settings: next }).catch(() => {});
      return next;
    });
  };

  const handleSwitchBranch = useEventCallback((targetMessageId: string) => {
    if (!activeSessionId || streaming) return;
    void switchSessionBranch({ courseId, sessionId: activeSessionId, targetMessageId, setMessages, setErrorMsg });
  });

  const handlePinMessage = useEventCallback(async (msg: CourseChatMessage, msgIdx: number) => {
    const prevUser = msgIdx > 0 && messages[msgIdx - 1]?.role === "user" ? messages[msgIdx - 1].content : "";
    try {
      await onPinToStudio({ title: prevUser ? prevUser.slice(0, 72) : `${courseTitle} Note`, contentMarkdown: msg.content, citations: msg.citations ?? [] });
      setPinnedIds((prev) => new Set(prev).add(msg.id));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to pin note to Studio");
    }
  });

  const handleRegenerate = useEventCallback(() => {
    void sendMessage(undefined, { deep: false, web: Boolean(runtimeOptions.webSearch), save: false, regenerate: true });
  });

  const handleEditMessage = useEventCallback((messageId: string, newContent: string) => {
    void sendMessage(newContent, { deep: false, web: Boolean(runtimeOptions.webSearch), save: false, editMessageId: messageId });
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

  return {
    handleModeChange,
    handleChangeProvider,
    handleChangeRuntime,
    handlePinMessage,
    handleRegenerate,
    handleEditMessage,
    handleSwitchBranchStable,
    latestContextBudget,
  };
}
