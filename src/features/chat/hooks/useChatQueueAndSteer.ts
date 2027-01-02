"use client";

import { useCallback, useLayoutEffect, useEffect, useRef, useState } from "react";

export interface QueuedChatMessage {
  id: string;
  text: string;
  createdAt: number;
}

export interface UseChatQueueAndSteerOptions {
  sessionId?: string | null;
  streaming: boolean;
  blocked?: boolean;
  onSendQueued: (text: string, claim: () => boolean) => void | Promise<void>;
  onStop?: () => void;
}

const MAX_QUEUE_SIZE = 5;

export function useChatQueueAndSteer({
  sessionId,
  streaming,
  blocked,
  onSendQueued,
  onStop,
}: UseChatQueueAndSteerOptions) {
  const [queue, setQueue] = useState<QueuedChatMessage[]>([]);
  const [steeringBusy, setSteeringBusy] = useState(false);
  const [lastSteeredNotice, setLastSteeredNotice] = useState<string | null>(null);
  const queueRef = useRef<QueuedChatMessage[]>([]);
  const pending = useRef(new Set<AbortController>());
  const onSendQueuedRef = useRef(onSendQueued);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [full, setFull] = useState(false);

  // React may defer state updaters. Reserve capacity synchronously, including
  // outstanding steering requests which may need to fall back to the queue.
  const publish = useCallback((next: QueuedChatMessage[]) => {
    queueRef.current = next;
    setQueue(next);
    setFull(false);
  }, []);

  useLayoutEffect(() => {
    onSendQueuedRef.current = onSendQueued;
  }, [onSendQueued]);

  useLayoutEffect(() => {
    publish([]);
    setSteeringBusy(false);
    setLastSteeredNotice(null);
    const requests = pending.current;
    return () => {
      queueRef.current = [];
      for (const request of requests) request.abort();
      requests.clear();
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, [sessionId, publish]);

  // A late steering rejection can arrive after streaming has already ended.
  // Keep the item until the send pipeline passes its own guards and claims it.
  useEffect(() => {
    const next = queue[0];
    if (streaming || blocked || !next || !sessionId) return;
    const timer = setTimeout(() => {
      if (queueRef.current[0] !== next) return;
      void onSendQueuedRef.current(next.text, () => {
        if (queueRef.current[0] !== next) return false;
        publish(queueRef.current.slice(1));
        return true;
      });
    }, 60);
    return () => clearTimeout(timer);
  }, [streaming, blocked, queue, sessionId, publish]);

  const hasSpace = useCallback(() => {
    if (queueRef.current.length + pending.current.size < MAX_QUEUE_SIZE) return true;
    setFull(true);
    return false;
  }, []);

  const enqueue = useCallback((text: string): boolean => {
    const clean = text.trim();
    if (!clean || !hasSpace()) return false;
    const id = `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
    publish([...queueRef.current, { id, text: clean, createdAt: Date.now() }]);
    return true;
  }, [hasSpace, publish]);

  const submitWhileStreaming = useCallback(
    async (
      rawText: string,
      mode: "auto" | "queue" = "auto",
      onReserved?: () => void
    ): Promise<{ mode: "steered" | "queued" | "full" | "empty" }> => {
      const text = rawText.trim();
      if (!text) return { mode: "empty" };
      if (!hasSpace()) return { mode: "full" };
      if (mode === "queue" || !sessionId || text.length > 4000) {
        if (!enqueue(text)) return { mode: "full" };
        onReserved?.();
        return { mode: "queued" };
      }

      const ctrl = new AbortController();
      pending.current.add(ctrl);
      onReserved?.();
      setSteeringBusy(true);
      try {
        const res = await fetch("/api/chat/runs/active/steer", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(15000)]),
          body: JSON.stringify({ sessionId, text }),
        });
        if (res.ok) {
          const data = (await res.json()) as { accepted?: boolean; mode?: string };
          if (!ctrl.signal.aborted && data.accepted && data.mode === "steered") {
            if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
            setLastSteeredNotice(text);
            noticeTimerRef.current = setTimeout(() => setLastSteeredNotice(null), 4500);
            return { mode: "steered" };
          }
        }
      } catch {
        // The reserved slot is still available for a normal turn.
      } finally {
        pending.current.delete(ctrl);
        if (!ctrl.signal.aborted) {
          setSteeringBusy(pending.current.size > 0);
          setFull(false);
        }
      }
      if (ctrl.signal.aborted) return { mode: "empty" };
      return enqueue(text) ? { mode: "queued" } : { mode: "full" };
    },
    [enqueue, hasSpace, sessionId]
  );

  const removeQueued = useCallback((id: string) => {
    publish(queueRef.current.filter((item) => item.id !== id));
  }, [publish]);

  const editQueued = useCallback((id: string, nextText: string) => {
    const clean = nextText.trim();
    if (!clean) return removeQueued(id);
    publish(queueRef.current.map((item) => item.id === id ? { ...item, text: clean } : item));
  }, [publish, removeQueued]);

  const sendQueuedNow = useCallback(
    (id: string) => {
      const target = queueRef.current.find((item) => item.id === id);
      if (!target) return;
      publish([target, ...queueRef.current.filter((item) => item.id !== id)]);
      if (streaming) onStop?.();
    },
    [onStop, publish, streaming]
  );

  const clearQueue = useCallback(() => publish([]), [publish]);

  return {
    queue, full, steeringBusy, lastSteeredNotice, submitWhileStreaming,
    enqueue, removeQueued, editQueued, sendQueuedNow, clearQueue,
  };
}
