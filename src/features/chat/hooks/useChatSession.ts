import { useCallback } from "react";
import { translations } from "@/lib/i18n/translations";
import { SLASH_COMMANDS } from "../slash-commands";
import { useChatExtrasActions } from "./useChatExtrasActions";
import { useReaderSessionHistory } from "./useReaderSessionHistory";
import { useReaderFollowups } from "./useReaderFollowups";
import { useReaderSend } from "./useReaderSend";
import { useReaderSessionSelection } from "./useReaderSessionSelection";
import { useReaderSessionActions } from "./useReaderSessionActions";
import { useReaderChatState, type UseChatSessionArgs } from "./useReaderChatState";
export type { ReaderSendOptions } from "./useReaderChatState";

export function useChatSession(args: UseChatSessionArgs) {
  const state = useReaderChatState(args);
  const {
    pluginCommands, followupAbortRef, isStreamingRef, activeSessionIdRef, lastUserSelectionRef,
    messagesRef, branchSwitchRef, uploadEpochRef, uploadCountRef, providers,
    selectedProviderId, setSelectedProviderId, sessions, setSessions, activeSessionId,
    messages, setMessages, isEditingTitle, setIsEditingTitle, editingTitle, setEditingTitle,
    savingTitle, scope, tutorMode, runtimeOptions, setRuntimeOptions, customSystemPrompt,
    setCustomSystemPrompt, includeNotes, setIncludeNotes, attachedSelection, attachedImage,
    setAttachedImage, attachments, setAttachments, uploadingAttachments,
    setUploadingAttachments, pageSnapshot, setPageSnapshot, pageSnapshotUnit,
    setPageSnapshotUnit, capturingPage, setCapturingPage, pinnedContexts, setPinnedContexts,
    runningSessionIds, input, setInput, streaming, failedTurn, errorMsg, setErrorMsg,
    followups, setFollowups, loadedSessionId, loadError, setLoadError, setListRetry,
    setMessageRetry, runtimeOptionsRef, edits, currentUnit, locale, onCaptureCurrentPage,
  } = state;

  useReaderSessionHistory(state);
  const { fetchFollowups, handleStopStreaming } = useReaderFollowups(state);
  const { sendMessage } = useReaderSend(state, { fetchFollowups });
  // Consume external pendingTrigger cleanly without dropping it if activeSessionId isn't ready yet
  const {
    handleSelectSession, handleSelectTutorMode, handleScopeChange, handleClearSelection,
    handleCreateSession,
  } = useReaderSessionSelection(state, { sendMessage });
  const { activeSession, handleSaveRename, handleDeleteSession } = useReaderSessionActions(state);
  const handleRegenerateMessage = useCallback(
    (
      messageId?: string,
      overrideProviderId?: string,
      onStreamChunk?: () => void
    ) => {
      const list = messagesRef.current;
      if (messageId) {
        const idx = list.findIndex((m) => m.id === messageId);
        const precedingUser =
          idx > 0
            ? [...list.slice(0, idx)].reverse().find((m) => m.role === "user")
            : [...list].reverse().find((m) => m.role === "user");
        if (!precedingUser) return;
        const isLatestAssistant =
          idx ===
          list.reduce((acc, m, i) => (m.role === "assistant" ? i : acc), -1);
        void sendMessage(precedingUser.content, {
          regenerate: true,
          regenerateMessageId: isLatestAssistant ? undefined : messageId,
          overrideProviderId,
          onStreamChunk,
        });
        return;
      }
      const lastUser = [...list].reverse().find((m) => m.role === "user");
      if (!lastUser) return;
      void sendMessage(lastUser.content, {
        regenerate: true,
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

  const {
    handleTogglePinSession,
    handleUpdateRuntimeOptions,
    handleUpdateCustomSystemPrompt,
    handleUploadAttachments,
    removeAttachment,
    handleSwitchBranch,
    handleCaptureCurrentPage,
    addPinnedContext,
    removePinnedContext,
    clearAllPinnedContexts,
  } = useChatExtrasActions({
    currentUnit,
    attachments,
    capturingPage,
    onCaptureCurrentPage,
    activeSessionIdRef,
    runtimeOptionsRef,
    queueEdit: edits.queue,
    uploadEpochRef,
    uploadCountRef,
    isStreamingRef,
    branchSwitchRef,
    followupAbortRef,
    lastUserSelectionRef,
    setSessions,
    setRuntimeOptions,
    setCustomSystemPrompt,
    setAttachments,
    setUploadingAttachments,
    setErrorMsg,
    setFollowups,
    setMessages,
    setCapturingPage,
    setPageSnapshot,
    setPageSnapshotUnit,
    setPinnedContexts,
  });

  const handleEditMessage = useCallback(
    (messageId: string, nextContent: string) => {
      if (!nextContent.trim() || isStreamingRef.current) return;
      void sendMessage(nextContent, { editMessageId: messageId });
    },
    [isStreamingRef, sendMessage]
  );

  const activeProvider =
    providers.find((p) => p.id === selectedProviderId) || providers[0] || null;

  return {
    slashCommands: [...SLASH_COMMANDS, ...pluginCommands.filter((cmd) =>
      !SLASH_COMMANDS.some((item) => item.command === cmd.command)
    )],
    providers,
    activeProvider,
    selectedProviderId,
    setSelectedProviderId,
    sessions,
    activeSession,
    activeSessionId,
    messages,
    isEditingTitle,
    setIsEditingTitle,
    editingTitle,
    setEditingTitle,
    savingTitle,
    scope,
    tutorMode,
    runtimeOptions,
    customSystemPrompt,
    handleUpdateRuntimeOptions,
    handleUpdateCustomSystemPrompt,
    includeNotes,
    setIncludeNotes,
    attachedSelection,
    attachedImage,
    setAttachedImage,
    attachments,
    uploadingAttachments,
    handleUploadAttachments,
    removeAttachment,
    handleEditMessage,
    handleSwitchBranch,
    pageSnapshot,
    setPageSnapshot,
    pageSnapshotUnit,
    setPageSnapshotUnit,
    capturingPage,
    handleCaptureCurrentPage,
    pinnedContexts,
    addPinnedContext,
    removePinnedContext,
    clearAllPinnedContexts,
    runningSessionIds,
    handleTogglePinSession,
    input,
    setInput,
    streaming,
    ready: Boolean(activeSessionId && loadedSessionId === activeSessionId),
    errorMsg: loadError ? translations[locale].chatLoadFailed : errorMsg,
    retryLoad: loadError ? () => {
      setLoadError(null);
      if (loadError === "list") setListRetry((v) => v + 1);
      else setMessageRetry((v) => v + 1);
    } : null,
    followups,
    sendMessage,
    handleStopStreaming,
    handleSelectSession,
    handleSelectTutorMode,
    handleScopeChange,
    handleClearSelection,
    handleCreateSession,
    handleSaveRename,
    handleDeleteSession,
    retryFailedTurn: failedTurn && failedTurn.draft === input && !streaming
      ? (onStreamChunk?: () => void) => sendMessage(failedTurn.text, { ...failedTurn.options, onStreamChunk })
      : null,
    handleRegenerateLast,
    handleRegenerateMessage,
  };
}
