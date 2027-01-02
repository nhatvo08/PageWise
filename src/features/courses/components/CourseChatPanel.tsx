"use client";

import { useEffect, useRef, useState } from "react";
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
import { useCourseChatTurnActions } from "./useCourseChatTurnActions";
import { runCourseStatefulResume } from "./CourseChatPanelHelpers";
import { useCourseChatSessionControls } from "./useCourseChatSessions";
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

function CourseChatFollowupsBar({
  followups,
  onSelect,
}: {
  followups: string[];
  onSelect: (q: string) => void;
}) {
  if (followups.length === 0) return null;
  return (
    <div
      className="flex flex-wrap gap-1.5 px-3 py-1.5 border-t"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      {followups.map((q, idx) => (
        <button
          key={idx}
          type="button"
          onClick={() => onSelect(q)}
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
  );
}

function useCourseChatBridges(params: {
  abortRef: React.RefObject<AbortController | null>;
  courseId: string;
  activeSessionId: string | null;
  streaming: boolean;
  messages: CourseChatMessage[];
  locale: "vi" | "en";
  runtimeOptions: ChatRuntimeOptions;
  setSandboxOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setStreaming: React.Dispatch<React.SetStateAction<boolean>>;
  setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
  setMessages: React.Dispatch<React.SetStateAction<CourseChatMessage[]>>;
  scrollEndRef: React.RefObject<HTMLDivElement | null>;
  loadSessionDetail: (sessionId: string) => Promise<void>;
  sendMessage: ReturnType<typeof useCourseSend>["sendMessage"];
}) {
  const {
    courseId,
    activeSessionId,
    streaming,
    messages,
    locale,
    runtimeOptions,
    setSandboxOpen,
    setStreaming,
    setErrorMsg,
    setMessages,
    scrollEndRef,
    loadSessionDetail,
    sendMessage,
  } = params;

  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  const lastUser = [...messages].reverse().find((m) => m.role === "user");
  const { suggestions: followups, clearSuggestions } = useChatFollowups({
    surface: "course",
    courseId,
    sessionId: activeSessionId,
    streaming,
    lastUserText: lastUser?.content,
    lastAssistantText: lastAssistant?.content,
    lastAssistantId: lastAssistant?.id,
    locale,
  });

  useEffect(() => subscribeOpenSandbox(() => setSandboxOpen(true)), [setSandboxOpen]);
  const handleHarnessAutoResume = useEventCallback((prompt: string) => {
    void sendMessage(prompt, { preserveDraft: true, deep: false, web: Boolean(runtimeOptions.webSearch), save: false });
  });
  const handleHarnessStatefulResume = useEventCallback(
    (detail: HarnessStatefulResumeDetail) => {
      if (streaming) return;
      void runCourseStatefulResume({
        abortRef: params.abortRef,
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

  return { followups, clearSuggestions };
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

  const refreshSessionsHolderRef = useRef<(selectFirst?: boolean) => Promise<void>>(
    async () => {}
  );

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
      await refreshSessionsHolderRef.current(selectFirst);
    },
    onCourseUiAction,
  });

  const {
    loadSessionDetail,
    refreshSessionsRef,
    handleNewChat,
    handleDeleteSession,
  } = useCourseChatSessionControls({
    courseId: course.id,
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
    setReconnecting,
    setMode,
    setSelectedProviderId,
    setRuntimeOptions,
    setMessages,
    setStreaming,
    setErrorMsg,
    setProviders,
    setInput,
    consumeResponseIntoMessage,
  });
  refreshSessionsHolderRef.current = refreshSessionsRef.current;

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

  const { followups, clearSuggestions } = useCourseChatBridges({
    abortRef,
    courseId: course.id,
    activeSessionId,
    streaming,
    messages,
    locale,
    runtimeOptions,
    setSandboxOpen,
    setStreaming,
    setErrorMsg,
    setMessages,
    scrollEndRef,
    loadSessionDetail,
    sendMessage,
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

      {!streaming && (
        <CourseChatFollowupsBar
          followups={followups}
          onSelect={(q) => {
            clearSuggestions();
            void sendMessage(q, {
              deep: false,
              web: Boolean(runtimeOptions.webSearch),
              save: false,
            });
          }}
        />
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
