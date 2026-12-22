"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import type {
  HighlightItem,
  NoteCanvasItem,
  NoteFolderItem,
  NoteItem,
} from "@/contracts";
import type { Locale } from "@/lib/i18n/translations";
import {
  createCanvasApi,
  createNoteApi,
  createNoteFolderApi,
  deleteCanvasApi,
  deleteNoteFolderApi,
  fetchNotesApi,
  openDailyNoteApi,
  updateCanvasApi,
  updateNoteApi,
  updateNoteFolderApi,
} from "../api";
import { extractWikiLinks, normalizeNoteKey } from "../wikilink-parser";
import { usePreferences } from "@/features/settings";
import { onVaultChange, notifyVaultChange } from "../vault-events";
import { useUndoDelete } from "./useUndoDelete";

export type VaultTabKind = "note" | "graph" | "canvas" | "synthesis";

export interface VaultTab {
  key: string; // note:<id> | graph:global | canvas:<id> | synthesis:crossdoc
  kind: VaultTabKind;
  entityId?: string;
  title: string;
}

function computeNoteGraphSignature(note: NoteItem): string {
  const links = extractWikiLinks(note.content)
    .filter((l) => l.linkType !== "unit_ref")
    .map((l) => `${l.linkType}:${l.targetDocId || normalizeNoteKey(l.targetTitle)}`)
    .sort()
    .join(",");
  const tags = [...note.tags].map((t) => t.toLowerCase()).sort().join(",");
  const aliases = [...note.aliases].map((a) => normalizeNoteKey(a)).sort().join(",");
  return `${normalizeNoteKey(note.title)}|${note.documentId || ""}|${tags}|${aliases}|${links}`;
}

export interface VaultDocSummary {
  id: string;
  title: string;
}

interface NavHistoryState {
  stack: string[];
  index: number;
}

