import { useCallback } from "react";
import { translations } from "@/lib/i18n/translations";
import { SLASH_COMMANDS, type SlashCommandDef } from "../slash-commands";
import { consumeStatefulContinuationStream } from "./useStatefulContinuation";
import { useEnabledSkills } from "./useEnabledSkills";
import type { HarnessStatefulResumeDetail } from "../harness-events";
import type { ChatMessageItem } from "../schemas";
import { useChatExtrasActions } from "./useChatExtrasActions";
import { useReaderSessionHistory } from "./useReaderSessionHistory";
import { useReaderFollowups } from "./useReaderFollowups";
import { useReaderSend } from "./useReaderSend";
import { useReaderSessionSelection } from "./useReaderSessionSelection";
import { useReaderSessionActions } from "./useReaderSessionActions";
import {
  useReaderChatState,
  type ReaderChatState,
  type UseChatSessionArgs,
} from "./useReaderChatState";
export type { ReaderSendOptions } from "./useReaderChatState";

function resolveRegenerateTarget(
  list: ChatMessageItem[],
  messageId?: string
): { content: string; regenerateMessageId?: string } | null {
  if (messageId) {
    const idx = list.findIndex((m) => m.id === messageId);
    const precedingUser =
      idx > 0
        ? [...list.slice(0, idx)].reverse().find((m) => m.role === "user")
        : [...list].reverse().find((m) => m.role === "user");
    if (!precedingUser) return null;
    const latestAssistantIdx = list.reduce(
      (acc, m, i) => (m.role === "assistant" ? i : acc),
      -1
    );
    return {
      content: precedingUser.content,
      regenerateMessageId: idx === latestAssistantIdx ? undefined : messageId,
    };
  }
  const lastUser = [...list].reverse().find((m) => m.role === "user");
  return lastUser ? { content: lastUser.content } : null;
}

function buildExtrasActionsInput(state: ReaderChatState) {
  return {
    currentUnit: state.currentUnit,
    attachments: state.attachments,
    capturingPage: state.capturingPage,
    onCaptureCurrentPage: state.onCaptureCurrentPage,
    activeSessionIdRef: state.activeSessionIdRef,
    runtimeOptionsRef: state.runtimeOptionsRef,
    queueEdit: state.edits.queue,
    uploadEpochRef: state.uploadEpochRef,
    uploadCountRef: state.uploadCountRef,
    isStreamingRef: state.isStreamingRef,
    branchSwitchRef: state.branchSwitchRef,
    followupAbortRef: state.followupAbortRef,
    lastUserSelectionRef: state.lastUserSelectionRef,
    setSessions: state.setSessions,
    setRuntimeOptions: state.setRuntimeOptions,
    setCustomSystemPrompt: state.setCustomSystemPrompt,
    setAttachments: state.setAttachments,
    setUploadingAttachments: state.setUploadingAttachments,
    setErrorMsg: state.setErrorMsg,
    setFollowups: state.setFollowups,
    setMessages: state.setMessages,
    setCapturingPage: state.setCapturingPage,
    setPageSnapshot: state.setPageSnapshot,
    setPageSnapshotUnit: state.setPageSnapshotUnit,
    setPinnedContexts: state.setPinnedContexts,
  };
}

