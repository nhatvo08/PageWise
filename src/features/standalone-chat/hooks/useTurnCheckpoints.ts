"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { TurnCheckpointSummary } from "@/core";

export function useTurnCheckpoints(sessionId: string | null) {
  const [checkpoints, setCheckpoints] = useState<TurnCheckpointSummary[]>([]);

  const version = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++version.current;
    if (!sessionId) {
      setCheckpoints([]);
      return;
    }
    try {
      const res = await fetch(
        `/api/chat/sessions/${encodeURIComponent(sessionId)}/rewind`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = (await res.json()) as { checkpoints?: TurnCheckpointSummary[] };
      if (request === version.current && Array.isArray(data.checkpoints)) {
        setCheckpoints(data.checkpoints);
      }
    } catch {
      // non-fatal
    }
  }, [sessionId]);

  const invalidateRequest = useCallback(() => { version.current++; }, []);
  useEffect(() => {
    setCheckpoints([]);
    void refresh();
    return invalidateRequest;
  }, [invalidateRequest, refresh]);

  useEffect(() => {
    const onCheckpoint = (ev: Event) => {
      const cp = (ev as CustomEvent<TurnCheckpointSummary>).detail;
      if (!cp || !sessionId || cp.sessionId !== sessionId) return;
      version.current++;
      setCheckpoints((prev) => {
        const filtered = prev.filter((item) => item.id !== cp.id);
        return [cp, ...filtered].slice(0, 30);
      });
    };
    window.addEventListener("pagewise:turn-checkpoint", onCheckpoint);
    return () => window.removeEventListener("pagewise:turn-checkpoint", onCheckpoint);
  }, [sessionId]);

  return { checkpoints, refresh };
}
