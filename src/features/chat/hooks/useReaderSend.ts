import { useCallback } from "react";
import type { TutorMode } from "@/contracts";
import type { ReaderChatState, ReaderSendOptions } from "./useReaderChatState";
import { executeReaderSend } from "./useReaderSendHelpers";

interface UseReaderSendArgs {
  fetchFollowups: (sessionId: string, userText: string, assistantText: string, mode: TutorMode) => Promise<void>;
}

export function useReaderSend(
  state: ReaderChatState,
  { fetchFollowups }: UseReaderSendArgs
) {
  const { loadedSessionId, activeSessionIdRef, sendInFlightRef, branchSwitchRef, uploadingAttachments, uploadEpochRef } = state;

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
        await executeReaderSend(state, fetchFollowups, textToSend, opts);
      } finally {
        if (epoch === uploadEpochRef.current) sendInFlightRef.current = false;
      }
    },
    [
      loadedSessionId, activeSessionIdRef, sendInFlightRef, branchSwitchRef,
      uploadingAttachments, uploadEpochRef, state, fetchFollowups,
    ]
  );

  return { sendMessage };
}
