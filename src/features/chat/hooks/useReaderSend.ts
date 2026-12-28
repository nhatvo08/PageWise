import { useCallback } from "react";
import type { TutorMode } from "@/contracts";
import type { ReaderChatState, ReaderSendOptions } from "./useReaderChatState";
import { executeReaderSend } from "./useReaderSendHelpers";

interface UseReaderSendArgs {
  fetchFollowups: (sessionId: string, userText: string, assistantText: string, mode: TutorMode) => Promise<void>;
}

export function useReaderSend(
  {
    attachedImage, attachments, pinnedContexts, pluginCommands, locale, currentUnit,
    pageSnapshot, pageSnapshotUnit, activeSessionIdRef, isStreamingRef, creatingSession,
    deletingSession, uploadEpochRef, runtimeOptions, lastUserSelectionRef, attachedSelection,
    scope, lastNonSelectionScopeRef, selectedProviderId, providers, onCaptureCurrentPage,
    branchSwitchRef, setErrorMsg, setFollowups, followupAbortRef, setStreaming,
    setRunningSessionIds, setFailedTurn, input, setInput, messagesRef, beforeSendRef,
    abortControllerRef, setMessages, documentId, tutorMode, includeNotes, customSystemPrompt,
    studioContextRef, setSessions, onNavigate, onUiActionRef, setAttachedSelection,
    setAttachedImage, setAttachments, setPageSnapshot, setPageSnapshotUnit, setScope,
    loadedSessionId, sendInFlightRef, uploadingAttachments, studyMode, drafts,
  }: ReaderChatState,
  { fetchFollowups }: UseReaderSendArgs
) {
  const sendMessageImpl = useCallback(
    (textToSend: string, opts?: ReaderSendOptions) =>
      executeReaderSend(
        {
          attachedImage, attachments, pinnedContexts, pluginCommands, locale, currentUnit,
          pageSnapshot, pageSnapshotUnit, activeSessionIdRef, isStreamingRef, creatingSession,
          deletingSession, uploadEpochRef, runtimeOptions, lastUserSelectionRef, attachedSelection,
          scope, lastNonSelectionScopeRef, selectedProviderId, providers, onCaptureCurrentPage,
          branchSwitchRef, setErrorMsg, setFollowups, followupAbortRef, setStreaming,
          setRunningSessionIds, setFailedTurn, input, setInput, messagesRef, beforeSendRef,
          abortControllerRef, setMessages, documentId, tutorMode, includeNotes, customSystemPrompt,
          studioContextRef, setSessions, onNavigate, onUiActionRef, setAttachedSelection,
          setAttachedImage, setAttachments, setPageSnapshot, setPageSnapshotUnit, setScope,
          studyMode, drafts,
        },
        fetchFollowups,
        textToSend,
        opts
      ),
    [
      attachedImage, attachments, pinnedContexts, pluginCommands, locale, currentUnit,
      pageSnapshot, pageSnapshotUnit, activeSessionIdRef, isStreamingRef, creatingSession,
      deletingSession, uploadEpochRef, runtimeOptions, lastUserSelectionRef, attachedSelection,
      scope, lastNonSelectionScopeRef, selectedProviderId, providers, onCaptureCurrentPage,
      branchSwitchRef, setErrorMsg, setFollowups, followupAbortRef, setStreaming,
      setRunningSessionIds, setFailedTurn, input, setInput, messagesRef, beforeSendRef,
      abortControllerRef, setMessages, documentId, tutorMode, includeNotes, customSystemPrompt,
      studioContextRef, onNavigate, setSessions, onUiActionRef, setAttachedSelection,
      setAttachedImage, setAttachments, setPageSnapshot, setPageSnapshotUnit, setScope,
      fetchFollowups, studyMode, drafts,
    ]
  );

  const sendMessage = useCallback(
    async (
      textToSend: string,
      opts?: ReaderSendOptions
    ) => {
      // Synchronous guard against double Enter/click before React state reflects
      // the streaming flag. Also blocks sending while branch switch is in flight.
      if (
        !loadedSessionId || loadedSessionId !== activeSessionIdRef.current ||
        sendInFlightRef.current ||
        branchSwitchRef.current ||
        uploadingAttachments
      ) {
        return;
      }
      const epoch = uploadEpochRef.current;
      sendInFlightRef.current = true;
      try {
        await sendMessageImpl(textToSend, opts);
      } finally {
        if (epoch === uploadEpochRef.current) sendInFlightRef.current = false;
      }
    },
    [
      loadedSessionId, activeSessionIdRef, sendInFlightRef, branchSwitchRef,
      uploadingAttachments, uploadEpochRef, sendMessageImpl,
    ]
  );

  return { sendMessage };
}
