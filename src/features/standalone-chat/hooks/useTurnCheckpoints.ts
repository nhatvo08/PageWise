"use client";

import { useCallback, useEffect, useState } from "react";
import type { TurnCheckpointSummary } from "@/core";

export function useTurnCheckpoints(sessionId: string | null) {
  const [checkpoints, setCheckpoints] = useState<TurnCheckpointSummary[]>([]);

  const refresh = useCallback(async () => {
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
      if (Array.isArray(data.checkpoints)) {
        setCheckpoints(data.checkpoints);
      }
    } catch {
      // non-fatal
    }
  }, [sessionId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const onCheckpoint = (ev: Event) => {
      const cp = (ev as CustomEvent<TurnCheckpointSummary>).detail;
      if (!cp || (sessionId && cp.sessionId !== sessionId)) return;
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
