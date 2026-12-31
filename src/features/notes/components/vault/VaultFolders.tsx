"use client";

import {
  ChevronDown, ChevronRight, Folder, FolderOpen, FolderPlus, FilePlus2, Trash2, Pencil,
  CalendarDays, Check, X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { NoteFolderItem } from "@/contracts";

interface VaultFoldersProps {
  childFolders: NoteFolderItem[];
  expanded: Record<string, boolean>;
  renamingFolderId: string | null;
  dragOverFolder: string | null;
  setDragOverFolder: React.Dispatch<React.SetStateAction<string | null>>;
  handleDropOnFolder: (e: React.DragEvent, targetFolderId: string | null) => void;
  depth: number;
  toggleExpand: (id: string) => void;
  renameText: string;
  setRenameText: React.Dispatch<React.SetStateAction<string>>;
  submitRename: () => Promise<void>;
  setRenamingFolderId: React.Dispatch<React.SetStateAction<string | null>>;
  onCreateNote: (folderId?: string | null, documentId?: string | null) => void;
  activeScopeDocId: string | null;
  t: ReturnType<typeof useApp>["t"];
  setCreatingFolderParent: React.Dispatch<React.SetStateAction<string | null | undefined>>;
  setNewFolderName: React.Dispatch<React.SetStateAction<string>>;
  setExpanded: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  setPendingDelete: (folder: NoteFolderItem) => void;
  onContextMenuFolder?: (e: React.MouseEvent, folder: NoteFolderItem) => void;
  selectedKeys?: Set<string>;
  onToggleSelect?: (key: string) => void;
  creatingFolderParent: string | null | undefined;
  newFolderName: string;
  submitNewFolder: () => Promise<void>;
  renderFolderBranch: (parentId: string | null, depth: number) => React.JSX.Element;
}

export function VaultFolders({
  childFolders, expanded, renamingFolderId, dragOverFolder, setDragOverFolder,
  handleDropOnFolder, depth, toggleExpand, renameText, setRenameText, submitRename,
  setRenamingFolderId, onCreateNote, activeScopeDocId, t, setCreatingFolderParent,
  setNewFolderName, setExpanded, setPendingDelete, onContextMenuFolder, selectedKeys,
  onToggleSelect, creatingFolderParent, newFolderName, submitNewFolder, renderFolderBranch,
}: VaultFoldersProps) {
  return (
    <>
      {childFolders.map((folder) => {
        const isOpen = expanded[folder.id] ?? true;
        const isRenaming = renamingFolderId === folder.id;
        const isDragTarget = dragOverFolder === folder.id;

        return (
          <div key={folder.id}>
            <div
              draggable={!isRenaming}
              onDragStart={(e) => {
                e.stopPropagation();
                e.dataTransfer.setData("application/x-pw-folder", folder.id);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setDragOverFolder(folder.id);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setDragOverFolder(null);
                }
              }}
              onDrop={(e) => handleDropOnFolder(e, folder.id)}
              onContextMenu={(e) => {
                if (!onContextMenuFolder) return;
                e.preventDefault();
                e.stopPropagation();
                onContextMenuFolder(e, folder);
              }}
              className="group flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
              style={{
                paddingLeft: `${depth * 14 + 6}px`,
                backgroundColor: selectedKeys?.has(`folder:${folder.id}`)
                  ? "color-mix(in srgb, var(--accent) 22%, transparent)"
                  : isDragTarget
                    ? "var(--accent-soft)"
                    : undefined,
              }}
              onClick={(e) => {
                if ((e.ctrlKey || e.metaKey) && onToggleSelect) {
                  e.preventDefault();
                  e.stopPropagation();
                  onToggleSelect(`folder:${folder.id}`);
                  return;
                }
                if (!isRenaming) toggleExpand(folder.id);
              }}
            >
              {isOpen ? (
                <ChevronDown
                  className="h-3 w-3 shrink-0"
                  style={{ color: "var(--text-muted)" }}
                />
              ) : (
                <ChevronRight
                  className="h-3 w-3 shrink-0"
                  style={{ color: "var(--text-muted)" }}
                />
              )}
              {folder.icon === "calendar" ? (
                <CalendarDays
                  className="h-3.5 w-3.5 shrink-0"
                  style={{ color: "var(--accent)" }}
                />
              ) : isOpen ? (
                <FolderOpen
                  className="h-3.5 w-3.5 shrink-0"
                  style={{ color: "var(--accent)" }}
                />
              ) : (
                <Folder
                  className="h-3.5 w-3.5 shrink-0"
                  style={{ color: "var(--text-secondary)" }}
                />
              )}

              {isRenaming ? (
                <div
                  className="flex flex-1 items-center gap-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  <input
                    autoFocus
                    value={renameText}
                    onChange={(e) => setRenameText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void submitRename();
                      if (e.key === "Escape") setRenamingFolderId(null);
                    }}
                    className="w-full rounded border px-1 py-0.5 text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-primary)",
                      borderColor: "var(--accent)",
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => void submitRename()}
                    className="cursor-pointer text-green-600"
                  >
                    <Check className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRenamingFolderId(null)}
                    className="cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <>
                  <span className="flex-1 truncate font-medium">
                    {folder.name}
                  </span>
                  <div
                    className="hidden items-center gap-0.5 group-hover:flex"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onCreateNote(folder.id, activeScopeDocId)}
                      className="rounded p-0.5 hover:bg-[var(--bg-elevated)] cursor-pointer"
                      title={t("vaultNewStandaloneNote")}
                    >
                      <FilePlus2 className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCreatingFolderParent(folder.id);
                        setNewFolderName("");
                        setExpanded((prev) => ({ ...prev, [folder.id]: true }));
                      }}
                      className="rounded p-0.5 hover:bg-[var(--bg-elevated)] cursor-pointer"
                      title={t("vaultNewFolder")}
                    >
                      <FolderPlus className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingFolderId(folder.id);
                        setRenameText(folder.name);
                      }}
                      className="rounded p-0.5 hover:bg-[var(--bg-elevated)] cursor-pointer"
                      title={t("vaultRename")}
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDelete(folder)}
                      className="rounded p-0.5 hover:bg-[var(--bg-elevated)] cursor-pointer"
                      style={{ color: "var(--danger)" }}
                      title={t("delete")}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </>
              )}
            </div>

            {creatingFolderParent === folder.id && (
              <div
                className="flex items-center gap-1 py-1 pr-2"
                style={{ paddingLeft: `${(depth + 1) * 14 + 10}px` }}
              >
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

            {isOpen && renderFolderBranch(folder.id, depth + 1)}
          </div>
        );
      })}
    </>
  );
}
