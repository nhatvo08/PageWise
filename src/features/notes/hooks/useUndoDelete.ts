"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import type { HighlightItem, NoteItem } from "@/contracts";

export interface PendingDelete {
  kind: "note" | "highlight";
  item: NoteItem | HighlightItem;
  timerId: ReturnType<typeof setTimeout>;
}

export function useUndoDelete(opts: {
  onRestoreNote: (note: NoteItem) => void;
  onRestoreHighlight: (hl: HighlightItem) => void;
  delayMs?: number;
}) {
  const { onRestoreNote, onRestoreHighlight, delayMs = 5000 } = opts;
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(
    null
  );
  const pendingRef = useRef<PendingDelete | null>(null);
  pendingRef.current = pendingDelete;

  const commitDeleteNow = useCallback((pd: PendingDelete) => {
    clearTimeout(pd.timerId);
    const url =
      pd.kind === "note"
        ? `/api/notes/${pd.item.id}`
        : `/api/highlights/${pd.item.id}`;
    fetch(url, { method: "DELETE" }).catch(() => {});
  }, []);

  useEffect(() => {
    return () => {
      if (pendingRef.current) {
        commitDeleteNow(pendingRef.current);
      }
    };
  }, [commitDeleteNow]);

  const scheduleDelete = useCallback(
    (kind: "note" | "highlight", item: NoteItem | HighlightItem) => {
      if (pendingRef.current) {
        commitDeleteNow(pendingRef.current);
      }
      const timerId = setTimeout(() => {
        const url =
          kind === "note"
            ? `/api/notes/${item.id}`
            : `/api/highlights/${item.id}`;
        fetch(url, { method: "DELETE" }).catch(() => {});
        setPendingDelete((curr) =>
          curr && curr.item.id === item.id ? null : curr
        );
      }, delayMs);
      setPendingDelete({ kind, item, timerId });
    },
    [commitDeleteNow, delayMs]
  );

  const undoDelete = useCallback(() => {
    const pd = pendingRef.current;
    if (!pd) return;
    clearTimeout(pd.timerId);
    setPendingDelete(null);
    if (pd.kind === "note") {
      onRestoreNote(pd.item as NoteItem);
    } else {
      onRestoreHighlight(pd.item as HighlightItem);
    }
  }, [onRestoreNote, onRestoreHighlight]);

  const dismissPendingDelete = useCallback(() => {
    if (pendingRef.current) {
      commitDeleteNow(pendingRef.current);
      setPendingDelete(null);
    }
  }, [commitDeleteNow]);

  return {
    pendingDelete,
    scheduleDelete,
    undoDelete,
    dismissPendingDelete,
  };
}
