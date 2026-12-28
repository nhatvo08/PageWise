"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface QueuedChatMessage {
  id: string;
  text: string;
  createdAt: number;
}

export interface UseChatQueueAndSteerOptions {
  sessionId?: string | null;
  streaming: boolean;
  onSendQueued: (text: string) => void | Promise<void>;
  onStop?: () => void;
}

const MAX_QUEUE_SIZE = 5;

function makeQueuedId(): string {
  return `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function useChatQueueAndSteer({
  sessionId,
  streaming,
  onSendQueued,
  onStop,
}: UseChatQueueAndSteerOptions) {
  const [queue, setQueue] = useState<QueuedChatMessage[]>([]);
  const [steeringBusy, setSteeringBusy] = useState(false);
  const [lastSteeredNotice, setLastSteeredNotice] = useState<string | null>(null);

  const prevStreamingRef = useRef(streaming);
  const prevSessionRef = useRef(sessionId);
  const queueRef = useRef(queue);
  queueRef.current = queue;
  const onSendQueuedRef = useRef(onSendQueued);
  onSendQueuedRef.current = onSendQueued;
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (prevSessionRef.current !== sessionId) {
      prevSessionRef.current = sessionId;
      setQueue([]);
      setLastSteeredNotice(null);
    }
  }, [sessionId]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  // Automatically flush the next queued message when streaming finishes.
  useEffect(() => {
    const wasStreaming = prevStreamingRef.current;
    prevStreamingRef.current = streaming;
    if (wasStreaming && !streaming && queueRef.current.length > 0) {
      const [next, ...rest] = queueRef.current;
      setQueue(rest);
      const timer = setTimeout(() => {
        void onSendQueuedRef.current(next.text);
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [streaming]);

  const showSteeredNotice = useCallback((text: string) => {
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    setLastSteeredNotice(text);
    noticeTimerRef.current = setTimeout(() => {
      setLastSteeredNotice(null);
    }, 4500);
  }, []);

  const enqueue = useCallback((text: string): boolean => {
    const clean = text.trim();
    if (!clean) return false;
    let added = false;
    setQueue((prev) => {
      if (prev.length >= MAX_QUEUE_SIZE) return prev;
      added = true;
      return [...prev, { id: makeQueuedId(), text: clean, createdAt: Date.now() }];
    });
    return added;
  }, []);

  const submitWhileStreaming = useCallback(
    async (
      rawText: string,
      mode: "auto" | "queue" = "auto"
    ): Promise<{ mode: "steered" | "queued" | "full" | "empty" }> => {
      const text = rawText.trim();
      if (!text) return { mode: "empty" };
      if (mode === "queue" || !sessionId) {
        return enqueue(text) ? { mode: "queued" } : { mode: "full" };
      }

      setSteeringBusy(true);
      try {
        const res = await fetch("/api/chat/runs/active/steer", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId, text }),
        });
        if (res.ok) {
          const data = (await res.json()) as { accepted?: boolean; mode?: string };
          if (data.accepted && data.mode === "steered") {
            showSteeredNotice(text);
            return { mode: "steered" };
          }
        }
      } catch {
        // Network error — safely fall back to client queue
      } finally {
        setSteeringBusy(false);
      }

      return enqueue(text) ? { mode: "queued" } : { mode: "full" };
    },
    [enqueue, sessionId, showSteeredNotice]
  );

  const removeQueued = useCallback((id: string) => {
    setQueue((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const editQueued = useCallback((id: string, nextText: string) => {
    const clean = nextText.trim();
    if (!clean) {
      setQueue((prev) => prev.filter((item) => item.id !== id));
      return;
    }
    setQueue((prev) =>
      prev.map((item) => (item.id === id ? { ...item, text: clean } : item))
    );
  }, []);

  const sendQueuedNow = useCallback(
    (id: string) => {
      const target = queueRef.current.find((item) => item.id === id);
      if (!target) return;
      setQueue((prev) => prev.filter((item) => item.id !== id));
      if (streaming && onStop) {
        // Put target at the very front so auto-flush sends it immediately after stop settles.
        setQueue((prev) => [target, ...prev]);
        onStop();
      } else {
        void onSendQueuedRef.current(target.text);
      }
    },
    [onStop, streaming]
  );

  const clearQueue = useCallback(() => {
    setQueue([]);
  }, []);

  return {
    queue,
    steeringBusy,
    lastSteeredNotice,
    submitWhileStreaming,
    enqueue,
    removeQueued,
    editQueued,
    sendQueuedNow,
    clearQueue,
  };
}
