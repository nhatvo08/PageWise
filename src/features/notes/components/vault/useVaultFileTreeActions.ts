"use client";

import { useState } from "react";
import type { NoteCanvasItem, NoteFolderItem, NoteItem } from "@/contracts";
import {
  deleteCanvasPermanentApi,
  fetchFolderDeleteImpactApi,
  runVaultBulkActionApi,
} from "../../vault-extras-api";
import type { SmartDeleteTarget } from "./SmartDeleteDialog";
import { dispatchVaultTreeDrop } from "./VaultFileTreeParts";

type ShowTreeErrorFn = (err: unknown, fallbackVi: string, fallbackEn: string) => void;

export function useVaultTreeRenameAndDrop(params: {
  onCreateFolder: (name: string, parentId?: string | null) => Promise<void>;
  onRenameFolder: (id: string, name: string) => Promise<void>;
  onMoveFolder: (id: string, parentId: string | null) => Promise<void>;
  onMoveNoteToFolder: (noteId: string, folderId: string | null) => Promise<void>;
  onMoveCanvasToFolder: (canvasId: string, folderId: string | null) => Promise<void>;
  onRenameCanvas: (canvasId: string, title: string) => Promise<void>;
  onUploadFilesToFolder?: (files: File[], folderId: string | null) => Promise<void>;
  clearTreeError: () => void;
  showTreeError: ShowTreeErrorFn;
}) {
  const [creatingFolderParent, setCreatingFolderParent] = useState<string | null | undefined>(
    undefined
  );
  const [newFolderName, setNewFolderName] = useState("");
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");
  const [renamingCanvasId, setRenamingCanvasId] = useState<string | null>(null);
  const [renameCanvasText, setRenameCanvasText] = useState("");
  const [dragOverFolder, setDragOverFolder] = useState<string | null>(null);

  const submitNewFolder = async () => {
    const trimmed = newFolderName.trim();
    if (!trimmed) {
      setCreatingFolderParent(undefined);
      return;
    }
    params.clearTreeError();
    try {
      await params.onCreateFolder(trimmed, creatingFolderParent ?? null);
    } catch (err) {
      params.showTreeError(err, "Không thể tạo thư mục", "Failed to create folder");
    }
    setNewFolderName("");
    setCreatingFolderParent(undefined);
  };

  const submitRename = async () => {
    if (renamingFolderId && renameText.trim()) {
      params.clearTreeError();
      try {
        await params.onRenameFolder(renamingFolderId, renameText.trim());
      } catch (err) {
        params.showTreeError(err, "Không thể đổi tên thư mục", "Failed to rename folder");
      }
    }
    setRenamingFolderId(null);
    setRenameText("");
  };

  const submitRenameCanvas = async () => {
    if (renamingCanvasId && renameCanvasText.trim()) {
      params.clearTreeError();
      try {
        await params.onRenameCanvas(renamingCanvasId, renameCanvasText.trim());
      } catch (err) {
        params.showTreeError(err, "Không thể đổi tên Canvas", "Failed to rename canvas");
      }
    }
    setRenamingCanvasId(null);
    setRenameCanvasText("");
  };

  const handleDropOnFolder = (e: React.DragEvent, targetFolderId: string | null) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverFolder(null);
    params.clearTreeError();

    const osFiles = Array.from(e.dataTransfer.files || []);
    if (osFiles.length > 0 && params.onUploadFilesToFolder) {
      void params.onUploadFilesToFolder(osFiles, targetFolderId).catch((err) =>
        params.showTreeError(err, "Không thể tải tệp lên ghi chú", "Failed to upload file")
      );
      return;
    }

    dispatchVaultTreeDrop(e.dataTransfer, targetFolderId, {
      onMoveFolder: params.onMoveFolder,
      onMoveNoteToFolder: params.onMoveNoteToFolder,
      onMoveCanvasToFolder: params.onMoveCanvasToFolder,
      onError: params.showTreeError,
    });
  };

  return {
    creatingFolderParent,
    setCreatingFolderParent,
    newFolderName,
    setNewFolderName,
    renamingFolderId,
    setRenamingFolderId,
    renameText,
    setRenameText,
    renamingCanvasId,
    setRenamingCanvasId,
    renameCanvasText,
    setRenameCanvasText,
    dragOverFolder,
    setDragOverFolder,
    submitNewFolder,
    submitRename,
    submitRenameCanvas,
    handleDropOnFolder,
  };
}

