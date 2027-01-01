import { useCallback, useRef } from "react";
import type { HighlightItem, NoteFolderItem, NoteItem } from "@/contracts";
import type { Locale } from "@/lib/i18n/translations";
import {
  createNoteApi,
  createNoteFolderApi,
  openDailyNoteApi,
  updateNoteApi,
  updateNoteFolderApi,
} from "../api";
import {
  deleteNoteFolderWithModeApi,
  deleteNotePermanentApi,
  uploadNoteAttachmentApi,
} from "../vault-extras-api";
import { extractWikiLinks, normalizeNoteKey } from "@/lib/notes/wikilink-parser";
import { notifyVaultChange } from "../vault-events";

interface VaultTabItem {
  key: string;
  kind: "note" | "graph" | "canvas" | "synthesis";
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

function mergeUpdatedNotes(
  prev: NoteItem[],
  updated: NoteItem,
  extraMap: Map<string, NoteItem> | null
): NoteItem[] {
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
}

function mergeUpdatedTabs(
  prev: VaultTabItem[],
  updated: NoteItem,
  extraMap: Map<string, NoteItem> | null
): VaultTabItem[] {
  return prev.map((t) => {
    if (t.key === `note:${updated.id}`) {
      return { ...t, title: updated.title.trim() || "Untitled" };
    }
    if (extraMap && t.kind === "note" && t.entityId && extraMap.has(t.entityId)) {
      const linked = extraMap.get(t.entityId)!;
      return { ...t, title: linked.title.trim() || "Untitled" };
    }
    return t;
  });
}

function formatLocalDate(now: Date): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function buildNoteTitleResolver(notes: NoteItem[]) {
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
}

export function computeVaultTags(notes: NoteItem[]) {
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
}

export function useVaultUndoCallbacks(args: {
  deletingNotes: React.RefObject<Map<string, NoteItem>>;
  lastDeletedTabKeyRef: React.RefObject<string | null>;
  trackChange: (id: string, note: NoteItem | null) => void;
  setNotes: React.Dispatch<React.SetStateAction<NoteItem[]>>;
  setHighlights: React.Dispatch<React.SetStateAction<HighlightItem[]>>;
  setTabs: React.Dispatch<React.SetStateAction<VaultTabItem[]>>;
  setActiveTabKeyState: React.Dispatch<React.SetStateAction<string | null>>;
  setGraphVersion: React.Dispatch<React.SetStateAction<number>>;
  vaultAutoSyncOnSave: boolean;
}) {
  const {
    deletingNotes, lastDeletedTabKeyRef, trackChange, setNotes, setHighlights,
    setTabs, setActiveTabKeyState, setGraphVersion, vaultAutoSyncOnSave,
  } = args;

  const restoreNote = useCallback(
    (restored: NoteItem) => {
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
    },
    [deletingNotes, lastDeletedTabKeyRef, setActiveTabKeyState, setGraphVersion, setNotes, setTabs, trackChange]
  );

  const restoreHighlight = useCallback(
    (restored: HighlightItem) =>
      setHighlights((prev) => [
        restored,
        ...prev.filter((h) => h.id !== restored.id),
      ]),
    [setHighlights]
  );

  const handleDeleteCommitted = useCallback(
    (_kind: string, id: string) => {
      deletingNotes.current.delete(id);
      trackChange(id, null);
      if (lastDeletedTabKeyRef.current === `note:${id}`) {
        lastDeletedTabKeyRef.current = null;
      }
      setGraphVersion((v) => v + 1);
      if (vaultAutoSyncOnSave) notifyVaultChange(true);
    },
    [deletingNotes, lastDeletedTabKeyRef, setGraphVersion, trackChange, vaultAutoSyncOnSave]
  );

  return { restoreNote, restoreHighlight, handleDeleteCommitted };
}

export function useVaultFolderActions(
  setFolders: React.Dispatch<React.SetStateAction<NoteFolderItem[]>>,
  loadVault: (opts?: { silent?: boolean }) => Promise<void>
) {
  const handleCreateFolder = useCallback(
    async (name: string, parentId: string | null = null) => {
      const { folder } = await createNoteFolderApi({ name, parentId });
      setFolders((prev) => [...prev, folder]);
      return folder;
    },
    [setFolders]
  );

  const handleRenameFolder = useCallback(
    async (id: string, name: string) => {
      const { folder } = await updateNoteFolderApi(id, { name });
      setFolders((prev) => prev.map((f) => (f.id === id ? folder : f)));
    },
    [setFolders]
  );

  const handleMoveFolder = useCallback(
    async (id: string, parentId: string | null) => {
      const { folder } = await updateNoteFolderApi(id, { parentId });
      setFolders((prev) => prev.map((f) => (f.id === id ? folder : f)));
    },
    [setFolders]
  );

  const handleDeleteFolder = useCallback(
    async (id: string, mode: "keep_children" | "cascade" = "keep_children") => {
      await deleteNoteFolderWithModeApi(id, { mode });
      // Silent refresh preserves FileTree expanded state and filters without unmounting
      await loadVault({ silent: true });
    },
    [loadVault]
  );

  return {
    handleCreateFolder,
    handleRenameFolder,
    handleMoveFolder,
    handleDeleteFolder,
  };
}

function useVaultNoteExtraActions(args: {
  locale: Locale;
  handleCreateNote: (opts?: {
    title?: string;
    content?: string;
    folderId?: string | null;
    documentId?: string | null;
    inSplit?: boolean;
  }) => Promise<NoteItem>;
  handleNoteUpdated: (updated: NoteItem) => void;
  setFolders: React.Dispatch<React.SetStateAction<NoteFolderItem[]>>;
  setNotes: React.Dispatch<React.SetStateAction<NoteItem[]>>;
  setGraphVersion: React.Dispatch<React.SetStateAction<number>>;
  trackChange: (id: string, note: NoteItem | null) => void;
  openNoteTab: (note: NoteItem, opts?: { inSplit?: boolean }) => void;
}) {
  const {
    locale, handleCreateNote, handleNoteUpdated, setFolders, setNotes,
    setGraphVersion, trackChange, openNoteTab,
  } = args;

  const handleDuplicateNote = useCallback(
    async (note: NoteItem) => {
      const suffix = locale === "vi" ? " (Bản sao)" : " (Copy)";
      return handleCreateNote({
        title: `${note.title.trim() || "Untitled"}${suffix}`,
        content: note.content,
        folderId: note.folderId,
        documentId: note.documentId,
      });
    },
    [handleCreateNote, locale]
  );

  const handleTogglePinNote = useCallback(
    async (note: NoteItem) => {
      const { note: saved } = await updateNoteApi(note.id, { isPinned: !note.isPinned });
      handleNoteUpdated(saved);
    },
    [handleNoteUpdated]
  );

  const handleUploadFilesToFolder = useCallback(
    async (files: File[], folderId: string | null = null) => {
      for (const file of files) {
        const att = await uploadNoteAttachmentApi(file, null);
        const cleanTitle = file.name.replace(/\.[^.]+$/, "").trim() || file.name;
        await handleCreateNote({
          title: cleanTitle,
          content: `# ${cleanTitle}\n\n${att.markdown}\n`,
          folderId,
        });
      }
    },
    [handleCreateNote]
  );

  const handleMoveNoteToFolder = useCallback(
    async (noteId: string, folderId: string | null) => {
      const { note } = await updateNoteApi(noteId, { folderId });
      handleNoteUpdated(note);
    },
    [handleNoteUpdated]
  );

  const handleOpenDailyNote = useCallback(async () => {
    const res = await openDailyNoteApi({ date: formatLocalDate(new Date()), locale });
    if (res.folder) {
      const folder = res.folder;
      setFolders((prev) => (prev.some((f) => f.id === folder.id) ? prev : [folder, ...prev]));
    }
    if (res.created) trackChange(res.note.id, res.note);
    setNotes((prev) => (prev.some((n) => n.id === res.note.id) ? prev : [res.note, ...prev]));
    openNoteTab(res.note);
    if (res.created) setGraphVersion((v) => v + 1);
    return res.note;
  }, [locale, openNoteTab, setFolders, setGraphVersion, setNotes, trackChange]);

  return {
    handleDuplicateNote,
    handleTogglePinNote,
    handleUploadFilesToFolder,
    handleMoveNoteToFolder,
    handleOpenDailyNote,
  };
}

export function useVaultNoteActions(args: {
  locale: Locale;
  noteById: Map<string, NoteItem>;
  tabs: VaultTabItem[];
  deletingNotes: React.RefObject<Map<string, NoteItem>>;
  lastDeletedTabKeyRef: React.RefObject<string | null>;
  vaultAutoSyncOnSave: boolean;
  trackChange: (id: string, note: NoteItem | null) => void;
  setNotes: React.Dispatch<React.SetStateAction<NoteItem[]>>;
  setFolders: React.Dispatch<React.SetStateAction<NoteFolderItem[]>>;
  setTabs: React.Dispatch<React.SetStateAction<VaultTabItem[]>>;
  setGraphVersion: React.Dispatch<React.SetStateAction<number>>;
  openNoteTab: (note: NoteItem, opts?: { inSplit?: boolean }) => void;
  closeTab: (key: string) => void;
  scheduleDelete: (kind: "note", item: NoteItem) => void;
  resolveNoteByTitle: (title: string) => NoteItem | null;
}) {
  const {
    locale, noteById, tabs, deletingNotes, lastDeletedTabKeyRef, vaultAutoSyncOnSave,
    trackChange, setNotes, setFolders, setTabs, setGraphVersion, openNoteTab, closeTab,
    scheduleDelete, resolveNoteByTitle,
  } = args;

  const currentNotes = useRef(noteById);
  currentNotes.current = noteById;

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
    [locale, openNoteTab, setGraphVersion, setNotes, trackChange, vaultAutoSyncOnSave]
  );

