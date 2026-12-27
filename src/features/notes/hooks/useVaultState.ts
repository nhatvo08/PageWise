import { useState, useCallback, useMemo, useRef } from "react";
import type { HighlightItem, NoteCanvasItem, NoteFolderItem, NoteItem } from "@/contracts";
import type { Locale } from "@/lib/i18n/translations";
import { usePreferences } from "@/features/settings";
import { useUndoDelete } from "./useUndoDelete";
import { useVaultLoader } from "./useVaultLoader";
import { useVaultTabs } from "./useVaultTabs";
import { useVaultCanvas } from "./useVaultCanvas";
import {
  buildNoteTitleResolver,
  computeVaultTags,
  useVaultFolderActions,
  useVaultNoteActions,
  useVaultUndoCallbacks,
} from "./useVaultStateHelpers";

export type VaultTabKind = "note" | "graph" | "canvas" | "synthesis";

export interface VaultTab {
  key: string; // note:<id> | graph:global | canvas:<id> | synthesis:crossdoc
  kind: VaultTabKind;
  entityId?: string;
  title: string;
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

  const { restoreNote, restoreHighlight, handleDeleteCommitted } =
    useVaultUndoCallbacks({
      deletingNotes,
      lastDeletedTabKeyRef,
      trackChange,
      setNotes,
      setHighlights,
      setTabs,
      setActiveTabKeyState,
      setGraphVersion,
      vaultAutoSyncOnSave,
    });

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

  const noteById = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes]);
  const resolveNoteByTitle = useMemo(() => buildNoteTitleResolver(notes), [notes]);
  const allTags = useMemo(() => computeVaultTags(notes), [notes]);

  const noteActions = useVaultNoteActions({
    locale, noteById, tabs, deletingNotes, lastDeletedTabKeyRef, vaultAutoSyncOnSave,
    trackChange, setNotes, setFolders, setTabs, setGraphVersion, openNoteTab, closeTab,
    scheduleDelete, resolveNoteByTitle,
  });

  const folderActions = useVaultFolderActions(setFolders, loadVault);

  const canvasActions = useVaultCanvas({
    locale, setCanvases, openCanvasTab, setTabs, setDeletingCanvasIds, closeTab,
  });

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
    ...noteActions,
    ...folderActions,
    ...canvasActions,
    deletingCanvasIds,
    pendingDelete,
    pendingDeletedNoteId,
    undoDelete,
  };
}
