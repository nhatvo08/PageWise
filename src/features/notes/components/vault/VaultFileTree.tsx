"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import type { NoteCanvasItem, NoteFolderItem, NoteItem } from "@/contracts";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import { VaultFolders } from "./VaultFolders";
import { VaultCanvases } from "./VaultCanvases";
import { VaultNotes } from "./VaultNotes";
import { VaultTreeHeader } from "./VaultTreeHeader";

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
  const [pendingDelete, setPendingDelete] = useState<
    | { kind: "folder"; id: string; name: string }
    | { kind: "canvas"; id: string; title: string }
    | null
  >(null);
  const [deletingTarget, setDeletingTarget] = useState(false);

  const activeScopeDocId =
    scopeFilter !== "all" &&
    scopeFilter !== "standalone" &&
    scopeFilter !== "pinned"
      ? scopeFilter
      : null;

  const filteredNotes = useMemo(() => {
    return notes
      .filter((n) => {
        if (scopeFilter === "standalone") return n.documentId === null;
        if (scopeFilter === "pinned") return n.isPinned;
        if (scopeFilter !== "all") return n.documentId === scopeFilter;
        return true;
      })
      .sort(
        (a, b) =>
          Number(b.isPinned) - Number(a.isPinned) || b.updatedAt - a.updatedAt
      );
  }, [notes, scopeFilter]);

  const toggleExpand = (id: string) =>
    setExpanded((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));

  const showTreeError = (err: unknown, fallbackVi: string, fallbackEn: string) => {
    const msg =
      err instanceof Error && err.message
        ? err.message
        : locale === "vi"
          ? fallbackVi
          : fallbackEn;
    setTreeError(msg);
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
    const draggedFolderId = e.dataTransfer.getData("application/x-pw-folder");
    if (draggedFolderId) {
      if (draggedFolderId !== targetFolderId) {
        void onMoveFolder(draggedFolderId, targetFolderId).catch((err) =>
          showTreeError(err, "Không thể di chuyển thư mục", "Failed to move folder")
        );
      }
      return;
    }
    const noteId = e.dataTransfer.getData("application/x-pw-note");
    if (noteId) {
      void onMoveNoteToFolder(noteId, targetFolderId).catch((err) =>
        showTreeError(err, "Không thể di chuyển ghi chú", "Failed to move note")
      );
      return;
    }
    const canvasId = e.dataTransfer.getData("application/x-pw-canvas");
    if (canvasId) {
      void onMoveCanvasToFolder(canvasId, targetFolderId).catch((err) =>
        showTreeError(err, "Không thể di chuyển Canvas", "Failed to move canvas")
      );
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
      {/* Header Toolbar */}
      <VaultTreeHeader {...{
        t, onCreateNote, scopeFilter, setCreatingFolderParent, setNewFolderName,
        onCreateCanvas,
      }} />

      {/* Scope Filter */}
      <div
        className="border-b px-2 py-1.5 shrink-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <select
          aria-label={locale === "vi" ? "Lọc phạm vi ghi chú" : "Filter notes scope"}
          value={scopeFilter}
          onChange={(e) => setScopeFilter(e.target.value)}
          className="w-full min-w-0 truncate rounded-lg border px-2 py-1 text-[11px] outline-none cursor-pointer"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        >
          <option value="all">
            {t("filterAll")} ({notes.length})
          </option>
          <option value="standalone">
            {t("vaultStandaloneLabel")} (
            {notes.filter((n) => n.documentId === null).length})
          </option>
          <option value="pinned">
            {t("filterPinnedOnly")} ({notes.filter((n) => n.isPinned).length})
          </option>
          {documents.length > 0 && (
            <optgroup label={locale === "vi" ? "Theo tài liệu" : "By document"}>
              {documents.map((d) => (
                <option key={d.id} value={d.id}>
                  📖 {d.title}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </div>

      {treeError && (
        <div
          className="flex items-center justify-between gap-1.5 border-b px-2.5 py-1.5 text-[11px] shrink-0"
          style={{
            backgroundColor: "var(--danger-soft)",
            borderColor: "var(--danger)",
            color: "var(--danger)",
          }}
        >
          <span className="truncate">{treeError}</span>
          <button
            type="button"
            onClick={() => setTreeError(null)}
            className="shrink-0 cursor-pointer hover:opacity-75"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Root Folder Creation Input */}
      {creatingFolderParent === null && (
        <div className="flex items-center gap-1 border-b px-2.5 py-1.5">
          <input
            autoFocus
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void submitNewFolder();
              if (e.key === "Escape") setCreatingFolderParent(undefined);
            }}
            placeholder={t("vaultNewFolder")}
            className="flex-1 rounded border px-1.5 py-0.5 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--accent)",
            }}
          />
          <button
            type="button"
            onClick={() => void submitNewFolder()}
            className="cursor-pointer"
            style={{ color: "var(--accent)" }}
          >
            <Check className="h-3.5 w-3.5" />
          </button>
        </div>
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

      <ConfirmDialog
        open={pendingDelete !== null}
        title={
          pendingDelete?.kind === "folder"
            ? locale === "vi"
              ? `Xóa thư mục "${pendingDelete.name}"?`
              : `Delete folder "${pendingDelete.name}"?`
            : pendingDelete?.kind === "canvas"
              ? locale === "vi"
                ? `Xóa bảng Canvas "${pendingDelete.title}"?`
                : `Delete canvas "${pendingDelete.title}"?`
              : ""
        }
        description={
          pendingDelete?.kind === "folder"
            ? locale === "vi"
              ? "Các ghi chú bên trong sẽ được giữ lại ở thư mục cha."
              : "Notes inside will be preserved in the parent folder."
            : undefined
        }
        confirmLabel={t("delete")}
        cancelLabel={t("cancel")}
        danger
        loading={deletingTarget}
        onCancel={() => {
          if (!deletingTarget) setPendingDelete(null);
        }}
        onConfirm={() => {
          if (!pendingDelete) return;
          if (pendingDelete.kind === "folder") {
            const targetId = pendingDelete.id;
            setDeletingTarget(true);
            void onDeleteFolder(targetId)
              .catch((err) =>
                showTreeError(
                  err,
                  "Không thể xóa thư mục",
                  "Failed to delete folder"
                )
              )
              .finally(() => {
                setDeletingTarget(false);
                setPendingDelete(null);
              });
          } else {
            onDeleteCanvas(pendingDelete.id);
            setPendingDelete(null);
          }
        }}
      />
    </div>
  );
}
