import { useCallback } from "react";
import { type ChatAttachmentItem } from "@/features/chat";
import {
  fetchSessionDetailApi, stopStandaloneSessionApi, uploadChatAttachmentApi,
} from "../api";
import { translations } from "@/lib/i18n/translations";
import { useChatConfiguration } from "./useChatConfiguration";
import type { StandaloneChatState } from "./useStandaloneChatState";

interface UseChatUploadsArgs {
  refreshSessions: ReturnType<typeof useChatConfiguration>["refreshSessions"];
}

export function useChatUploads(
  {
    activeSessionIdRef, stopPendingRef, viewEpochRef, detachViewStreams, setMessages,
    setErrorMsg, locale, markSessionRunning, attachments, uploadCountRef,
    setUploadingAttachments, setAttachments,
  }: StandaloneChatState,
  { refreshSessions }: UseChatUploadsArgs
) {
  const handleStop = useCallback(async () => {
    const sid = activeSessionIdRef.current;
    if (!sid || stopPendingRef.current) return;
    const epoch = viewEpochRef.current;
    stopPendingRef.current = true;
    detachViewStreams();
    try {
      await stopStandaloneSessionApi(sid);
      const detail = await fetchSessionDetailApi(sid);
      if (epoch === viewEpochRef.current) setMessages(detail.messages);
    } catch (err) {
      if (epoch === viewEpochRef.current) {
        setErrorMsg(err instanceof Error ? err.message : translations[locale].chatStopFailed);
      }
    } finally {
      if (epoch === viewEpochRef.current) {
        stopPendingRef.current = false;
        markSessionRunning(sid, false);
        await refreshSessions();
      }
    }
  }, [
    activeSessionIdRef, detachViewStreams, locale, markSessionRunning, refreshSessions,
    setErrorMsg, setMessages, stopPendingRef, viewEpochRef,
  ]);

  const handleUploadFiles = useCallback(async (files: File[]) => {
    if (files.length === 0) return;
    const remainingSlots = Math.max(0, 6 - attachments.length);
    if (remainingSlots === 0) return;
    const uploadEpoch = viewEpochRef.current;
    uploadCountRef.current += 1;
    setUploadingAttachments(true);
    setErrorMsg(null);
    const uploaded: ChatAttachmentItem[] = [];
    let uploadError: string | null = null;
    try {
      for (const file of files.slice(0, remainingSlots)) {
        if (uploadEpoch !== viewEpochRef.current) break;
        try {
          const item = await uploadChatAttachmentApi(file);
          uploaded.push(item);
        } catch (err) {
          uploadError =
            err instanceof Error ? err.message : "Upload failed";
          break;
        }
      }
    } finally {
      if (uploadEpoch === viewEpochRef.current) {
        if (uploaded.length > 0) {
          setAttachments((prev) => [...prev, ...uploaded].slice(0, 6));
        }
        if (uploadError) setErrorMsg(uploadError);
        uploadCountRef.current = Math.max(0, uploadCountRef.current - 1);
        if (uploadCountRef.current === 0) setUploadingAttachments(false);
      }
    }
  }, [
    attachments.length, setAttachments, setErrorMsg, setUploadingAttachments, uploadCountRef,
    viewEpochRef,
  ]);

  return { handleStop, handleUploadFiles };
}