function assembleSessionReturn(
  state: ReaderChatState,
  handlers: {
    activeSession: ReturnType<typeof useReaderSessionActions>["activeSession"];
    skillSlashCommands: SlashCommandDef[];
    handleSaveRename: ReturnType<typeof useReaderSessionActions>["handleSaveRename"];
    handleDeleteSession: ReturnType<typeof useReaderSessionActions>["handleDeleteSession"];
    extras: ReturnType<typeof useChatExtrasActions>;
    selection: ReturnType<typeof useReaderSessionSelection>;
    sendMessage: ReturnType<typeof useReaderSend>["sendMessage"];
    resumeStatefulRun: (
      detail: HarnessStatefulResumeDetail,
      onStreamChunk?: () => void
    ) => Promise<void>;
    handleStopStreaming: ReturnType<typeof useReaderFollowups>["handleStopStreaming"];
    handleEditMessage: (messageId: string, nextContent: string) => void;
    handleRegenerateLast: (onStreamChunk?: () => void) => void;
    handleRegenerateMessage: (
      messageId?: string,
      overrideProviderId?: string,
      onStreamChunk?: () => void
    ) => void;
  }
) {
  const { extras, selection, sendMessage } = handlers;
  const activeProvider =
    state.providers.find((p) => p.id === state.selectedProviderId) ||
    state.providers[0] ||
    null;
  const failedTurn = state.failedTurn;

  return {
    slashCommands: [
      ...SLASH_COMMANDS,
      ...handlers.skillSlashCommands.filter(
        (cmd) => !SLASH_COMMANDS.some((item) => item.command === cmd.command)
      ),
      ...state.pluginCommands.filter(
        (cmd) =>
          !SLASH_COMMANDS.some((item) => item.command === cmd.command) &&
          !handlers.skillSlashCommands.some((item) => item.command === cmd.command)
      ),
    ],
    providers: state.providers,
    activeProvider,
    selectedProviderId: state.selectedProviderId,
    setSelectedProviderId: state.setSelectedProviderId,
    sessions: state.sessions,
    activeSession: handlers.activeSession,
    activeSessionId: state.activeSessionId,
    messages: state.messages,
    isEditingTitle: state.isEditingTitle,
    setIsEditingTitle: state.setIsEditingTitle,
    editingTitle: state.editingTitle,
    setEditingTitle: state.setEditingTitle,
    savingTitle: state.savingTitle,
    scope: state.scope,
    tutorMode: state.tutorMode,
    runtimeOptions: state.runtimeOptions,
    customSystemPrompt: state.customSystemPrompt,
    handleUpdateRuntimeOptions: extras.handleUpdateRuntimeOptions,
    handleUpdateCustomSystemPrompt: extras.handleUpdateCustomSystemPrompt,
    includeNotes: state.includeNotes,
    setIncludeNotes: state.setIncludeNotes,
    attachedSelection: state.attachedSelection,
    attachedImage: state.attachedImage,
    setAttachedImage: state.setAttachedImage,
    attachments: state.attachments,
    uploadingAttachments: state.uploadingAttachments,
    handleUploadAttachments: extras.handleUploadAttachments,
    removeAttachment: extras.removeAttachment,
    handleEditMessage: handlers.handleEditMessage,
    handleSwitchBranch: extras.handleSwitchBranch,
    pageSnapshot: state.pageSnapshot,
    setPageSnapshot: state.setPageSnapshot,
    pageSnapshotUnit: state.pageSnapshotUnit,
    setPageSnapshotUnit: state.setPageSnapshotUnit,
    capturingPage: state.capturingPage,
    handleCaptureCurrentPage: extras.handleCaptureCurrentPage,
    pinnedContexts: state.pinnedContexts,
    addPinnedContext: extras.addPinnedContext,
    removePinnedContext: extras.removePinnedContext,
    clearAllPinnedContexts: extras.clearAllPinnedContexts,
    runningSessionIds: state.runningSessionIds,
    handleTogglePinSession: extras.handleTogglePinSession,
    input: state.input,
    setInput: state.setInput,
    streaming: state.streaming,
    ready: Boolean(state.activeSessionId && state.loadedSessionId === state.activeSessionId),
    errorMsg: state.loadError ? translations[state.locale].chatLoadFailed : state.errorMsg,
    retryLoad: state.loadError
      ? () => {
          state.setLoadError(null);
          if (state.loadError === "list") state.setListRetry((v) => v + 1);
          else state.setMessageRetry((v) => v + 1);
        }
      : null,
    followups: state.followups,
    sendMessage,
    resumeStatefulRun: handlers.resumeStatefulRun,
    handleStopStreaming: handlers.handleStopStreaming,
    handleSelectSession: selection.handleSelectSession,
    handleSelectTutorMode: selection.handleSelectTutorMode,
    handleScopeChange: selection.handleScopeChange,
    handleClearSelection: selection.handleClearSelection,
    handleCreateSession: selection.handleCreateSession,
    handleSaveRename: handlers.handleSaveRename,
    handleDeleteSession: handlers.handleDeleteSession,
    retryFailedTurn:
      failedTurn && failedTurn.draft === state.input && !state.streaming
        ? (onStreamChunk?: () => void) =>
            sendMessage(failedTurn.text, { ...failedTurn.options, onStreamChunk })
        : null,
    handleRegenerateLast: handlers.handleRegenerateLast,
    handleRegenerateMessage: handlers.handleRegenerateMessage,
  };
}

