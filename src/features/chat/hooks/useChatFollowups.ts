"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export function useChatFollowups(args: {
  surface: "standalone" | "course";
  courseId?: string;
  sessionId?: string | null;
  streaming: boolean;
  lastUserText?: string;
  lastAssistantText?: string;
  lastAssistantId?: string;
  locale: "vi" | "en";
  enabled?: boolean;
}) {
  const {
    surface,
    courseId,
    sessionId,
    streaming,
    lastUserText,
    lastAssistantText,
    lastAssistantId,
    locale,
    enabled = true,
  } = args;

  const [suggestions, setSuggestions] = useState<string[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const fetchedForIdRef = useRef<string | null>(null);
  const prevStreamingRef = useRef(streaming);

  useEffect(() => {
    setSuggestions([]);
    fetchedForIdRef.current = null;
    abortRef.current?.abort();
  }, [sessionId]);

  useEffect(() => {
    const wasStreaming = prevStreamingRef.current;
    prevStreamingRef.current = streaming;
    if (streaming) {
      setSuggestions([]);
      abortRef.current?.abort();
      return;
    }
    if (
      !enabled ||
      !wasStreaming ||
      !lastAssistantId ||
      !lastUserText?.trim() ||
      !lastAssistantText?.trim() ||
      lastAssistantText.trim().length < 24 ||
      fetchedForIdRef.current === lastAssistantId
    ) {
      return;
    }

    fetchedForIdRef.current = lastAssistantId;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    void fetch("/api/ai/followups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: ctrl.signal,
      body: JSON.stringify({
        surface,
        courseId,
        userMessage: lastUserText.slice(0, 2000),
        assistantMessage: lastAssistantText.slice(0, 4000),
        locale,
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { suggestions?: string[] } | null) => {
        if (!ctrl.signal.aborted && Array.isArray(data?.suggestions)) {
          setSuggestions(data.suggestions.slice(0, 3));
        }
      })
      .catch(() => {
        // Optional UX enhancement — ignore errors cleanly
      });

    return () => {
      ctrl.abort();
    };
  }, [
    courseId,
    enabled,
    lastAssistantId,
    lastAssistantText,
    lastUserText,
    locale,
    streaming,
    surface,
  ]);

  const clearSuggestions = useCallback(() => setSuggestions([]), []);

  return { suggestions, clearSuggestions };
}
