"use client";

import { useEffect, useState } from "react";
import { useEventCallback } from "@/shared/useEventCallback";
import type { ChatRuntimeOptions } from "./types";

export interface SessionEdits {
  settings?: ChatRuntimeOptions;
  customSystemPrompt?: string;
  assistantId?: string;
  providerId?: string;
}

type Write = (id: string, changes: SessionEdits) => Promise<unknown>;

// Coalesce typing and toggles, then serialize requests for each conversation.
// Switching sessions flushes the captured ID even if React has already moved on.
export function createSessionEdits(write: Write, onFailure: (id: string) => void) {
  const pending = new Map<string, { changes: SessionEdits; timer: ReturnType<typeof setTimeout> }>();
  const writing = new Map<string, Promise<void>>();

  function flush(id: string) {
    const entry = pending.get(id);
    const previous = writing.get(id);
    if (!entry) return previous;
    clearTimeout(entry.timer);
    pending.delete(id);
    const send = async () => {
      try {
        await write(id, entry.changes);
      } catch {
        onFailure(id);
      }
    };
    const task = previous ? previous.then(send) : send();
    writing.set(id, task);
    void task.then(() => {
      if (writing.get(id) === task) writing.delete(id);
    });
    return task;
  }

  function queue(id: string, changes: SessionEdits, delay = 250) {
    const entry = pending.get(id);
    if (entry) clearTimeout(entry.timer);
    pending.set(id, {
      changes: { ...entry?.changes, ...changes },
      timer: setTimeout(() => void flush(id), delay),
    });
  }

  function flushAll() {
    for (const id of pending.keys()) void flush(id);
  }

  return { queue, flush, flushAll };
}

export function useSessionEdits(write: Write, onFailure: (id: string) => void) {
  const save = useEventCallback(write);
  const report = useEventCallback(onFailure);
  const [edits] = useState(() => createSessionEdits(save, report));
  useEffect(() => {
    window.addEventListener("pagehide", edits.flushAll);
    return () => {
      window.removeEventListener("pagehide", edits.flushAll);
      edits.flushAll();
    };
  }, [edits]);
  return edits;
}
