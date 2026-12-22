import { useCallback } from "react";
import type { TutorMode } from "@/contracts";
import { translations } from "@/lib/i18n/translations";
import type { ReaderChatState } from "./useReaderChatState";

export function useReaderFollowups({
  followupAbortRef, documentId, locale, selectedProviderId, activeSessionIdRef, setFollowups,
  stoppingRef, isStreamingRef, abortControllerRef, setMessages, setErrorMsg, localeRef,
  beforeSendRef, setStreaming, setRunningSessionIds,
}: ReaderChatState) {
  const fetchFollowups = useCallback(
    async (
      sessionId: string,
      userText: string,
      assistantText: string,
      mode: TutorMode
    ) => {
      if (!assistantText.trim() || assistantText.length < 40) return;
      followupAbortRef.current?.abort();
      const ctrl = new AbortController();
      followupAbortRef.current = ctrl;
      try {
        const res = await fetch("/api/ai/followups", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ctrl.signal,
          body: JSON.stringify({
            documentId,
            userMessage: userText.slice(0, 1800),
            assistantMessage: assistantText.slice(0, 5500),
            tutorMode: mode,
            locale,
            providerId: selectedProviderId || undefined,
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (
          !ctrl.signal.aborted &&
          activeSessionIdRef.current === sessionId &&
          Array.isArray(data.suggestions)
        ) {
          setFollowups(data.suggestions);
        }
      } catch {
        // non-fatal
      }
    },
    [
      activeSessionIdRef, documentId, followupAbortRef, locale, selectedProviderId, setFollowups,
    ]
  );

  const handleStopStreaming = useCallback(async () => {
    const sid = activeSessionIdRef.current;
    if (!sid || stoppingRef.current || !isStreamingRef.current) return;
    stoppingRef.current = true;
    abortControllerRef.current?.abort();
    const stop = new AbortController();
    abortControllerRef.current = stop;
    const query = `?sessionId=${encodeURIComponent(sid)}`;
    try {
      const response = await fetch(`/api/ai/chat${query}`, { method: "DELETE" });
      if (!response.ok) throw new Error();
      const detail = await fetch(`/api/ai/sessions${query}`, { signal: stop.signal });
      if (!detail.ok) throw new Error();
      const data = await detail.json();
      if (!stop.signal.aborted && data.messages) setMessages(data.messages);
    } catch {
      if (!stop.signal.aborted) {
        setErrorMsg(translations[localeRef.current].chatStopFailed);
        const snapshot = beforeSendRef.current;
        if (snapshot) {
          setMessages((prev) => prev.at(-1)?.content ? prev : snapshot);
        }
      }
    } finally {
      if (abortControllerRef.current === stop) {
        abortControllerRef.current = null;
        stoppingRef.current = false;
        beforeSendRef.current = null;
        isStreamingRef.current = false;
        setStreaming(false);
        setRunningSessionIds((prev) => {
          const next = new Set(prev);
          next.delete(sid);
          return next;
        });
      }
    }
  }, [
    abortControllerRef, activeSessionIdRef, beforeSendRef, isStreamingRef, localeRef,
    setErrorMsg, setMessages, setRunningSessionIds, setStreaming, stoppingRef,
  ]);

  return { fetchFollowups, handleStopStreaming };
}
