"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import type { HighlightItem, NoteItem } from "@/contracts";

export interface PendingDelete {
  kind: "note" | "highlight";
  item: NoteItem | HighlightItem;
  timerId: ReturnType<typeof setTimeout>;
}

interface UseUndoDeleteOptions {
  delayMs?: number;
  onRestoreNote?: (note: NoteItem) => void;
  onRestoreHighlight?: (hl: HighlightItem) => void;
  onDeleteCommitted?: (kind: "note" | "highlight", id: string) => void;
  onDeleteFailed?: () => void;
}

export function useUndoDelete({
  delayMs = 5000,
  onRestoreNote,
  onRestoreHighlight,
  onDeleteCommitted,
  onDeleteFailed,
}: UseUndoDeleteOptions) {
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const pendingRef = useRef<PendingDelete | null>(null);
  const callbacks = useRef({ onDeleteCommitted, onDeleteFailed, onRestoreNote, onRestoreHighlight });
  callbacks.current = { onDeleteCommitted, onDeleteFailed, onRestoreNote, onRestoreHighlight };

  const restore = useCallback((pd: PendingDelete) => {
    if (pd.kind === "note") callbacks.current.onRestoreNote?.(pd.item as NoteItem);
    else callbacks.current.onRestoreHighlight?.(pd.item as HighlightItem);
  }, []);

  const commitDeleteNow = useCallback((pd: PendingDelete) => {
    clearTimeout(pd.timerId);
    if (pendingRef.current === pd) {
      pendingRef.current = null;
    }
    const url =
      pd.kind === "note"
        ? `/api/notes/${pd.item.id}`
        : `/api/highlights/${pd.item.id}`;
    void fetch(url, { method: "DELETE", keepalive: true })
      .then((res) => {
        if (!res.ok && res.status !== 404) throw new Error(`HTTP ${res.status}`);
      })
      .then(
        () => callbacks.current.onDeleteCommitted?.(pd.kind, pd.item.id),
        () => {
          restore(pd);
          callbacks.current.onDeleteFailed?.();
        }
      );
  }, [restore]);

  useEffect(() => {
    const flushOnUnload = () => {
      if (pendingRef.current) {
        const pd = pendingRef.current;
        pendingRef.current = null;
        setPendingDelete(null);
        commitDeleteNow(pd);
      }
    };
    window.addEventListener("pagehide", flushOnUnload);
    return () => {
      window.removeEventListener("pagehide", flushOnUnload);
      if (pendingRef.current) {
        const pd = pendingRef.current;
        pendingRef.current = null;
        commitDeleteNow(pd);
      }
    };
  }, [commitDeleteNow]);

  const scheduleDelete = useCallback(
    (kind: "note" | "highlight", item: NoteItem | HighlightItem) => {
      if (pendingRef.current) {
        const prev = pendingRef.current;
        pendingRef.current = null;
        commitDeleteNow(prev);
      }

      const pd: PendingDelete = {
        kind,
        item,
        timerId: setTimeout(() => {
          if (pendingRef.current !== pd) return;
          pendingRef.current = null;
          setPendingDelete(null);
          commitDeleteNow(pd);
        }, delayMs),
      };

      pendingRef.current = pd;
      setPendingDelete(pd);
    },
    [commitDeleteNow, delayMs]
  );

  const undoDelete = useCallback(() => {
    const pd = pendingRef.current;
    if (!pd) return;
    pendingRef.current = null;
    clearTimeout(pd.timerId);
    setPendingDelete(null);
    restore(pd);
  }, [restore]);

  const dismissPendingDelete = useCallback(() => {
    const pd = pendingRef.current;
    if (!pd) return;
    pendingRef.current = null;
    setPendingDelete(null);
    commitDeleteNow(pd);
  }, [commitDeleteNow]);

  return {
    pendingDelete,
    scheduleDelete,
    undoDelete,
    dismissPendingDelete,
  };
}
