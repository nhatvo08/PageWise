"use client";

import {
  Type,
  SquareDashed,
  ClipboardPaste,
  Maximize2,
  CheckSquare,
  Copy,
  Trash2,
  Group,
  Lock,
  Unlock,
  ArrowUpToLine,
  ArrowDownToLine,
  Sparkles,
  Tag,
  ArrowLeftRight,
  LayoutGrid,
  FilePlus2,
  Pencil,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { JsonCanvasEdge, JsonCanvasNode } from "@/contracts";

export interface CanvasContextMenuState {
  screenX: number;
  screenY: number;
  worldX: number;
  worldY: number;
  target:
    | { kind: "board" }
    | { kind: "node"; node: JsonCanvasNode }
    | { kind: "edge"; edge: JsonCanvasEdge };
}

interface CanvasContextMenuProps {
  menu: CanvasContextMenuState | null;
  selectedCount: number;
  boardSize: { width: number; height: number };
  onClose: () => void;
  onAddTextAt: (pos: { x: number; y: number }) => void;
  onAddGroupAt: (pos: { x: number; y: number }) => void;
  onPaste: () => void;
  onSelectAll: () => void;
  onFitView: () => void;
  onAutoLayoutGrid: () => void;
  onEditNode: (nodeId: string) => void;
  onConvertTextToNote: (node: JsonCanvasNode) => void;
  onCopy: () => void;
  onDuplicate: () => void;
  onGroupSelection: () => void;
  onToggleLock: () => void;
  onReorderZ: (dir: "front" | "back") => void;
  onOpenAi: () => void;
  onEditEdgeLabel: (edgeId: string) => void;
  onReverseEdge: (edge: JsonCanvasEdge) => void;
  onDelete: () => void;
}

export function CanvasContextMenu({
  menu,
  selectedCount,
  boardSize,
  onClose,
  onAddTextAt,
  onAddGroupAt,
  onPaste,
  onSelectAll,
  onFitView,
  onAutoLayoutGrid,
  onEditNode,
  onConvertTextToNote,
  onCopy,
  onDuplicate,
  onGroupSelection,
  onToggleLock,
  onReorderZ,
  onOpenAi,
  onEditEdgeLabel,
  onReverseEdge,
  onDelete,
}: CanvasContextMenuProps) {
  const { t } = useApp();
  if (!menu) return null;

  const menuW = 216;
  const menuH = 290;
  const left = Math.max(8, Math.min(boardSize.width - menuW - 8, menu.screenX));
  const top = Math.max(8, Math.min(boardSize.height - menuH - 8, menu.screenY));

  const run = (fn: () => void) => {
    fn();
    onClose();
  };

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        left,
        top,
        width: menuW,
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
      }}
      className="absolute z-50 rounded-xl border p-1.5 shadow-2xl text-xs space-y-0.5"
    >
      {menu.target.kind === "board" && (
        <>
          <button
            type="button"
            onClick={() =>
              run(() => onAddTextAt({ x: menu.worldX, y: menu.worldY }))
            }
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Type className="h-3.5 w-3.5 opacity-75" />
            <span>{t("canvasAddText")}</span>
          </button>
          <button
            type="button"
            onClick={() =>
              run(() => onAddGroupAt({ x: menu.worldX, y: menu.worldY }))
            }
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <SquareDashed className="h-3.5 w-3.5 opacity-75" />
            <span>{t("canvasAddGroup")}</span>
          </button>
          <button
            type="button"
            onClick={() => run(onPaste)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <ClipboardPaste className="h-3.5 w-3.5 opacity-75" />
            <span>{t("canvasPaste")}</span>
          </button>
          <div
            className="my-1 border-t"
            style={{ borderColor: "var(--border-subtle)" }}
          />
          <button
            type="button"
            onClick={() => run(onSelectAll)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <CheckSquare className="h-3.5 w-3.5 opacity-75" />
            <span>{t("canvasSelectAll")}</span>
          </button>
          <button
            type="button"
            onClick={() => run(onAutoLayoutGrid)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <LayoutGrid className="h-3.5 w-3.5 opacity-75" />
            <span>{t("canvasLayoutGrid")}</span>
          </button>
          <button
            type="button"
            onClick={() => run(onFitView)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5 opacity-75" />
            <span>{t("canvasFitView")}</span>
          </button>
        </>
      )}

      {menu.target.kind === "node" && (
        <>
          {selectedCount <= 1 &&
            (menu.target.node.type === "text" ||
              (menu.target.node.type === "file" && menu.target.node.pwNoteId)) && (
              <button
                type="button"
                onClick={() => {
                  const id = menu.target.kind === "node" ? menu.target.node.id : "";
                  run(() => onEditNode(id));
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5 opacity-75" />
                <span>{t("canvasEditCard")}</span>
              </button>
            )}

          {selectedCount <= 1 && menu.target.node.type === "text" && (
            <button
              type="button"
              onClick={() => {
                if (menu.target.kind === "node") {
                  const n = menu.target.node;
                  run(() => onConvertTextToNote(n));
                }
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <FilePlus2 className="h-3.5 w-3.5 opacity-75" />
              <span>{t("canvasConvertToVaultNote")}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => run(onCopy)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5 opacity-75" />
            <span>{t("canvasCopy")}</span>
          </button>
          <button
            type="button"
            onClick={() => run(onDuplicate)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5 opacity-75" />
            <span>{t("canvasDuplicate")}</span>
          </button>

          {selectedCount >= 2 && (
            <button
              type="button"
              onClick={() => run(onGroupSelection)}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Group className="h-3.5 w-3.5 opacity-75" />
              <span>{t("canvasGroupSelected")}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => run(onToggleLock)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            {menu.target.node.pwLocked ? (
              <Unlock className="h-3.5 w-3.5 opacity-75" />
            ) : (
              <Lock className="h-3.5 w-3.5 opacity-75" />
            )}
            <span>
              {menu.target.node.pwLocked ? t("canvasUnlock") : t("canvasLock")}
            </span>
          </button>

          <button
            type="button"
            onClick={() => run(() => onReorderZ("front"))}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <ArrowUpToLine className="h-3.5 w-3.5 opacity-75" />
            <span>{t("canvasBringFront")}</span>
          </button>
          <button
            type="button"
            onClick={() => run(() => onReorderZ("back"))}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <ArrowDownToLine className="h-3.5 w-3.5 opacity-75" />
            <span>{t("canvasSendBack")}</span>
          </button>

          <div
            className="my-1 border-t"
            style={{ borderColor: "var(--border-subtle)" }}
          />
          <button
            type="button"
            onClick={() => run(onOpenAi)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ color: "var(--accent)" }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{t("canvasAiMenu")}</span>
          </button>

          <div
            className="my-1 border-t"
            style={{ borderColor: "var(--border-subtle)" }}
          />
          <button
            type="button"
            onClick={() => run(onDelete)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ color: "var(--danger)" }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{t("delete")}</span>
          </button>
        </>
      )}

      {menu.target.kind === "edge" && (
        <>
          <button
            type="button"
            onClick={() => {
              if (menu.target.kind === "edge") {
                const id = menu.target.edge.id;
                run(() => onEditEdgeLabel(id));
              }
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Tag className="h-3.5 w-3.5 opacity-75" />
            <span>{t("canvasEdgeLabelPlaceholder")}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (menu.target.kind === "edge") {
                const edge = menu.target.edge;
                run(() => onReverseEdge(edge));
              }
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <ArrowLeftRight className="h-3.5 w-3.5 opacity-75" />
            <span>{t("canvasEdgeReverse")}</span>
          </button>
          <div
            className="my-1 border-t"
            style={{ borderColor: "var(--border-subtle)" }}
          />
          <button
            type="button"
            onClick={() => run(onDelete)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ color: "var(--danger)" }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{t("delete")}</span>
          </button>
        </>
      )}
    </div>
  );
}