export function useVaultTreeDeleteAndBulk(params: {
  onDeleteFolder: (id: string, mode?: "keep_children" | "cascade") => Promise<void>;
  onDeleteNote: (note: NoteItem) => void;
  onDeleteNotePermanent?: (note: NoteItem) => Promise<void>;
  onDeleteCanvas: (canvasId: string) => void;
  onReloadVault?: () => Promise<void>;
  clearTreeError: () => void;
  showTreeError: ShowTreeErrorFn;
}) {
  const [smartDeleteTarget, setSmartDeleteTarget] = useState<SmartDeleteTarget>(null);
  const [deletingTarget, setDeletingTarget] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());

  const toggleSelect = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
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
    params.onDeleteNote(note);
  };

  const handleSmartDeleteFolder = (folder: NoteFolderItem) => {
    params.clearTreeError();
    void fetchFolderDeleteImpactApi(folder.id)
      .then(({ impact }) => {
        if (impact.totalItems === 0) {
          return params.onDeleteFolder(folder.id, "keep_children");
        }
        setSmartDeleteTarget({ kind: "folder", impact });
      })
      .catch((err) =>
        params.showTreeError(err, "Không thể kiểm tra thư mục", "Failed to inspect folder")
      );
  };

  const handleSmartDeleteCanvas = (canvas: NoteCanvasItem, shiftKey = false) => {
    if (shiftKey) {
      setSmartDeleteTarget({ kind: "permanent_canvas", id: canvas.id, title: canvas.title });
      return;
    }
    params.onDeleteCanvas(canvas.id);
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
    params.clearTreeError();
    try {
      await runVaultBulkActionApi({ action: "delete", noteIds, folderIds, canvasIds });
      setSelectedKeys(new Set());
      await params.onReloadVault?.();
    } catch (err) {
      params.showTreeError(err, "Không thể xóa hàng loạt", "Bulk delete failed");
    }
  };

  const confirmDeleteFolder = (folderId: string, mode: "keep_children" | "cascade") => {
    setDeletingTarget(true);
    void params
      .onDeleteFolder(folderId, mode)
      .catch((err) => params.showTreeError(err, "Không thể xóa thư mục", "Failed to delete folder"))
      .finally(() => {
        setDeletingTarget(false);
        setSmartDeleteTarget(null);
      });
  };

  const confirmDeleteNote = (note: NoteItem, permanent: boolean) => {
    if (permanent && params.onDeleteNotePermanent) {
      setDeletingTarget(true);
      void params
        .onDeleteNotePermanent(note)
        .catch((err) =>
          params.showTreeError(err, "Không thể xóa vĩnh viễn", "Permanent delete failed")
        )
        .finally(() => {
          setDeletingTarget(false);
          setSmartDeleteTarget(null);
        });
    } else {
      params.onDeleteNote(note);
      setSmartDeleteTarget(null);
    }
  };

  const confirmDeleteCanvasPermanent = (canvasId: string) => {
    setDeletingTarget(true);
    void deleteCanvasPermanentApi(canvasId)
      .then(() => params.onReloadVault?.())
      .catch((err) =>
        params.showTreeError(err, "Không thể xóa Canvas", "Permanent delete failed")
      )
      .finally(() => {
        setDeletingTarget(false);
        setSmartDeleteTarget(null);
      });
  };

  return {
    smartDeleteTarget,
    setSmartDeleteTarget,
    deletingTarget,
    selectedKeys,
    setSelectedKeys,
    toggleSelect,
    handleSmartDeleteNote,
    handleSmartDeleteFolder,
    handleSmartDeleteCanvas,
    handleBulkTrashSelected,
    confirmDeleteFolder,
    confirmDeleteNote,
    confirmDeleteCanvasPermanent,
  };
}
