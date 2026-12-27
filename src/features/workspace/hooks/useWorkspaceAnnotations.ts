"use client";

import { useCallback, useMemo, useState } from "react";
import type { HighlightAnchorRect } from "@/components/viewer/HighlightPopover";
import {
  createBookmarkApi,
  deleteBookmarkApi,
  updateBookmarkApi,
} from "@/features/bookmarks";
import type { PendingChatTrigger } from "@/features/chat";
import type {
  BookmarkItem,
  HighlightColor,
  HighlightItem,
  StudioTab,
  TextSelectionInfo,
} from "@/contracts";

interface UseWorkspaceAnnotationsArgs {
  docId: string;
  initialHighlights: HighlightItem[];
  initialBookmarks: BookmarkItem[];
  openStudioPanel: () => void;
  setActiveTab: (tab: StudioTab) => void;
  setPendingChatTrigger: (trigger: PendingChatTrigger | null) => void;
}

function mergeUpdatedHighlight(
  h: HighlightItem,
  id: string,
  patch: { color?: HighlightColor; note?: string },
  updatedFromServer: HighlightItem | undefined
): HighlightItem {
  if (h.id !== id) return h;
  if (updatedFromServer) {
    return {
      ...updatedFromServer,
      color: updatedFromServer.color as HighlightColor,
    };
  }
  return {
    ...h,
    ...(patch.color !== undefined ? { color: patch.color } : {}),
    ...(patch.note !== undefined ? { note: patch.note } : {}),
    updatedAt: Date.now(),
  };
}

function useHighlightActions({
  docId,
  initialHighlights,
  openStudioPanel,
  setActiveTab,
  setPendingChatTrigger,
}: Omit<UseWorkspaceAnnotationsArgs, "initialBookmarks">) {
  const [highlights, setHighlights] =
    useState<HighlightItem[]>(initialHighlights);
  const [inspectedHighlightState, setInspectedHighlightState] = useState<{
    id: string;
    rect: HighlightAnchorRect;
  } | null>(null);
  const [editingHighlightId, setEditingHighlightId] = useState<string | null>(
    null
  );

  const loadHighlights = useCallback(async () => {
    const res = await fetch(`/api/highlights?documentId=${docId}`);
    if (res.ok) {
      const data = await res.json();
      setHighlights(data.highlights || []);
    }
  }, [docId]);

  const handleCreateHighlight = useCallback(
    async (
      selection: TextSelectionInfo,
      color: HighlightColor,
      openNote: boolean
    ) => {
      const res = await fetch("/api/highlights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: docId,
          color,
          selectedText: selection.text,
          unitIndex: selection.unitIndex,
          unitLabel: selection.unitLabel,
          locatorJson: selection.locator
            ? JSON.stringify(selection.locator)
            : "{}",
        }),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (!data.highlight) return;
      setHighlights((prev) => [data.highlight, ...prev]);
      if (openNote) {
        setEditingHighlightId(data.highlight.id);
        setActiveTab("notes");
        openStudioPanel();
      }
    },
    [docId, openStudioPanel, setActiveTab]
  );

  const handleSelectHighlight = useCallback(
    (item: HighlightItem) => {
      setEditingHighlightId(item.id);
      setActiveTab("notes");
      openStudioPanel();
    },
    [openStudioPanel, setActiveTab]
  );

  const handleInspectHighlight = useCallback(
    (item: HighlightItem, rect: HighlightAnchorRect) => {
      setInspectedHighlightState({ id: item.id, rect });
    },
    []
  );

  const closeInspectedHighlight = useCallback(() => {
    setInspectedHighlightState(null);
  }, []);

  const clearEditingHighlight = useCallback(() => {
    setEditingHighlightId(null);
  }, []);

  const inspectedHighlight = useMemo(() => {
    if (!inspectedHighlightState) return null;
    const found = highlights.find((h) => h.id === inspectedHighlightState.id);
    if (!found) return null;
    return { item: found, rect: inspectedHighlightState.rect };
  }, [inspectedHighlightState, highlights]);

  const handleUpdateHighlight = useCallback(
    async (id: string, patch: { color?: HighlightColor; note?: string }) => {
      const res = await fetch(`/api/highlights/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) return;
      const data = await res.json().catch(() => ({}));
      const updatedFromServer = data.highlight as HighlightItem | undefined;
      setHighlights((prev) =>
        prev.map((h) => mergeUpdatedHighlight(h, id, patch, updatedFromServer))
      );
    },
    []
  );

  const handleDeleteHighlight = useCallback(async (id: string) => {
    const res = await fetch(`/api/highlights/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!res.ok) return;
    setHighlights((prev) => prev.filter((h) => h.id !== id));
    setInspectedHighlightState((prev) => (prev?.id === id ? null : prev));
  }, []);

  const handleAskAiFromHighlight = useCallback(
    (item: HighlightItem) => {
      openStudioPanel();
      setActiveTab("chat");
      setPendingChatTrigger({
        selection: {
          text: item.selectedText,
          unitIndex: item.unitIndex,
          unitLabel: item.unitLabel,
          rect: { top: 0, left: 0, width: 0, height: 0 },
        },
        action: "ask",
        nonce: Date.now(),
      });
    },
    [openStudioPanel, setActiveTab, setPendingChatTrigger]
  );

  return {
    highlights,
    setHighlights,
    inspectedHighlight,
    editingHighlightId,
    clearEditingHighlight,
    loadHighlights,
    handleCreateHighlight,
    handleSelectHighlight,
    handleInspectHighlight,
    closeInspectedHighlight,
    handleUpdateHighlight,
    handleDeleteHighlight,
    handleAskAiFromHighlight,
  };
}

