"use client";

import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type { NoteCanvasItem, NoteFolderItem, NoteItem } from "@/contracts";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import { VaultFolders } from "./VaultFolders";
import { VaultCanvases } from "./VaultCanvases";
import { VaultNotes } from "./VaultNotes";
import { VaultTreeHeader } from "./VaultTreeHeader";
import {
  dispatchVaultTreeDrop,
  filterAndSortVaultNotes,
  formatTreeErrorMessage,
  VaultDeleteConfirmDialog,
  VaultRootFolderInput,
  VaultScopeFilterBar,
  VaultTreeErrorBanner,
  type PendingTreeDelete,
} from "./VaultFileTreeParts";

interface VaultFileTreeProps {
  folders: NoteFolderItem[];
  notes: NoteItem[];
  canvases: NoteCanvasItem[];
  documents: VaultDocSummary[];
  activeTabKey: string | null;
  initialScopeFilter?: string;
  onOpenNote: (note: NoteItem) => void;
  onOpenCanvas: (canvas: NoteCanvasItem) => void;
  onCreateNote: (folderId?: string | null, documentId?: string | null) => void;
  onCreateFolder: (name: string, parentId?: string | null) => Promise<void>;
  onRenameFolder: (id: string, name: string) => Promise<void>;
  onMoveFolder: (id: string, parentId: string | null) => Promise<void>;
  onDeleteFolder: (id: string) => Promise<void>;
  onMoveNoteToFolder: (noteId: string, folderId: string | null) => Promise<void>;
  onMoveCanvasToFolder: (canvasId: string, folderId: string | null) => Promise<void>;
  onRenameCanvas: (canvasId: string, title: string) => Promise<void>;
  onDeleteNote: (note: NoteItem) => void;
  onDeleteCanvas: (canvasId: string) => void;
  onCreateCanvas: (folderId?: string | null) => void;
}

