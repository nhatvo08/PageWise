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
}

export function useUndoDelete({
  delayMs = 5000,
  onRestoreNote,
  onRestoreHighlight,
  onDeleteCommitted,
}: UseUndoDeleteOptions) {
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const pendingRef = useRef<PendingDelete | null>(null);
  const committedCbRef = useRef(onDeleteCommitted);
  committedCbRef.current = onDeleteCommitted;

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
      .then(() => {
        committedCbRef.current?.(pd.kind, pd.item.id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const flushOnUnload = () => {
      if (pendingRef.current) {
        const pd = pendingRef.current;
        pendingRef.current = null;
        commitDeleteNow(pd);
      }
    };
    window.addEventListener("beforeunload", flushOnUnload);
    return () => {
      window.removeEventListener("beforeunload", flushOnUnload);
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
    if (pd.kind === "note") {
      onRestoreNote?.(pd.item as NoteItem);
    } else {
      onRestoreHighlight?.(pd.item as HighlightItem);
    }
  }, [onRestoreNote, onRestoreHighlight]);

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