function useBookmarkActions(docId: string, initialBookmarks: BookmarkItem[]) {
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(initialBookmarks);

  const handleCreateBookmark = useCallback(
    async (payload: {
      unitIndex: number;
      unitLabel: string;
      title: string;
      note?: string;
    }): Promise<BookmarkItem | null> => {
      try {
        const created = await createBookmarkApi({
          documentId: docId,
          unitIndex: payload.unitIndex,
          unitLabel: payload.unitLabel,
          title: payload.title,
          note: payload.note ?? "",
        });
        setBookmarks((prev) => {
          const filtered = prev.filter((b) => b.id !== created.id);
          return [...filtered, created].sort(
            (a, b) => a.unitIndex - b.unitIndex || b.createdAt - a.createdAt
          );
        });
        return created;
      } catch {
        return null;
      }
    },
    [docId]
  );

  const handleUpdateBookmark = useCallback(
    async (
      id: string,
      patch: { title?: string; note?: string }
    ): Promise<BookmarkItem | null> => {
      try {
        const updated = await updateBookmarkApi(id, patch);
        setBookmarks((prev) =>
          prev.map((b) => (b.id === updated.id ? updated : b))
        );
        return updated;
      } catch {
        return null;
      }
    },
    []
  );

  const handleDeleteBookmark = useCallback(async (id: string) => {
    try {
      await deleteBookmarkApi(id);
      setBookmarks((prev) => prev.filter((b) => b.id !== id));
    } catch {
      // ignore transient failure
    }
  }, []);

  return {
    bookmarks,
    handleCreateBookmark,
    handleUpdateBookmark,
    handleDeleteBookmark,
  };
}

export function useWorkspaceAnnotations({
  docId,
  initialHighlights,
  initialBookmarks,
  openStudioPanel,
  setActiveTab,
  setPendingChatTrigger,
}: UseWorkspaceAnnotationsArgs) {
  const highlightState = useHighlightActions({
    docId,
    initialHighlights,
    openStudioPanel,
    setActiveTab,
    setPendingChatTrigger,
  });
  const bookmarkState = useBookmarkActions(docId, initialBookmarks);

  return useMemo(
    () => ({
      ...highlightState,
      ...bookmarkState,
    }),
    [highlightState, bookmarkState]
  );
}