  const handleOpenOrCreateWikiLink = useCallback(
    async (targetTitle: string, _heading?: string, opts?: { inSplit?: boolean }) => {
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
    (updated: NoteItem, updatedLinkedNotes?: NoteItem[], optimistic = false) => {
      const deleting = deletingNotes.current.get(updated.id);
      if (deleting) {
        if (optimistic || updated.updatedAt >= deleting.updatedAt) {
          deletingNotes.current.set(updated.id, updated);
        }
        return;
      }
      const filteredLinked = updatedLinkedNotes?.filter((n) => !deletingNotes.current.has(n.id));
      const extraMap =
        filteredLinked && filteredLinked.length > 0
          ? new Map(filteredLinked.map((n) => [n.id, n]))
          : null;
      trackChange(updated.id, updated);
      for (const linked of filteredLinked ?? []) trackChange(linked.id, linked);
      const previous = currentNotes.current.get(updated.id);
      const graphStructureChanged =
        Boolean(extraMap) ||
        !previous ||
        computeNoteGraphSignature(previous) !== computeNoteGraphSignature(updated);
      setNotes((prev) => mergeUpdatedNotes(prev, updated, extraMap));
      setTabs((prev) => mergeUpdatedTabs(prev, updated, extraMap));
      if (graphStructureChanged) setGraphVersion((v) => v + 1);
      if (!optimistic && vaultAutoSyncOnSave) notifyVaultChange(true);
    },
    [deletingNotes, setGraphVersion, setNotes, setTabs, trackChange, vaultAutoSyncOnSave]
  );

  const handleDeleteNote = useCallback(
    (note: NoteItem) => {
      const tabKey = `note:${note.id}`;
      lastDeletedTabKeyRef.current = tabs.some((t) => t.key === tabKey) ? tabKey : null;
      deletingNotes.current.set(note.id, note);
      setNotes((prev) => prev.filter((n) => n.id !== note.id));
      closeTab(tabKey);
      scheduleDelete("note", note);
    },
    [closeTab, deletingNotes, lastDeletedTabKeyRef, scheduleDelete, setNotes, tabs]
  );

  const handleDeleteNotePermanent = useCallback(
    async (note: NoteItem) => {
      const tabKey = `note:${note.id}`;
      deletingNotes.current.set(note.id, note);
      setNotes((prev) => prev.filter((n) => n.id !== note.id));
      closeTab(tabKey);
      try {
        await deleteNotePermanentApi(note.id);
        trackChange(note.id, null);
        setGraphVersion((v) => v + 1);
      } finally {
        deletingNotes.current.delete(note.id);
      }
    },
    [closeTab, deletingNotes, setGraphVersion, setNotes, trackChange]
  );

  const extraActions = useVaultNoteExtraActions({
    locale, handleCreateNote, handleNoteUpdated, setFolders, setNotes,
    setGraphVersion, trackChange, openNoteTab,
  });

  return {
    handleCreateNote,
    handleOpenOrCreateWikiLink,
    handleNoteUpdated,
    handleDeleteNote,
    handleDeleteNotePermanent,
    ...extraActions,
  };
}