export function useVaultState(locale: Locale) {
  const { vaultAutoSyncOnSave } = usePreferences().knowledgeWorkspaceSettings;
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [folders, setFolders] = useState<NoteFolderItem[]>([]);
  const [canvases, setCanvases] = useState<NoteCanvasItem[]>([]);
  const [documents, setDocuments] = useState<VaultDocSummary[]>([]);
  const [highlights, setHighlights] = useState<HighlightItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [tabs, setTabs] = useState<VaultTab[]>([]);
  const [activeTabKey, setActiveTabKeyState] = useState<string | null>(null);
  const [splitTabKey, setSplitTabKey] = useState<string | null>(null);
  const [navHistory, setNavHistory] = useState<NavHistoryState>({
    stack: [],
    index: -1,
  });
  const [graphVersion, setGraphVersion] = useState(0);
  const [deletingCanvasIds, setDeletingCanvasIds] = useState<Set<string>>(
    () => new Set()
  );
  const pendingDeletedNoteIdRef = useRef<string | null>(null);
  const lastDeletedTabKeyRef = useRef<string | null>(null);

  const restoreNote = useCallback((restored: NoteItem) => {
    pendingDeletedNoteIdRef.current = null;
    setNotes((prev) => [restored, ...prev.filter((n) => n.id !== restored.id)]);
    if (lastDeletedTabKeyRef.current === `note:${restored.id}`) {
      lastDeletedTabKeyRef.current = null;
      const tabKey = `note:${restored.id}`;
      setTabs((prev) =>
        prev.some((t) => t.key === tabKey)
          ? prev
          : [
              ...prev,
              {
                key: tabKey,
                kind: "note",
                entityId: restored.id,
                title: restored.title.trim() || "Untitled",
              },
            ]
      );
      setActiveTabKeyState(tabKey);
    }
    setGraphVersion((v) => v + 1);
  }, []);

  const restoreHighlight = useCallback(
    (restored: HighlightItem) =>
      setHighlights((prev) => [
        restored,
        ...prev.filter((h) => h.id !== restored.id),
      ]),
    []
  );

  const handleDeleteCommitted = useCallback(() => {
    pendingDeletedNoteIdRef.current = null;
    lastDeletedTabKeyRef.current = null;
    setGraphVersion((v) => v + 1);
  }, []);

  const { pendingDelete, scheduleDelete, undoDelete } = useUndoDelete({
    onRestoreNote: restoreNote,
    onRestoreHighlight: restoreHighlight,
    onDeleteCommitted: handleDeleteCommitted,
  });

  const pendingDeletedNoteId =
    pendingDelete?.kind === "note" ? pendingDelete.item.id : null;
  pendingDeletedNoteIdRef.current = pendingDeletedNoteId;

  const loadVault = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    try {
      const data = await fetchNotesApi({
        includeHighlights: true,
        includeVaultMeta: true,
      });
      const pendingId = pendingDeletedNoteIdRef.current;
      const loadedNotes = (data.notes || []).filter(
        (n) => !pendingId || n.id !== pendingId
      );
      const loadedCanvases = data.canvases || [];
      setNotes(loadedNotes);
      setHighlights(data.highlights || []);
      setDocuments(data.documents || []);
      setFolders(data.folders || []);
      setCanvases(loadedCanvases);
      // Keep open tab titles in sync after silent reload (e.g. ZIP import / folder sync)
      const noteTitleMap = new Map(
        loadedNotes.map((n) => [n.id, n.title.trim() || "Untitled"])
      );
      const canvasTitleMap = new Map(
        loadedCanvases.map((c) => [c.id, c.title])
      );
      setTabs((prev) =>
        prev.map((t) => {
          if (t.kind === "note" && t.entityId && noteTitleMap.has(t.entityId)) {
            return { ...t, title: noteTitleMap.get(t.entityId)! };
          }
          if (
            t.kind === "canvas" &&
            t.entityId &&
            canvasTitleMap.has(t.entityId)
          ) {
            return { ...t, title: canvasTitleMap.get(t.entityId)! };
          }
          return t;
        })
      );
      setGraphVersion((v) => v + 1);
    } finally {
      if (!opts?.silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadVault();
    return onVaultChange(() => void loadVault({ silent: true }));
  }, [loadVault]);

  // Keep Graph & Synthesis tab titles reactive when locale switches
  useEffect(() => {
    const graphLabel = locale === "vi" ? "Đồ thị tri thức" : "Knowledge Graph";
    const synthLabel =
      locale === "vi" ? "Tổng hợp liên tài liệu" : "Cross-Doc AI";
    setTabs((prev) =>
      prev.map((t) => {
        if (t.key === "graph:global") return { ...t, title: graphLabel };
        if (t.key === "synthesis:crossdoc") return { ...t, title: synthLabel };
        return t;
      })
    );
  }, [locale]);

  const pushHistory = useCallback((tabKey: string) => {
    setNavHistory((prev) => {
      const sliced = prev.stack.slice(0, prev.index + 1);
      if (sliced[sliced.length - 1] === tabKey) return prev;
      const next = [...sliced, tabKey].slice(-40);
      return { stack: next, index: next.length - 1 };
    });
  }, []);

  const selectTab = useCallback(
    (key: string | null) => {
      setActiveTabKeyState(key);
      if (key) pushHistory(key);
    },
    [pushHistory]
  );

  const openTab = useCallback(
    (tab: VaultTab, options?: { inSplit?: boolean }) => {
      setTabs((prev) => {
        const exists = prev.find((t) => t.key === tab.key);
        if (exists) {
          return prev.map((t) =>
            t.key === tab.key ? { ...t, title: tab.title } : t
          );
        }
        return [...prev, tab];
      });
      if (options?.inSplit) {
        setSplitTabKey(tab.key);
      } else {
        setActiveTabKeyState(tab.key);
        pushHistory(tab.key);
      }
    },
    [pushHistory]
  );

  const openNoteTab = useCallback(
    (note: NoteItem, options?: { inSplit?: boolean }) => {
      openTab(
        {
          key: `note:${note.id}`,
          kind: "note",
          entityId: note.id,
          title: note.title.trim() || "Untitled",
        },
        options
      );
    },
    [openTab]
  );

  const openGraphTab = useCallback(
    (options?: { inSplit?: boolean }) => {
      openTab(
        {
          key: "graph:global",
          kind: "graph",
          title: locale === "vi" ? "Đồ thị tri thức" : "Knowledge Graph",
        },
        options
      );
    },
    [openTab, locale]
  );

  const openSynthesisTab = useCallback(
    (options?: { inSplit?: boolean }) => {
      openTab(
        {
          key: "synthesis:crossdoc",
          kind: "synthesis",
          title: locale === "vi" ? "Tổng hợp liên tài liệu" : "Cross-Doc AI",
        },
        options
      );
    },
    [openTab, locale]
  );

  const openCanvasTab = useCallback(
    (canvas: NoteCanvasItem, options?: { inSplit?: boolean }) => {
      openTab(
        {
          key: `canvas:${canvas.id}`,
          kind: "canvas",
          entityId: canvas.id,
          title: canvas.title,
        },
        options
      );
    },
    [openTab]
  );

  const closeTab = useCallback(
    (key: string) => {
      const idx = tabs.findIndex((t) => t.key === key);
      const nextTabs = tabs.filter((t) => t.key !== key);
      setTabs(nextTabs);
      if (activeTabKey === key) {
        const fallback = nextTabs[Math.max(0, idx - 1)]?.key ?? null;
        setActiveTabKeyState(fallback);
      }
      if (splitTabKey === key) {
        setSplitTabKey(null);
      }
      setNavHistory((prev) => {
        const nextStack: string[] = [];
        let nextIndex = -1;
        for (let i = 0; i < prev.stack.length; i++) {
          const item = prev.stack[i];
          if (item === key) continue;
          // Collapse adjacent duplicate entries created by removing an intermediate tab
          if (nextStack.length > 0 && nextStack[nextStack.length - 1] === item) {
            if (i <= prev.index) nextIndex = nextStack.length - 1;
            continue;
          }
          nextStack.push(item);
          if (i <= prev.index) {
            nextIndex = nextStack.length - 1;
          }
        }
        return {
          stack: nextStack,
          index: nextStack.length === 0 ? -1 : Math.max(0, nextIndex),
        };
      });
    },
    [tabs, activeTabKey, splitTabKey]
  );

  const navigateBack = useCallback(() => {
    const openKeySet = new Set(tabs.map((t) => t.key));
    let targetIdx = navHistory.index - 1;
    while (targetIdx >= 0 && !openKeySet.has(navHistory.stack[targetIdx])) {
      targetIdx--;
    }
    if (targetIdx < 0) return;
    const targetKey = navHistory.stack[targetIdx];
    setNavHistory((prev) => ({ ...prev, index: targetIdx }));
    setActiveTabKeyState(targetKey);
  }, [navHistory, tabs]);

  const navigateForward = useCallback(() => {
    const openKeySet = new Set(tabs.map((t) => t.key));
    let targetIdx = navHistory.index + 1;
    while (
      targetIdx < navHistory.stack.length &&
      !openKeySet.has(navHistory.stack[targetIdx])
    ) {
      targetIdx++;
    }
    if (targetIdx >= navHistory.stack.length) return;
    const targetKey = navHistory.stack[targetIdx];
    setNavHistory((prev) => ({ ...prev, index: targetIdx }));
    setActiveTabKeyState(targetKey);
  }, [navHistory, tabs]);

  const noteById = useMemo(
    () => new Map(notes.map((n) => [n.id, n])),
    [notes]
  );

  const resolveNoteByTitle = useCallback(
    (targetTitle: string): NoteItem | null => {
      const norm = normalizeNoteKey(targetTitle);
      if (!norm) return null;
      const byTitle = notes.find((n) => normalizeNoteKey(n.title) === norm);
      if (byTitle) return byTitle;
      return (
        notes.find((n) =>
          n.aliases.some((a) => normalizeNoteKey(a) === norm)
        ) ?? null
      );
    },
    [notes]
  );

  const handleCreateNote = useCallback(
    async (opts?: {
      title?: string;
      content?: string;
      folderId?: string | null;
      documentId?: string | null;
      inSplit?: boolean;
    }) => {
      const { note } = await createNoteApi({
        title: opts?.title ?? (locale === "vi" ? "Ghi chú mới" : "Untitled Note"),
        content: opts?.content ?? "",
        folderId: opts?.folderId ?? null,
        documentId: opts?.documentId ?? null,
      });
      setNotes((prev) => [note, ...prev]);
      setGraphVersion((v) => v + 1);
      openNoteTab(note, { inSplit: opts?.inSplit });
      return note;
    },
    [locale, openNoteTab]
  );

  const handleOpenOrCreateWikiLink = useCallback(
    async (
      targetTitle: string,
      _heading?: string,
      opts?: { inSplit?: boolean }
    ) => {
      const existing = resolveNoteByTitle(targetTitle);
      if (existing) {
        openNoteTab(existing, opts);
        return existing;
      }
      return handleCreateNote({
        title: targetTitle.trim(),
        content: `# ${targetTitle.trim()}\n\n`,
        inSplit: opts?.inSplit,
      });
    },
    [resolveNoteByTitle, openNoteTab, handleCreateNote]
  );

  const handleNoteUpdated = useCallback(
    (updated: NoteItem, updatedLinkedNotes?: NoteItem[]) => {
      if (updated.id === pendingDeletedNoteIdRef.current) {
        return;
      }
      const filteredLinked = updatedLinkedNotes?.filter(
        (n) => n.id !== pendingDeletedNoteIdRef.current
      );
      const extraMap =
        filteredLinked && filteredLinked.length > 0
          ? new Map(filteredLinked.map((n) => [n.id, n]))
          : null;
      let graphStructureChanged = Boolean(extraMap);
      setNotes((prev) => {
        let foundPrimary = false;
        const next = prev.map((n) => {
          if (n.id === updated.id) {
            foundPrimary = true;
            if (
              !graphStructureChanged &&
              computeNoteGraphSignature(n) !== computeNoteGraphSignature(updated)
            ) {
              graphStructureChanged = true;
            }
            return updated;
          }
          if (extraMap && extraMap.has(n.id)) {
            return extraMap.get(n.id)!;
          }
          return n;
        });
        if (!foundPrimary) graphStructureChanged = true;
        return foundPrimary ? next : [updated, ...next];
      });
      setTabs((prev) =>
        prev.map((t) => {
          if (t.key === `note:${updated.id}`) {
            return { ...t, title: updated.title.trim() || "Untitled" };
          }
          if (extraMap && t.kind === "note" && t.entityId && extraMap.has(t.entityId)) {
            const linked = extraMap.get(t.entityId)!;
            return { ...t, title: linked.title.trim() || "Untitled" };
          }
          return t;
        })
      );
      if (graphStructureChanged) {
        setGraphVersion((v) => v + 1);
      }
      if (vaultAutoSyncOnSave) notifyVaultChange(true);
    },
    [vaultAutoSyncOnSave]
  );

  const handleDeleteNote = useCallback(
    (note: NoteItem) => {
      const tabKey = `note:${note.id}`;
      lastDeletedTabKeyRef.current = tabs.some((t) => t.key === tabKey)
        ? tabKey
        : null;
      pendingDeletedNoteIdRef.current = note.id;
      setNotes((prev) => prev.filter((n) => n.id !== note.id));
      closeTab(tabKey);
      scheduleDelete("note", note);
      // Do NOT bump graphVersion here — wait until handleDeleteCommitted removes it from SQLite
    },
    [closeTab, scheduleDelete, tabs]
  );

  const handleCreateFolder = useCallback(
    async (name: string, parentId: string | null = null) => {
      const { folder } = await createNoteFolderApi({ name, parentId });
      setFolders((prev) => [...prev, folder]);
      return folder;
    },
    []
  );

  const handleRenameFolder = useCallback(async (id: string, name: string) => {
    const { folder } = await updateNoteFolderApi(id, { name });
    setFolders((prev) => prev.map((f) => (f.id === id ? folder : f)));
  }, []);

  const handleMoveFolder = useCallback(
    async (id: string, parentId: string | null) => {
      const { folder } = await updateNoteFolderApi(id, { parentId });
      setFolders((prev) => prev.map((f) => (f.id === id ? folder : f)));
    },
    []
  );

  const handleDeleteFolder = useCallback(
    async (id: string) => {
      await deleteNoteFolderApi(id);
      // Silent refresh preserves FileTree expanded state and filters without unmounting
      await loadVault({ silent: true });
    },
    [loadVault]
  );

  const handleMoveNoteToFolder = useCallback(
    async (noteId: string, folderId: string | null) => {
      const { note } = await updateNoteApi(noteId, { folderId });
      handleNoteUpdated(note);
    },
    [handleNoteUpdated]
  );

  const handleOpenDailyNote = useCallback(async () => {
    const now = new Date();
    const localDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const res = await openDailyNoteApi({ date: localDate, locale });
    if (res.folder) {
      const folder = res.folder;
      setFolders((prev) =>
        prev.some((f) => f.id === folder.id) ? prev : [folder, ...prev]
      );
    }
    setNotes((prev) =>
      prev.some((n) => n.id === res.note.id) ? prev : [res.note, ...prev]
    );
    openNoteTab(res.note);
    if (res.created) setGraphVersion((v) => v + 1);
    return res.note;
  }, [locale, openNoteTab]);

  const handleCreateCanvas = useCallback(
    async (title?: string, folderId: string | null = null) => {
      const { canvas } = await createCanvasApi({
        title: title || (locale === "vi" ? "Bảng Canvas mới" : "New Canvas"),
        folderId,
      });
      setCanvases((prev) => [canvas, ...prev]);
      openCanvasTab(canvas);
      return canvas;
    },
    [locale, openCanvasTab]
  );

  const handleCanvasUpdated = useCallback((updated: NoteCanvasItem) => {
    setCanvases((prev) =>
      prev.map((c) => (c.id === updated.id ? updated : c))
    );
    setTabs((prev) =>
      prev.map((t) =>
        t.key === `canvas:${updated.id}` ? { ...t, title: updated.title } : t
      )
    );
  }, []);

  const registerAndOpenCanvas = useCallback(
    (created: NoteCanvasItem) => {
      setCanvases((prev) => [
        created,
        ...prev.filter((c) => c.id !== created.id),
      ]);
      openCanvasTab(created);
    },
    [openCanvasTab]
  );

  const handleMoveCanvasToFolder = useCallback(
    async (canvasId: string, folderId: string | null) => {
      const { canvas } = await updateCanvasApi(canvasId, { folderId });
      handleCanvasUpdated(canvas);
    },
    [handleCanvasUpdated]
  );

  const handleRenameCanvas = useCallback(
    async (canvasId: string, title: string) => {
      const { canvas } = await updateCanvasApi(canvasId, { title });
      handleCanvasUpdated(canvas);
    },
    [handleCanvasUpdated]
  );

  const handleDeleteCanvas = useCallback(
    async (canvasId: string) => {
      setDeletingCanvasIds((prev) => new Set(prev).add(canvasId));
      try {
        await deleteCanvasApi(canvasId);
        setCanvases((prev) => prev.filter((c) => c.id !== canvasId));
        closeTab(`canvas:${canvasId}`);
      } finally {
        setDeletingCanvasIds((prev) => {
          const next = new Set(prev);
          next.delete(canvasId);
          return next;
        });
      }
    },
    [closeTab]
  );

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of notes) {
      for (const tg of n.tags) {
        const clean = tg.trim();
        if (!clean) continue;
        counts.set(clean, (counts.get(clean) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => a.tag.localeCompare(b.tag));
  }, [notes]);

  return {
    notes,
    setNotes,
    folders,
    canvases,
    documents,
    highlights,
    loading,
    loadVault,
    tabs,
    activeTabKey,
    setActiveTabKey: selectTab,
    splitTabKey,
    setSplitTabKey,
    openNoteTab,
    openGraphTab,
    openSynthesisTab,
    openCanvasTab,
    closeTab,
    navigateBack,
    navigateForward,
    canGoBack: navHistory.index > 0,
    canGoForward:
      navHistory.index >= 0 && navHistory.index < navHistory.stack.length - 1,
    noteById,
    resolveNoteByTitle,
    allTags,
    graphVersion,
    bumpGraphVersion: () => setGraphVersion((v) => v + 1),
    handleCreateNote,
    handleOpenOrCreateWikiLink,
    handleNoteUpdated,
    handleDeleteNote,
    handleCreateFolder,
    handleRenameFolder,
    handleMoveFolder,
    handleDeleteFolder,
    handleMoveNoteToFolder,
    handleOpenDailyNote,
    handleCreateCanvas,
    registerAndOpenCanvas,
    handleCanvasUpdated,
    handleRenameCanvas,
    handleMoveCanvasToFolder,
    handleDeleteCanvas,
    deletingCanvasIds,
    pendingDelete,
    pendingDeletedNoteId,
    undoDelete,
  };
}
