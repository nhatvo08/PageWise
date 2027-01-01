"use client";

import type React from "react";
import type { useApp } from "@/components/providers/AppProvider";
import type { NoteCanvasItem, NoteFolderItem, NoteItem } from "@/contracts";
import { VaultCanvases } from "./VaultCanvases";
import { VaultFolders } from "./VaultFolders";
import { VaultNotes } from "./VaultNotes";
import type { VaultContextMenuState } from "./VaultTreeContextMenu";
import type {
  useVaultTreeDeleteAndBulk,
  useVaultTreeRenameAndDrop,
} from "./useVaultFileTreeActions";

export function VaultFileTreeBranch({
  parentId,
  depth,
  folders,
  filteredNotes,
  canvases,
  scopeFilter,
  activeTabKey,
  activeScopeDocId,
  expanded,
  t,
  renameDrop,
  deleteBulk,
  toggleExpand,
  onCreateNote,
  setExpanded,
  setContextMenu,
  onOpenCanvas,
  onOpenNote,
}: {
  parentId: string | null;
  depth: number;
  folders: NoteFolderItem[];
  filteredNotes: NoteItem[];
  canvases: NoteCanvasItem[];
  scopeFilter: string;
  activeTabKey: string | null;
  activeScopeDocId: string | null;
  expanded: Record<string, boolean>;
  t: ReturnType<typeof useApp>["t"];
  renameDrop: ReturnType<typeof useVaultTreeRenameAndDrop>;
  deleteBulk: ReturnType<typeof useVaultTreeDeleteAndBulk>;
  toggleExpand: (id: string) => void;
  onCreateNote: (folderId?: string | null, documentId?: string | null) => void;
  setExpanded: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  setContextMenu: React.Dispatch<React.SetStateAction<VaultContextMenuState>>;
  onOpenCanvas: (canvas: NoteCanvasItem) => void;
  onOpenNote: (note: NoteItem) => void;
}) {
  const renderFolderBranch = (nextParentId: string | null, nextDepth: number) => {
    const childFolders = folders.filter((f) => (f.parentId ?? null) === nextParentId);
    const childNotes = filteredNotes.filter((n) => (n.folderId ?? null) === nextParentId);
    const childCanvases =
      scopeFilter === "all" || scopeFilter === "standalone"
        ? canvases.filter((c) => (c.folderId ?? null) === nextParentId)
        : [];

    return (
      <div className="space-y-0.5">
        <VaultFolders
          childFolders={childFolders}
          expanded={expanded}
          renamingFolderId={renameDrop.renamingFolderId}
          dragOverFolder={renameDrop.dragOverFolder}
          setDragOverFolder={renameDrop.setDragOverFolder}
          handleDropOnFolder={renameDrop.handleDropOnFolder}
          depth={nextDepth}
          toggleExpand={toggleExpand}
          renameText={renameDrop.renameText}
          setRenameText={renameDrop.setRenameText}
          submitRename={renameDrop.submitRename}
          setRenamingFolderId={renameDrop.setRenamingFolderId}
          onCreateNote={onCreateNote}
          activeScopeDocId={activeScopeDocId}
          t={t}
          setCreatingFolderParent={renameDrop.setCreatingFolderParent}
          setNewFolderName={renameDrop.setNewFolderName}
          setExpanded={setExpanded}
          setPendingDelete={deleteBulk.handleSmartDeleteFolder}
          onContextMenuFolder={(e, folder) =>
            setContextMenu({ x: e.clientX, y: e.clientY, kind: "folder", folder })
          }
          selectedKeys={deleteBulk.selectedKeys}
          onToggleSelect={deleteBulk.toggleSelect}
          creatingFolderParent={renameDrop.creatingFolderParent}
          newFolderName={renameDrop.newFolderName}
          submitNewFolder={renameDrop.submitNewFolder}
          renderFolderBranch={renderFolderBranch}
        />
        <VaultCanvases
          childCanvases={childCanvases}
          activeTabKey={activeTabKey}
          renamingCanvasId={renameDrop.renamingCanvasId}
          setDragOverFolder={renameDrop.setDragOverFolder}
          parentId={nextParentId}
          handleDropOnFolder={renameDrop.handleDropOnFolder}
          onOpenCanvas={onOpenCanvas}
          depth={nextDepth}
          renameCanvasText={renameDrop.renameCanvasText}
          setRenameCanvasText={renameDrop.setRenameCanvasText}
          submitRenameCanvas={renameDrop.submitRenameCanvas}
          setRenamingCanvasId={renameDrop.setRenamingCanvasId}
          t={t}
          onRequestDeleteCanvas={deleteBulk.handleSmartDeleteCanvas}
          onContextMenuCanvas={(e, canvas) =>
            setContextMenu({ x: e.clientX, y: e.clientY, kind: "canvas", canvas })
          }
          selectedKeys={deleteBulk.selectedKeys}
          onToggleSelect={deleteBulk.toggleSelect}
        />
        <VaultNotes
          childNotes={childNotes}
          activeTabKey={activeTabKey}
          selectedKeys={deleteBulk.selectedKeys}
          setDragOverFolder={renameDrop.setDragOverFolder}
          parentId={nextParentId}
          handleDropOnFolder={renameDrop.handleDropOnFolder}
          onOpenNote={onOpenNote}
          onToggleSelect={deleteBulk.toggleSelect}
          onContextMenuNote={(e, note) =>
            setContextMenu({ x: e.clientX, y: e.clientY, kind: "note", note })
          }
          depth={nextDepth}
          onDeleteNote={deleteBulk.handleSmartDeleteNote}
          t={t}
        />
      </div>
    );
  };

  return renderFolderBranch(parentId, depth);
}
