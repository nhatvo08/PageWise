"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type { NoteCanvasItem, NoteFolderItem, NoteItem } from "@/contracts";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import {
  deleteCanvasPermanentApi,
  fetchFolderDeleteImpactApi,
  runVaultBulkActionApi,
} from "../../vault-extras-api";
import { VaultFolders } from "./VaultFolders";
import { VaultCanvases } from "./VaultCanvases";
import { VaultNotes } from "./VaultNotes";
import { VaultTreeHeader } from "./VaultTreeHeader";
import {
  SmartDeleteDialog,
  type SmartDeleteTarget,
} from "./SmartDeleteDialog";
import {
  VaultTreeContextMenu,
  type VaultContextMenuState,
} from "./VaultTreeContextMenu";
import {
  dispatchVaultTreeDrop,
  filterAndSortVaultNotes,
  formatTreeErrorMessage,
  VaultBulkSelectBar,
  VaultRootFolderInput,
  VaultScopeFilterBar,
  VaultTreeErrorBanner,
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
  onDeleteFolder: (id: string, mode?: "keep_children" | "cascade") => Promise<void>;
  onMoveNoteToFolder: (noteId: string, folderId: string | null) => Promise<void>;
  onMoveCanvasToFolder: (canvasId: string, folderId: string | null) => Promise<void>;
  onRenameCanvas: (canvasId: string, title: string) => Promise<void>;
  onDeleteNote: (note: NoteItem) => void;
  onDeleteNotePermanent?: (note: NoteItem) => Promise<void>;
  onDuplicateNote?: (note: NoteItem) => Promise<void>;
  onTogglePinNote?: (note: NoteItem) => Promise<void>;
  onUploadFilesToFolder?: (files: File[], folderId: string | null) => Promise<void>;
  onDeleteCanvas: (canvasId: string) => void;
  onCreateCanvas: (folderId?: string | null) => void;
  onReloadVault?: () => Promise<void>;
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
  onDeleteNotePermanent,
  onDuplicateNote,
  onTogglePinNote,
  onUploadFilesToFolder,
  onDeleteCanvas,
  onCreateCanvas,
  onReloadVault,
}: VaultFileTreeProps) {
  const { t, locale } = useApp();
  const isVi = locale === "vi";
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [scopeFilter, setScopeFilter] = useState<string>(
    initialScopeFilter || "all"
  );

  useEffect(() => {
    if (initialScopeFilter) setScopeFilter(initialScopeFilter);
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
  const [smartDeleteTarget, setSmartDeleteTarget] =
    useState<SmartDeleteTarget>(null);
  const [deletingTarget, setDeletingTarget] = useState(false);
  const [contextMenu, setContextMenu] = useState<VaultContextMenuState>(null);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());
  const [uploadTargetFolder, setUploadTargetFolder] = useState<string | null>(null);
  const fileUploadRef = useRef<HTMLInputElement | null>(null);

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

  const toggleSelect = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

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

    // Support dropping OS files directly onto the File Tree or any Folder
    const osFiles = Array.from(e.dataTransfer.files || []);
    if (osFiles.length > 0 && onUploadFilesToFolder) {
      void onUploadFilesToFolder(osFiles, targetFolderId).catch((err) =>
        showTreeError(err, "Không thể tải tệp lên ghi chú", "Failed to upload file")
      );
      return;
    }

    dispatchVaultTreeDrop(e.dataTransfer, targetFolderId, {
      onMoveFolder,
      onMoveNoteToFolder,
      onMoveCanvasToFolder,
      onError: showTreeError,
    });
  };

  const handleSmartDeleteNote = (note: NoteItem, shiftKey = false) => {
    if (shiftKey) {
      setSmartDeleteTarget({ kind: "permanent_note", note });
      return;
    }
    if (note.isPinned || (note.backlinkCount || 0) > 0) {
      setSmartDeleteTarget({ kind: "note_warn", note, permanent: false });
      return;
    }
    onDeleteNote(note);
  };

  const handleSmartDeleteFolder = (folder: NoteFolderItem) => {
    setTreeError(null);
    void fetchFolderDeleteImpactApi(folder.id)
      .then(({ impact }) => {
        if (impact.totalItems === 0) {
          // Empty folder: move straight to Trash without nagging dialog
          return onDeleteFolder(folder.id, "keep_children");
        }
        setSmartDeleteTarget({ kind: "folder", impact });
      })
      .catch((err) =>
        showTreeError(err, "Không thể kiểm tra thư mục", "Failed to inspect folder")
      );
  };

  const handleSmartDeleteCanvas = (canvas: NoteCanvasItem, shiftKey = false) => {
    if (shiftKey) {
      setSmartDeleteTarget({ kind: "permanent_canvas", id: canvas.id, title: canvas.title });
      return;
    }
    onDeleteCanvas(canvas.id);
  };

  const handleBulkTrashSelected = async () => {
    const noteIds: string[] = [];
    const folderIds: string[] = [];
    const canvasIds: string[] = [];
    for (const k of selectedKeys) {
      if (k.startsWith("note:")) noteIds.push(k.slice(5));
      else if (k.startsWith("folder:")) folderIds.push(k.slice(7));
      else if (k.startsWith("canvas:")) canvasIds.push(k.slice(7));
    }
    if (noteIds.length + folderIds.length + canvasIds.length === 0) return;
    setTreeError(null);
    try {
      await runVaultBulkActionApi({
        action: "delete",
        noteIds,
        folderIds,
        canvasIds,
      });
      setSelectedKeys(new Set());
      await onReloadVault?.();
    } catch (err) {
      showTreeError(err, "Không thể xóa hàng loạt", "Bulk delete failed");
    }
  };

  const triggerDocUpload = (folderId: string | null) => {
    setUploadTargetFolder(folderId);
    requestAnimationFrame(() => fileUploadRef.current?.click());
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
          setNewFolderName, setExpanded, setPendingDelete: handleSmartDeleteFolder,
          onContextMenuFolder: (e, folder) =>
            setContextMenu({ x: e.clientX, y: e.clientY, kind: "folder", folder }),
          selectedKeys, onToggleSelect: toggleSelect,
          creatingFolderParent, newFolderName, submitNewFolder, renderFolderBranch,
        }} />

        <VaultCanvases {...{
          childCanvases, activeTabKey, renamingCanvasId, setDragOverFolder, parentId,
          handleDropOnFolder, onOpenCanvas, depth, renameCanvasText, setRenameCanvasText,
          submitRenameCanvas, setRenamingCanvasId, t,
          onRequestDeleteCanvas: handleSmartDeleteCanvas,
          onContextMenuCanvas: (e, canvas) =>
            setContextMenu({ x: e.clientX, y: e.clientY, kind: "canvas", canvas }),
          selectedKeys, onToggleSelect: toggleSelect,
        }} />

        <VaultNotes {...{
          childNotes, activeTabKey, selectedKeys, setDragOverFolder, parentId,
          handleDropOnFolder, onOpenNote, onToggleSelect: toggleSelect,
          onContextMenuNote: (e, note) =>
            setContextMenu({ x: e.clientX, y: e.clientY, kind: "note", note }),
          depth, onDeleteNote: handleSmartDeleteNote, t,
        }} />
      </div>
    );
  };

  return (
    <div className="flex h-full flex-col">
      <input
        ref={fileUploadRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length > 0 && onUploadFilesToFolder) {
            void onUploadFilesToFolder(files, uploadTargetFolder).catch((err) =>
              showTreeError(err, "Không thể tải tài liệu", "Failed to upload document")
            );
          }
          e.target.value = "";
        }}
      />

      <VaultTreeHeader {...{
        t, locale, onCreateNote, scopeFilter, setCreatingFolderParent, setNewFolderName,
        onCreateCanvas,
        onUploadDocRoot: onUploadFilesToFolder ? () => triggerDocUpload(null) : undefined,
      }} />

      <VaultScopeFilterBar
        scopeFilter={scopeFilter}
        onChangeScope={setScopeFilter}
        notes={notes}
        documents={documents}
        locale={locale}
        t={t}
      />

      <VaultBulkSelectBar
        count={selectedKeys.size}
        isVi={isVi}
        onTrash={() => void handleBulkTrashSelected()}
        onClear={() => setSelectedKeys(new Set())}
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

      <VaultTreeContextMenu
        menu={contextMenu}
        locale={locale}
        onClose={() => setContextMenu(null)}
        onDuplicateNote={(n) => void onDuplicateNote?.(n)}
        onTogglePinNote={(n) => void onTogglePinNote?.(n)}
        onDeleteNote={(n, permanent) => handleSmartDeleteNote(n, Boolean(permanent))}
        onCreateNoteInFolder={(fid) => onCreateNote(fid, activeScopeDocId)}
        onCreateSubfolder={(pid) => {
          setCreatingFolderParent(pid);
          setNewFolderName("");
          setExpanded((prev) => ({ ...prev, [pid]: true }));
        }}
        onUploadDocToFolder={(fid) => triggerDocUpload(fid)}
        onRenameFolder={(f) => {
          setRenamingFolderId(f.id);
          setRenameText(f.name);
        }}
        onDeleteFolder={handleSmartDeleteFolder}
        onRenameCanvas={(c) => {
          setRenamingCanvasId(c.id);
          setRenameCanvasText(c.title);
        }}
        onDeleteCanvas={(c, permanent) => handleSmartDeleteCanvas(c, Boolean(permanent))}
      />

      <SmartDeleteDialog
        target={smartDeleteTarget}
        locale={locale}
        loading={deletingTarget}
        onCancel={() => {
          if (!deletingTarget) setSmartDeleteTarget(null);
        }}
        onConfirmFolder={(folderId, mode) => {
          setDeletingTarget(true);
          void onDeleteFolder(folderId, mode)
            .catch((err) =>
              showTreeError(err, "Không thể xóa thư mục", "Failed to delete folder")
            )
            .finally(() => {
              setDeletingTarget(false);
              setSmartDeleteTarget(null);
            });
        }}
        onConfirmNote={(note, permanent) => {
          if (permanent && onDeleteNotePermanent) {
            setDeletingTarget(true);
            void onDeleteNotePermanent(note)
              .catch((err) =>
                showTreeError(err, "Không thể xóa vĩnh viễn", "Permanent delete failed")
              )
              .finally(() => {
                setDeletingTarget(false);
                setSmartDeleteTarget(null);
              });
          } else {
            onDeleteNote(note);
            setSmartDeleteTarget(null);
          }
        }}
        onConfirmCanvasPermanent={(canvasId) => {
          setDeletingTarget(true);
          void deleteCanvasPermanentApi(canvasId)
            .then(() => onReloadVault?.())
            .catch((err) =>
              showTreeError(err, "Không thể xóa Canvas", "Permanent delete failed")
            )
            .finally(() => {
              setDeletingTarget(false);
              setSmartDeleteTarget(null);
            });
        }}
      />
    </div>
  );
}
