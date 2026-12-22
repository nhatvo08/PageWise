"use client";

import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import type { TextSelectionInfo } from "@/contracts";
import type {
  ChatAttachmentItem,
  ChatMessageItem,
  ChatRuntimeOptions,
  ChatSessionItem,
  PinnedContextItem,
} from "../schemas";

export function useChatExtrasActions(args: {
  currentUnit: number;
  attachments: ChatAttachmentItem[];
  capturingPage: boolean;
  onCaptureCurrentPage?: () => Promise<string | null>;
  activeSessionIdRef: MutableRefObject<string>;
  runtimeOptionsRef: MutableRefObject<ChatRuntimeOptions>;
  runtimePatchTimerRef: MutableRefObject<ReturnType<typeof setTimeout> | null>;
  customPromptTimerRef: MutableRefObject<ReturnType<typeof setTimeout> | null>;
  uploadEpochRef: MutableRefObject<number>;
  uploadCountRef: MutableRefObject<number>;
  isStreamingRef: MutableRefObject<boolean>;
  branchSwitchRef: MutableRefObject<boolean>;
  followupAbortRef: MutableRefObject<AbortController | null>;
  lastUserSelectionRef: MutableRefObject<TextSelectionInfo | null>;
  setSessions: Dispatch<SetStateAction<ChatSessionItem[]>>;
  setRuntimeOptions: Dispatch<SetStateAction<ChatRuntimeOptions>>;
  setCustomSystemPrompt: Dispatch<SetStateAction<string>>;
  setAttachments: Dispatch<SetStateAction<ChatAttachmentItem[]>>;
  setUploadingAttachments: Dispatch<SetStateAction<boolean>>;
  setErrorMsg: Dispatch<SetStateAction<string | null>>;
  setFollowups: Dispatch<SetStateAction<string[]>>;
  setMessages: Dispatch<SetStateAction<ChatMessageItem[]>>;
  setCapturingPage: Dispatch<SetStateAction<boolean>>;
  setPageSnapshot: Dispatch<SetStateAction<string | null>>;
  setPageSnapshotUnit: Dispatch<SetStateAction<number | null>>;
  setPinnedContexts: Dispatch<SetStateAction<PinnedContextItem[]>>;
}) {
  const {
    currentUnit,
    attachments,
    capturingPage,
    onCaptureCurrentPage,
    activeSessionIdRef,
    runtimeOptionsRef,
    runtimePatchTimerRef,
    customPromptTimerRef,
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
  } = args;

  const handleTogglePinSession = useCallback(
    async (sessionId: string, pinned: boolean) => {
      setSessions((prev) =>
        prev
          .map((s) => (s.id === sessionId ? { ...s, isPinned: pinned } : s))
          .sort(
            (a, b) => Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned))
          )
      );
      try {
        await fetch("/api/ai/sessions", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId, isPinned: pinned }),
        });
      } catch {
        // non-fatal
      }
    },
    [setSessions]
  );

  const handleUpdateRuntimeOptions = useCallback(
    (patch: Partial<ChatRuntimeOptions>) => {
      const next = { ...runtimeOptionsRef.current, ...patch };
      runtimeOptionsRef.current = next;
      setRuntimeOptions(next);
      const sid = activeSessionIdRef.current;
      if (!sid) return;
      setSessions((list) =>
        list.map((s) => (s.id === sid ? { ...s, settings: next } : s))
      );
      if (runtimePatchTimerRef.current) {
        clearTimeout(runtimePatchTimerRef.current);
      }
      runtimePatchTimerRef.current = setTimeout(() => {
        runtimePatchTimerRef.current = null;
        if (activeSessionIdRef.current !== sid) return;
        fetch("/api/ai/sessions", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: sid, settings: next }),
        }).catch(() => {});
      }, 220);
    },
    [activeSessionIdRef, runtimeOptionsRef, runtimePatchTimerRef, setRuntimeOptions, setSessions]
  );

  const handleUpdateCustomSystemPrompt = useCallback(
    (value: string) => {
      setCustomSystemPrompt(value);
      const sid = activeSessionIdRef.current;
      if (!sid) return;
      setSessions((list) =>
        list.map((s) =>
          s.id === sid ? { ...s, customSystemPrompt: value } : s
        )
      );
      if (customPromptTimerRef.current) {
        clearTimeout(customPromptTimerRef.current);
      }
      customPromptTimerRef.current = setTimeout(() => {
        customPromptTimerRef.current = null;
        if (activeSessionIdRef.current !== sid) return;
        fetch("/api/ai/sessions", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: sid, customSystemPrompt: value }),
        }).catch(() => {});
      }, 500);
    },
    [activeSessionIdRef, customPromptTimerRef, setCustomSystemPrompt, setSessions]
  );

  const handleUploadAttachments = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      const remainingSlots = Math.max(0, 5 - attachments.length);
      if (remainingSlots === 0) return;
      const uploadEpoch = uploadEpochRef.current;
      uploadCountRef.current += 1;
      setUploadingAttachments(true);
      setErrorMsg(null);
      const uploaded: ChatAttachmentItem[] = [];
      let uploadError: string | null = null;
      try {
        for (const file of files.slice(0, remainingSlots)) {
          try {
            const fd = new FormData();
            fd.append("file", file);
            const res = await fetch("/api/ai/chat/attachments", {
              method: "POST",
              body: fd,
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              throw new Error(data.error || `Upload failed (${res.status})`);
            }
            if (data.attachment) uploaded.push(data.attachment);
          } catch (err) {
            uploadError =
              err instanceof Error ? err.message : "Failed to upload attachment";
            break;
          }
        }
      } finally {
        if (uploadEpoch === uploadEpochRef.current) {
          if (uploaded.length > 0) {
            setAttachments((prev) => [...prev, ...uploaded].slice(0, 5));
          }
          if (uploadError) setErrorMsg(uploadError);
          uploadCountRef.current = Math.max(0, uploadCountRef.current - 1);
          if (uploadCountRef.current === 0) setUploadingAttachments(false);
        }
      }
    },
    [attachments.length, setAttachments, setErrorMsg, setUploadingAttachments, uploadCountRef, uploadEpochRef]
  );

  const removeAttachment = useCallback(
    (id: string) => {
      setAttachments((prev) => prev.filter((a) => a.id !== id));
    },
    [setAttachments]
  );

  const handleSwitchBranch = useCallback(
    async (targetMessageId: string) => {
      const sid = activeSessionIdRef.current;
      if (!sid || isStreamingRef.current || branchSwitchRef.current) return;
      const epoch = uploadEpochRef.current;
      branchSwitchRef.current = true;
      setErrorMsg(null);
      followupAbortRef.current?.abort();
      setFollowups([]);
      try {
        const res = await fetch("/api/ai/sessions", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId: sid,
            activeBranchMessageId: targetMessageId,
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (
          epoch === uploadEpochRef.current &&
          Array.isArray(data.messages) &&
          activeSessionIdRef.current === sid &&
          !isStreamingRef.current
        ) {
          setMessages(data.messages);
          lastUserSelectionRef.current = null;
        }
      } catch (error) {
        if (epoch === uploadEpochRef.current) setErrorMsg(String(error));
      } finally {
        if (epoch === uploadEpochRef.current) branchSwitchRef.current = false;
      }
    },
    [activeSessionIdRef, branchSwitchRef, uploadEpochRef, setErrorMsg, followupAbortRef, isStreamingRef, lastUserSelectionRef, setFollowups, setMessages]
  );

  const handleCaptureCurrentPage = useCallback(async () => {
    if (!onCaptureCurrentPage || capturingPage) return;
    const captureEpoch = uploadEpochRef.current;
    const sessionIdAtStart = activeSessionIdRef.current;
    const capturedUnit = currentUnit;
    setCapturingPage(true);
    try {
      const dataUrl = await onCaptureCurrentPage();
      if (
        dataUrl &&
        captureEpoch === uploadEpochRef.current &&
        activeSessionIdRef.current === sessionIdAtStart
      ) {
        setPageSnapshot(dataUrl);
        setPageSnapshotUnit(capturedUnit);
      }
    } finally {
      setCapturingPage(false);
    }
  }, [activeSessionIdRef, capturingPage, currentUnit, onCaptureCurrentPage, setCapturingPage, setPageSnapshot, setPageSnapshotUnit, uploadEpochRef]);

  const addPinnedContext = useCallback(
    (item: PinnedContextItem) => {
      setPinnedContexts((prev) => {
        if (prev.some((p) => p.id === item.id)) return prev;
        const next = [...prev.slice(0, 9), item];
        handleUpdateRuntimeOptions({ pinnedContexts: next });
        return next;
      });
    },
    [handleUpdateRuntimeOptions, setPinnedContexts]
  );

  const removePinnedContext = useCallback(
    (id: string) => {
      setPinnedContexts((prev) => {
        const next = prev.filter((p) => p.id !== id);
        handleUpdateRuntimeOptions({ pinnedContexts: next });
        return next;
      });
    },
    [handleUpdateRuntimeOptions, setPinnedContexts]
  );

  const clearAllPinnedContexts = useCallback(() => {
    setPinnedContexts([]);
    handleUpdateRuntimeOptions({ pinnedContexts: [] });
  }, [handleUpdateRuntimeOptions, setPinnedContexts]);

  return {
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
  };
}
