"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type { NoteCanvasItem, NoteFolderItem, NoteItem } from "@/contracts";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import { VaultTreeHeader } from "./VaultTreeHeader";
import { SmartDeleteDialog } from "./SmartDeleteDialog";
import {
  VaultTreeContextMenu,
  type VaultContextMenuState,
} from "./VaultTreeContextMenu";
import {
  filterAndSortVaultNotes,
  formatTreeErrorMessage,
  VaultBulkSelectBar,
  VaultRootFolderInput,
  VaultScopeFilterBar,
  VaultTreeErrorBanner,
} from "./VaultFileTreeParts";
import {
  useVaultTreeDeleteAndBulk,
  useVaultTreeRenameAndDrop,
} from "./useVaultFileTreeActions";
import { VaultFileTreeBranch } from "./VaultFileTreeBranch";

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

export function VaultFileTree(props: VaultFileTreeProps) {
  const {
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
  } = props;

  const { t, locale } = useApp();
  const isVi = locale === "vi";
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [scopeFilter, setScopeFilter] = useState<string>(initialScopeFilter || "all");
  const [treeError, setTreeError] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<VaultContextMenuState>(null);
  const [uploadTargetFolder, setUploadTargetFolder] = useState<string | null>(null);
  const fileUploadRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialScopeFilter) setScopeFilter(initialScopeFilter);
  }, [initialScopeFilter]);

  const activeScopeDocId =
    scopeFilter !== "all" && scopeFilter !== "standalone" && scopeFilter !== "pinned"
      ? scopeFilter
      : null;

  const filteredNotes = useMemo(
    () => filterAndSortVaultNotes(notes, scopeFilter),
    [notes, scopeFilter]
  );

  const toggleExpand = (id: string) =>
    setExpanded((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));
  const clearTreeError = () => setTreeError(null);
  const showTreeError = (err: unknown, fallbackVi: string, fallbackEn: string) => {
    setTreeError(formatTreeErrorMessage(err, locale, fallbackVi, fallbackEn));
  };

  const renameDrop = useVaultTreeRenameAndDrop({
    onCreateFolder,
    onRenameFolder,
    onMoveFolder,
    onMoveNoteToFolder,
    onMoveCanvasToFolder,
    onRenameCanvas,
    onUploadFilesToFolder,
    clearTreeError,
    showTreeError,
  });

  const deleteBulk = useVaultTreeDeleteAndBulk({
    onDeleteFolder,
    onDeleteNote,
    onDeleteNotePermanent,
    onDeleteCanvas,
    onReloadVault,
    clearTreeError,
    showTreeError,
  });

  const triggerDocUpload = (folderId: string | null) => {
    setUploadTargetFolder(folderId);
    requestAnimationFrame(() => fileUploadRef.current?.click());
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

      <VaultTreeHeader
        t={t}
        locale={locale}
        onCreateNote={onCreateNote}
        scopeFilter={scopeFilter}
        setCreatingFolderParent={renameDrop.setCreatingFolderParent}
        setNewFolderName={renameDrop.setNewFolderName}
        onCreateCanvas={onCreateCanvas}
        onUploadDocRoot={onUploadFilesToFolder ? () => triggerDocUpload(null) : undefined}
      />

      <VaultScopeFilterBar
        scopeFilter={scopeFilter}
        onChangeScope={setScopeFilter}
        notes={notes}
        documents={documents}
        locale={locale}
        t={t}
      />

      <VaultBulkSelectBar
        count={deleteBulk.selectedKeys.size}
        isVi={isVi}
        onTrash={() => void deleteBulk.handleBulkTrashSelected()}
        onClear={() => deleteBulk.setSelectedKeys(new Set())}
      />

      {treeError && (
        <VaultTreeErrorBanner treeError={treeError} onDismiss={() => setTreeError(null)} />
      )}

      {renameDrop.creatingFolderParent === null && (
        <VaultRootFolderInput
          value={renameDrop.newFolderName}
          placeholder={t("vaultNewFolder")}
          onChange={renameDrop.setNewFolderName}
          onSubmit={() => void renameDrop.submitNewFolder()}
          onCancel={() => renameDrop.setCreatingFolderParent(undefined)}
        />
      )}

      <div
        className="flex-1 overflow-y-auto px-1.5 py-2"
        onDragOver={(e) => {
          e.preventDefault();
          renameDrop.setDragOverFolder("__root__");
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            renameDrop.setDragOverFolder(null);
          }
        }}
        onDrop={(e) => renameDrop.handleDropOnFolder(e, null)}
        style={{
          backgroundColor:
            renameDrop.dragOverFolder === "__root__"
              ? "color-mix(in srgb, var(--accent-soft) 45%, transparent)"
              : undefined,
        }}
      >
        <VaultFileTreeBranch
          parentId={null}
          depth={0}
          folders={folders}
          filteredNotes={filteredNotes}
          canvases={canvases}
          scopeFilter={scopeFilter}
          activeTabKey={activeTabKey}
          activeScopeDocId={activeScopeDocId}
          expanded={expanded}
          t={t}
          renameDrop={renameDrop}
          deleteBulk={deleteBulk}
          toggleExpand={toggleExpand}
          onCreateNote={onCreateNote}
          setExpanded={setExpanded}
          setContextMenu={setContextMenu}
          onOpenCanvas={onOpenCanvas}
          onOpenNote={onOpenNote}
        />

        {filteredNotes.length === 0 &&
          (scopeFilter !== "all" || (folders.length === 0 && canvases.length === 0)) && (
            <div className="px-3 py-8 text-center text-xs" style={{ color: "var(--text-muted)" }}>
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
        onDeleteNote={(n, permanent) => deleteBulk.handleSmartDeleteNote(n, Boolean(permanent))}
        onCreateNoteInFolder={(fid) => onCreateNote(fid, activeScopeDocId)}
        onCreateSubfolder={(pid) => {
          renameDrop.setCreatingFolderParent(pid);
          renameDrop.setNewFolderName("");
          setExpanded((prev) => ({ ...prev, [pid]: true }));
        }}
        onUploadDocToFolder={(fid) => triggerDocUpload(fid)}
        onRenameFolder={(f) => {
          renameDrop.setRenamingFolderId(f.id);
          renameDrop.setRenameText(f.name);
        }}
        onDeleteFolder={deleteBulk.handleSmartDeleteFolder}
        onRenameCanvas={(c) => {
          renameDrop.setRenamingCanvasId(c.id);
          renameDrop.setRenameCanvasText(c.title);
        }}
        onDeleteCanvas={(c, permanent) =>
          deleteBulk.handleSmartDeleteCanvas(c, Boolean(permanent))
        }
      />

      <SmartDeleteDialog
        target={deleteBulk.smartDeleteTarget}
        locale={locale}
        loading={deleteBulk.deletingTarget}
        onCancel={() => {
          if (!deleteBulk.deletingTarget) deleteBulk.setSmartDeleteTarget(null);
        }}
        onConfirmFolder={deleteBulk.confirmDeleteFolder}
        onConfirmNote={deleteBulk.confirmDeleteNote}
        onConfirmCanvasPermanent={deleteBulk.confirmDeleteCanvasPermanent}
      />
    </div>
  );
}