export function useChatSession(args: UseChatSessionArgs) {
  const state = useReaderChatState(args);
  const { messagesRef, isStreamingRef } = state;
  const enabledSkills = useEnabledSkills();
  const skillSlashCommands: SlashCommandDef[] = enabledSkills.map((s) => ({
    id: `skill:${s.slug}`,
    command: `/${s.slug.toLowerCase()}`,
    labelVi: s.name,
    labelEn: s.name,
    descVi: s.description || `Skill: ${s.name}`,
    descEn: s.description || `Skill: ${s.name}`,
    isSkill: true,
    skillSlug: s.slug,
    runtimePatch: {
      agenticTools: true,
      ...(s.toolPresets?.webSearch ? { webSearch: true } : {}),
      ...(s.toolPresets?.codeExecution ? { codeExecution: true } : {}),
    },
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy áp dụng Skill ${s.slug} (${s.name}) cho: ${arg || "tài liệu hiện tại"}`
        : `Apply Skill ${s.slug} (${s.name}) for: ${arg || "the current document"}`,
  }));

  useReaderSessionHistory(state);
  const { fetchFollowups, handleStopStreaming } = useReaderFollowups(state);
  const { sendMessage } = useReaderSend(state, { fetchFollowups });
  // Consume external pendingTrigger cleanly without dropping it if activeSessionId isn't ready yet
  const selection = useReaderSessionSelection(state, { sendMessage });
  const { activeSession, handleSaveRename, handleDeleteSession } = useReaderSessionActions(state);
  const extras = useChatExtrasActions(buildExtrasActionsInput(state));

  const handleRegenerateMessage = useCallback(
    (messageId?: string, overrideProviderId?: string, onStreamChunk?: () => void) => {
      const target = resolveRegenerateTarget(messagesRef.current, messageId);
      if (!target) return;
      void sendMessage(target.content, {
        regenerate: true,
        regenerateMessageId: target.regenerateMessageId,
        overrideProviderId,
        onStreamChunk,
      });
    },
    [messagesRef, sendMessage]
  );

  const handleRegenerateLast = useCallback(
    (onStreamChunk?: () => void) => {
      handleRegenerateMessage(undefined, undefined, onStreamChunk);
    },
    [handleRegenerateMessage]
  );

  const handleEditMessage = useCallback(
    (messageId: string, nextContent: string) => {
      if (!nextContent.trim() || isStreamingRef.current) return;
      void sendMessage(nextContent, { editMessageId: messageId });
    },
    [isStreamingRef, sendMessage]
  );

  const resumeStatefulRun = useCallback(
    async (detail: HarnessStatefulResumeDetail, onStreamChunk?: () => void) => {
      const sid = state.activeSessionIdRef.current;
      if (!sid || sid !== detail.sessionId || isStreamingRef.current || state.sendInFlightRef.current) return;
      isStreamingRef.current = true;
      state.setStreaming(true);
      state.setRunningSessionIds((prev) => {
        if (prev.has(sid)) return prev;
        const next = new Set(prev);
        next.add(sid);
        return next;
      });
      state.setErrorMsg(null);
      const ctrl = new AbortController();
      state.abortControllerRef.current = ctrl;
      try {
        const res = await consumeStatefulContinuationStream({
          detail,
          locale: state.locale,
          signal: ctrl.signal,
          setMessages: state.setMessages,
          onChunk: onStreamChunk,
        });
        if (!ctrl.signal.aborted && res.error) state.setErrorMsg(res.error);
        if (!ctrl.signal.aborted) {
          const histRes = await fetch(
            `/api/ai/sessions?sessionId=${encodeURIComponent(sid)}`,
            { signal: ctrl.signal }
          ).catch(() => null);
          if (histRes?.ok) {
            const data = (await histRes.json().catch(() => null)) as {
              messages?: typeof state.messages;
              activeRuns?: unknown[];
            } | null;
            if (!ctrl.signal.aborted && Array.isArray(data?.messages) && !data.activeRuns?.length && state.activeSessionIdRef.current === sid) {
              state.setMessages(data.messages);
            }
          }
        }
      } catch (err) {
        if (!ctrl.signal.aborted) {
          state.setErrorMsg(err instanceof Error ? err.message : String(err));
        }
      } finally {
        if (state.abortControllerRef.current === ctrl) {
          state.abortControllerRef.current = null;
          isStreamingRef.current = false;
          state.setStreaming(false);
          state.setRunningSessionIds((prev) => {
            if (!prev.has(sid)) return prev;
            const next = new Set(prev);
            next.delete(sid);
            return next;
          });
        }
      }
    },
    [isStreamingRef, state]
  );

  return assembleSessionReturn(state, {
    activeSession,
    skillSlashCommands,
    handleSaveRename,
    handleDeleteSession,
    extras,
    selection,
    sendMessage,
    resumeStatefulRun,
    handleStopStreaming,
    handleEditMessage,
    handleRegenerateLast,
    handleRegenerateMessage,
  });
}
