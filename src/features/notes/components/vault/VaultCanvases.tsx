"use client";

import { Trash2, Pencil, LayoutDashboard, Check, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { NoteCanvasItem } from "@/contracts";

interface VaultCanvasesProps {
  childCanvases: NoteCanvasItem[];
  activeTabKey: string | null;
  renamingCanvasId: string | null;
  setDragOverFolder: React.Dispatch<React.SetStateAction<string | null>>;
  parentId: string | null;
  handleDropOnFolder: (e: React.DragEvent, targetFolderId: string | null) => void;
  onOpenCanvas: (canvas: NoteCanvasItem) => void;
  depth: number;
  renameCanvasText: string;
  setRenameCanvasText: React.Dispatch<React.SetStateAction<string>>;
  submitRenameCanvas: () => Promise<void>;
  setRenamingCanvasId: React.Dispatch<React.SetStateAction<string | null>>;
  t: ReturnType<typeof useApp>["t"];
  onRequestDeleteCanvas: (canvas: NoteCanvasItem, shiftKey?: boolean) => void;
  onContextMenuCanvas?: (e: React.MouseEvent, canvas: NoteCanvasItem) => void;
  selectedKeys?: Set<string>;
  onToggleSelect?: (key: string) => void;
}

export function VaultCanvases({
  childCanvases, activeTabKey, renamingCanvasId, setDragOverFolder, parentId,
  handleDropOnFolder, onOpenCanvas, depth, renameCanvasText, setRenameCanvasText,
  submitRenameCanvas, setRenamingCanvasId, t, onRequestDeleteCanvas, onContextMenuCanvas,
  selectedKeys, onToggleSelect,
}: VaultCanvasesProps) {
  return (
    <>
      {childCanvases.map((canvas) => {
        const active = activeTabKey === `canvas:${canvas.id}`;
        const isRenamingCanvas = renamingCanvasId === canvas.id;
        return (
          <div
            key={canvas.id}
            draggable={!isRenamingCanvas}
            onDragStart={(e) =>
              e.dataTransfer.setData("application/x-pw-canvas", canvas.id)
            }
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setDragOverFolder(parentId ?? "__root__");
            }}
            onDrop={(e) => handleDropOnFolder(e, parentId)}
            onContextMenu={(e) => {
              if (!onContextMenuCanvas) return;
              e.preventDefault();
              e.stopPropagation();
              onContextMenuCanvas(e, canvas);
            }}
            onClick={(e) => {
              if ((e.ctrlKey || e.metaKey) && onToggleSelect) {
                e.preventDefault();
                e.stopPropagation();
                onToggleSelect(`canvas:${canvas.id}`);
                return;
              }
              if (!isRenamingCanvas) onOpenCanvas(canvas);
            }}
            className="group flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
            style={{
              paddingLeft: `${depth * 14 + 14}px`,
              backgroundColor: selectedKeys?.has(`canvas:${canvas.id}`)
                ? "color-mix(in srgb, var(--accent) 22%, transparent)"
                : active
                  ? "var(--accent-soft)"
                  : undefined,
              color: active ? "var(--accent)" : "var(--text-primary)",
            }}
          >
            <LayoutDashboard className="h-3.5 w-3.5 shrink-0 opacity-75" />
            {isRenamingCanvas ? (
              <div
                className="flex flex-1 items-center gap-1"
                onClick={(e) => e.stopPropagation()}
              >
                <input
                  autoFocus
                  value={renameCanvasText}
                  onChange={(e) => setRenameCanvasText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void submitRenameCanvas();
                    if (e.key === "Escape") setRenamingCanvasId(null);
                  }}
                  className="w-full rounded border px-1 py-0.5 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--accent)",
                  }}
                />
                <button
                  type="button"
                  onClick={() => void submitRenameCanvas()}
                  className="cursor-pointer text-green-600"
                >
                  <Check className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setRenamingCanvasId(null)}
                  className="cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <>
                <span className="flex-1 truncate font-medium">
                  {canvas.title}.canvas
                </span>
                <div
                  className="hidden items-center gap-0.5 group-hover:flex"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setRenamingCanvasId(canvas.id);
                      setRenameCanvasText(canvas.title);
                    }}
                    className="rounded p-0.5 cursor-pointer hover:bg-[var(--bg-elevated)]"
                    title={t("vaultRename")}
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => onRequestDeleteCanvas(canvas, e.shiftKey)}
                    className="rounded p-0.5 cursor-pointer hover:bg-[var(--bg-elevated)]"
                    style={{ color: "var(--danger)" }}
                    title={t("delete")}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </>
            )}
          </div>
        );
      })}
    </>
  );
}
