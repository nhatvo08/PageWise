import { useState, useCallback, useMemo, useRef } from "react";
import type { HighlightItem, NoteCanvasItem, NoteFolderItem, NoteItem } from "@/contracts";
import type { Locale } from "@/lib/i18n/translations";
import {
  createNoteApi, createNoteFolderApi, deleteNoteFolderApi, openDailyNoteApi, updateNoteApi,
  updateNoteFolderApi,
} from "../api";
import { extractWikiLinks, normalizeNoteKey } from "../wikilink-parser";
import { usePreferences } from "@/features/settings";
import { notifyVaultChange } from "../vault-events";
import { useUndoDelete } from "./useUndoDelete";
import { useVaultLoader } from "./useVaultLoader";
import { useVaultTabs } from "./useVaultTabs";
import { useVaultCanvas } from "./useVaultCanvas";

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

export interface NavHistoryState {
  stack: string[];
  index: number;
}

export function useVaultState(locale: Locale, onDeleteFailed?: () => void) {
  const { vaultAutoSyncOnSave } = usePreferences().knowledgeWorkspaceSettings;
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [folders, setFolders] = useState<NoteFolderItem[]>([]);
  const [canvases, setCanvases] = useState<NoteCanvasItem[]>([]);
  const [documents, setDocuments] = useState<VaultDocSummary[]>([]);
  const [highlights, setHighlights] = useState<HighlightItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const loadRequest = useRef<AbortController | null>(null);
  const changedDuringLoad = useRef(new Map<string, NoteItem | null>());
  const trackChange = useCallback((id: string, note: NoteItem | null) => {
    if (loadRequest.current) changedDuringLoad.current.set(id, note);
  }, []);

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
  // A previous DELETE may still be in flight while the next note is undoable.
  const deletingNotes = useRef(new Map<string, NoteItem>());
  const lastDeletedTabKeyRef = useRef<string | null>(null);

  const restoreNote = useCallback((restored: NoteItem) => {
    const latest = deletingNotes.current.get(restored.id) ?? restored;
    deletingNotes.current.delete(restored.id);
    trackChange(latest.id, latest);
    setNotes((prev) => [latest, ...prev.filter((n) => n.id !== latest.id)]);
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
                title: latest.title.trim() || "Untitled",
              },
            ]
      );
      setActiveTabKeyState(tabKey);
    }
    setGraphVersion((v) => v + 1);
  }, [trackChange]);

  const restoreHighlight = useCallback(
    (restored: HighlightItem) =>
      setHighlights((prev) => [
        restored,
        ...prev.filter((h) => h.id !== restored.id),
      ]),
    []
  );

  const handleDeleteCommitted = useCallback((_kind: string, id: string) => {
    deletingNotes.current.delete(id);
    trackChange(id, null);
    if (lastDeletedTabKeyRef.current === `note:${id}`) lastDeletedTabKeyRef.current = null;
    setGraphVersion((v) => v + 1);
    if (vaultAutoSyncOnSave) notifyVaultChange(true);
  }, [vaultAutoSyncOnSave, trackChange]);

  const { pendingDelete, scheduleDelete, undoDelete } = useUndoDelete({
    onRestoreNote: restoreNote,
    onRestoreHighlight: restoreHighlight,
    onDeleteCommitted: handleDeleteCommitted,
    onDeleteFailed,
  });

  const pendingDeletedNoteId =
    pendingDelete?.kind === "note" ? pendingDelete.item.id : null;

  const { loadVault } = useVaultLoader({
    loadRequest, changedDuringLoad, setLoading, setLoadFailed, deletingNotes, setNotes,
    setHighlights, setDocuments, setFolders, setCanvases, setTabs, setGraphVersion,
  });
  // Keep Graph & Synthesis tab titles reactive when locale switches
  const {
    openNoteTab, closeTab, openCanvasTab, selectTab, openGraphTab, openSynthesisTab,
    navigateBack, navigateForward,
  } = useVaultTabs({
    locale, setTabs, setNavHistory, setActiveTabKeyState, setSplitTabKey, tabs, activeTabKey,
    splitTabKey, navHistory,
  });
  const noteById = useMemo(
    () => new Map(notes.map((n) => [n.id, n])),
    [notes]
  );

  const resolveNoteByTitle = useMemo(() => {
    // Keep the first match in vault order. Exact titles take priority over aliases.
    const lookup = new Map<string, NoteItem>();
    const register = (name: string, note: NoteItem) => {
      const key = normalizeNoteKey(name);
      if (key && !lookup.has(key)) lookup.set(key, note);
    };
    for (const note of notes) register(note.title, note);
    for (const note of notes) {
      for (const alias of note.aliases) register(alias, note);
    }
    return (title: string) => lookup.get(normalizeNoteKey(title)) ?? null;
  }, [notes]);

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
      trackChange(note.id, note);
      setNotes((prev) => [note, ...prev.filter((n) => n.id !== note.id)]);
      if (vaultAutoSyncOnSave) notifyVaultChange(true);
      setGraphVersion((v) => v + 1);
      openNoteTab(note, { inSplit: opts?.inSplit });
      return note;
    },
    [locale, openNoteTab, trackChange, vaultAutoSyncOnSave]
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

  const currentNotes = useRef(noteById);
  currentNotes.current = noteById;
  const handleNoteUpdated = useCallback(
    (updated: NoteItem, updatedLinkedNotes?: NoteItem[], optimistic = false) => {
      const deleting = deletingNotes.current.get(updated.id);
      if (deleting) {
        if (optimistic || updated.updatedAt >= deleting.updatedAt) {
          deletingNotes.current.set(updated.id, updated);
        }
        return;
      }
      const filteredLinked = updatedLinkedNotes?.filter(
        (n) => !deletingNotes.current.has(n.id)
      );
      const extraMap =
        filteredLinked && filteredLinked.length > 0
          ? new Map(filteredLinked.map((n) => [n.id, n]))
          : null;
      trackChange(updated.id, updated);
      for (const linked of filteredLinked ?? []) trackChange(linked.id, linked);
      const previous = currentNotes.current.get(updated.id);
      const graphStructureChanged = Boolean(extraMap) || !previous ||
        computeNoteGraphSignature(previous) !== computeNoteGraphSignature(updated);
      setNotes((prev) => {
        let foundPrimary = false;
        const next = prev.map((n) => {
          if (n.id === updated.id) {
            foundPrimary = true;
            return updated;
          }
          if (extraMap && extraMap.has(n.id)) {
            return extraMap.get(n.id)!;
          }
          return n;
        });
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
      if (!optimistic && vaultAutoSyncOnSave) notifyVaultChange(true);
    },
    [trackChange, vaultAutoSyncOnSave]
  );

  const handleDeleteNote = useCallback(
    (note: NoteItem) => {
      const tabKey = `note:${note.id}`;
      lastDeletedTabKeyRef.current = tabs.some((t) => t.key === tabKey)
        ? tabKey
        : null;
      deletingNotes.current.set(note.id, note);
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
    if (res.created) trackChange(res.note.id, res.note);
    setNotes((prev) =>
      prev.some((n) => n.id === res.note.id) ? prev : [res.note, ...prev]
    );
    openNoteTab(res.note);
    if (res.created) setGraphVersion((v) => v + 1);
    return res.note;
  }, [locale, openNoteTab, trackChange]);

  const {
    handleCreateCanvas, registerAndOpenCanvas, handleCanvasUpdated, handleRenameCanvas,
    handleMoveCanvasToFolder, handleDeleteCanvas,
  } = useVaultCanvas({
    locale, setCanvases, openCanvasTab, setTabs, setDeletingCanvasIds, closeTab,
  });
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
    loadFailed,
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