export function VaultFileTree({
  folders,
  notes,
  canvases,
  documents,
  activeTabKey,
  initialScopeFilter,
  onOpenNote,
  onOpenCanvas,
  onCreateNote,
  onCreateFolder,
  onRenameFolder,
  onMoveFolder,
  onDeleteFolder,
  onMoveNoteToFolder,
  onMoveCanvasToFolder,
  onRenameCanvas,
  onDeleteNote,
  onDeleteCanvas,
  onCreateCanvas,
}: VaultFileTreeProps) {
  const { t, locale } = useApp();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [scopeFilter, setScopeFilter] = useState<string>(
    initialScopeFilter || "all"
  ); // all | standalone | pinned | <docId>

  useEffect(() => {
    if (initialScopeFilter) {
      setScopeFilter(initialScopeFilter);
    }
  }, [initialScopeFilter]);

  const [creatingFolderParent, setCreatingFolderParent] = useState<
    string | null | undefined
  >(undefined);
  const [newFolderName, setNewFolderName] = useState("");
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");
  const [renamingCanvasId, setRenamingCanvasId] = useState<string | null>(null);
  const [renameCanvasText, setRenameCanvasText] = useState("");
  const [dragOverFolder, setDragOverFolder] = useState<string | null>(null);
  const [treeError, setTreeError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingTreeDelete>(null);
  const [deletingTarget, setDeletingTarget] = useState(false);

  const activeScopeDocId =
    scopeFilter !== "all" &&
    scopeFilter !== "standalone" &&
    scopeFilter !== "pinned"
      ? scopeFilter
      : null;

  const filteredNotes = useMemo(
    () => filterAndSortVaultNotes(notes, scopeFilter),
    [notes, scopeFilter]
  );

  const toggleExpand = (id: string) =>
    setExpanded((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));

  const showTreeError = (err: unknown, fallbackVi: string, fallbackEn: string) => {
    setTreeError(formatTreeErrorMessage(err, locale, fallbackVi, fallbackEn));
  };

  const submitNewFolder = async () => {
    const trimmed = newFolderName.trim();
    if (!trimmed) {
      setCreatingFolderParent(undefined);
      return;
    }
    setTreeError(null);
    try {
      await onCreateFolder(trimmed, creatingFolderParent ?? null);
    } catch (err) {
      showTreeError(err, "Không thể tạo thư mục", "Failed to create folder");
    }
    setNewFolderName("");
    setCreatingFolderParent(undefined);
  };

  const submitRename = async () => {
    if (renamingFolderId && renameText.trim()) {
      setTreeError(null);
      try {
        await onRenameFolder(renamingFolderId, renameText.trim());
      } catch (err) {
        showTreeError(err, "Không thể đổi tên thư mục", "Failed to rename folder");
      }
    }
    setRenamingFolderId(null);
    setRenameText("");
  };

  const submitRenameCanvas = async () => {
    if (renamingCanvasId && renameCanvasText.trim()) {
      setTreeError(null);
      try {
        await onRenameCanvas(renamingCanvasId, renameCanvasText.trim());
      } catch (err) {
        showTreeError(err, "Không thể đổi tên Canvas", "Failed to rename canvas");
      }
    }
    setRenamingCanvasId(null);
    setRenameCanvasText("");
  };

  const handleDropOnFolder = (
    e: React.DragEvent,
    targetFolderId: string | null
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverFolder(null);
    setTreeError(null);
    dispatchVaultTreeDrop(e.dataTransfer, targetFolderId, {
      onMoveFolder,
      onMoveNoteToFolder,
      onMoveCanvasToFolder,
      onError: showTreeError,
    });
  };

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;
    if (pendingDelete.kind === "folder") {
      const targetId = pendingDelete.id;
      setDeletingTarget(true);
      void onDeleteFolder(targetId)
        .catch((err) =>
          showTreeError(err, "Không thể xóa thư mục", "Failed to delete folder")
        )
        .finally(() => {
          setDeletingTarget(false);
          setPendingDelete(null);
        });
    } else {
      onDeleteCanvas(pendingDelete.id);
      setPendingDelete(null);
    }
  };

  const renderFolderBranch = (parentId: string | null, depth: number) => {
    const childFolders = folders.filter((f) => (f.parentId ?? null) === parentId);
    const childNotes = filteredNotes.filter(
      (n) => (n.folderId ?? null) === parentId
    );
    const childCanvases =
      scopeFilter === "all" || scopeFilter === "standalone"
        ? canvases.filter((c) => (c.folderId ?? null) === parentId)
        : [];

    return (
      <div className="space-y-0.5">
        <VaultFolders {...{
          childFolders, expanded, renamingFolderId, dragOverFolder, setDragOverFolder,
          handleDropOnFolder, depth, toggleExpand, renameText, setRenameText, submitRename,
          setRenamingFolderId, onCreateNote, activeScopeDocId, t, setCreatingFolderParent,
          setNewFolderName, setExpanded, setPendingDelete, creatingFolderParent,
          newFolderName, submitNewFolder, renderFolderBranch,
        }} />

        <VaultCanvases {...{
          childCanvases, activeTabKey, renamingCanvasId, setDragOverFolder, parentId,
          handleDropOnFolder, onOpenCanvas, depth, renameCanvasText, setRenameCanvasText,
          submitRenameCanvas, setRenamingCanvasId, t, setPendingDelete,
        }} />

        <VaultNotes {...{
          childNotes, activeTabKey, setDragOverFolder, parentId, handleDropOnFolder,
          onOpenNote, depth, onDeleteNote, t,
        }} />
      </div>
    );
  };

  return (
    <div className="flex h-full flex-col">
      <VaultTreeHeader {...{
        t, onCreateNote, scopeFilter, setCreatingFolderParent, setNewFolderName,
        onCreateCanvas,
      }} />

      <VaultScopeFilterBar
        scopeFilter={scopeFilter}
        onChangeScope={setScopeFilter}
        notes={notes}
        documents={documents}
        locale={locale}
        t={t}
      />

      {treeError && (
        <VaultTreeErrorBanner
          treeError={treeError}
          onDismiss={() => setTreeError(null)}
        />
      )}

      {creatingFolderParent === null && (
        <VaultRootFolderInput
          value={newFolderName}
          placeholder={t("vaultNewFolder")}
          onChange={setNewFolderName}
          onSubmit={() => void submitNewFolder()}
          onCancel={() => setCreatingFolderParent(undefined)}
        />
      )}

      {/* Drop target for moving back to Vault Root */}
      <div
        className="flex-1 overflow-y-auto px-1.5 py-2"
        onDragOver={(e) => {
          e.preventDefault();
          setDragOverFolder("__root__");
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setDragOverFolder(null);
          }
        }}
        onDrop={(e) => handleDropOnFolder(e, null)}
        style={{
          backgroundColor:
            dragOverFolder === "__root__"
              ? "color-mix(in srgb, var(--accent-soft) 45%, transparent)"
              : undefined,
        }}
      >
        {renderFolderBranch(null, 0)}

        {filteredNotes.length === 0 &&
          (scopeFilter !== "all" ||
            (folders.length === 0 && canvases.length === 0)) && (
            <div
              className="px-3 py-8 text-center text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              {t("notesEmpty")}
            </div>
          )}
      </div>

      <VaultDeleteConfirmDialog
        pendingDelete={pendingDelete}
        deletingTarget={deletingTarget}
        locale={locale}
        t={t}
        onCancel={() => {
          if (!deletingTarget) setPendingDelete(null);
        }}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
