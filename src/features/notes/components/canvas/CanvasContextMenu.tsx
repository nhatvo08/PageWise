"use client";

import {
  Type,
  SquareDashed,
  ClipboardPaste,
  Maximize2,
  CheckSquare,
  Copy,
  Scissors,
  Trash2,
  Group,
  Ungroup,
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
  Database,
  Table2,
  Paintbrush,
  RotateCcw,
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
  onAddTableAt?: (pos: { x: number; y: number }) => void;
  onPaste: () => void;
  onSelectAll: () => void;
  onFitView: () => void;
  onResetZoom?: () => void;
  onAutoLayoutGrid: () => void;
  onEditNode: (nodeId: string) => void;
  onEditMetadata?: () => void;
  onEditTable?: () => void;
  onAutosizeNode?: (node: JsonCanvasNode) => void;
  onConvertTextToNote: (node: JsonCanvasNode) => void;
  onCopy: () => void;
  onCut?: () => void;
  onCopyStyle?: () => void;
  onPasteStyle?: () => void;
  hasCopiedStyle?: boolean;
  onDuplicate: () => void;
  onGroupSelection: () => void;
  onGroupLogical?: () => void;
  onUngroupLogical?: () => void;
  hasLogicalGroup?: boolean;
  onToggleLock: () => void;
  onReorderZ: (dir: "front" | "back" | "forward" | "backward") => void;
  onOpenAi: () => void;
  onEditEdgeLabel: (edgeId: string) => void;
  onReverseEdge: (edge: JsonCanvasEdge) => void;
  onUpdateEdge?: (edgeId: string, patch: Partial<JsonCanvasEdge>) => void;
  onDelete: () => void;
}

export function CanvasContextMenu({
  menu,
  selectedCount,
  boardSize,
  onClose,
  onAddTextAt,
  onAddGroupAt,
  onAddTableAt,
  onPaste,
  onSelectAll,
  onFitView,
  onResetZoom,
  onAutoLayoutGrid,
  onEditNode,
  onEditMetadata,
  onEditTable,
  onAutosizeNode,
  onConvertTextToNote,
  onCopy,
  onCut,
  onCopyStyle,
  onPasteStyle,
  hasCopiedStyle,
  onDuplicate,
  onGroupSelection,
  onGroupLogical,
  onUngroupLogical,
  hasLogicalGroup,
  onToggleLock,
  onReorderZ,
  onOpenAi,
  onEditEdgeLabel,
  onReverseEdge,
  onUpdateEdge,
  onDelete,
}: CanvasContextMenuProps) {
  const { t, locale } = useApp();
  if (!menu) return null;

  const menuW = 224;
  const menuH = 420;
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
          {onAddTableAt && (
            <button
              type="button"
              onClick={() =>
                run(() => onAddTableAt({ x: menu.worldX, y: menu.worldY }))
              }
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Table2 className="h-3.5 w-3.5 opacity-75" />
              <span>{locale === "vi" ? "Chèn bảng" : "Insert Table"}</span>
            </button>
          )}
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
          {onResetZoom && (
            <button
              type="button"
              onClick={() => run(onResetZoom)}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5 opacity-75" />
              <span>{locale === "vi" ? "Zoom 100%" : "Reset Zoom 100%"}</span>
            </button>
          )}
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

          {selectedCount <= 1 && onAutosizeNode && menu.target.node.type !== "group" && (
            <button
              type="button"
              onClick={() => {
                if (menu.target.kind === "node") {
                  const n = menu.target.node;
                  run(() => onAutosizeNode(n));
                }
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5 opacity-75" />
              <span>{t("canvasAutosize")}</span>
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

          {selectedCount <= 1 && onEditTable && menu.target.node.pwTableData && (
            <button
              type="button"
              onClick={() => run(onEditTable)}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Table2 className="h-3.5 w-3.5 opacity-75" />
              <span>{locale === "vi" ? "Chỉnh sửa bảng" : "Edit Table"}</span>
            </button>
          )}

          {selectedCount <= 1 && onEditMetadata && (
            <button
              type="button"
              onClick={() => run(onEditMetadata)}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Database className="h-3.5 w-3.5 opacity-75" />
              <span>{locale === "vi" ? "Dữ liệu & Tags (Ctrl+M)" : "Data & Tags (Ctrl+M)"}</span>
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
          {onCut && (
            <button
              type="button"
              onClick={() => run(onCut)}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Scissors className="h-3.5 w-3.5 opacity-75" />
              <span>{locale === "vi" ? "Cắt (Ctrl+X)" : "Cut (Ctrl+X)"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => run(onDuplicate)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5 opacity-75" />
            <span>{t("canvasDuplicate")}</span>
          </button>
          {(onCopyStyle || (hasCopiedStyle && onPasteStyle)) && (
            <div className="flex gap-1 px-1 py-0.5">
              {onCopyStyle && (
                <button
                  type="button"
                  onClick={() => run(onCopyStyle)}
                  className="flex flex-1 items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-[10.5px] hover:bg-[var(--bg-hover)] cursor-pointer"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <Paintbrush className="h-3 w-3 opacity-75" />
                  <span>{locale === "vi" ? "Chép kiểu" : "Copy Style"}</span>
                </button>
              )}
              {hasCopiedStyle && onPasteStyle && (
                <button
                  type="button"
                  onClick={() => run(onPasteStyle)}
                  className="flex flex-1 items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-[10.5px] hover:bg-[var(--bg-hover)] cursor-pointer"
                  style={{ borderColor: "var(--accent)", color: "var(--accent)" }}
                >
                  <span>{locale === "vi" ? "Dán kiểu" : "Paste Style"}</span>
                </button>
              )}
            </div>
          )}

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
          {selectedCount >= 2 && onGroupLogical && (
            <button
              type="button"
              onClick={() => run(onGroupLogical)}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Group className="h-3.5 w-3.5 opacity-75" />
              <span>{locale === "vi" ? "Nhóm logic (Ctrl+G)" : "Logical Group (Ctrl+G)"}</span>
            </button>
          )}
          {hasLogicalGroup && onUngroupLogical && (
            <button
              type="button"
              onClick={() => run(onUngroupLogical)}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Ungroup className="h-3.5 w-3.5 opacity-75" />
              <span>{locale === "vi" ? "Tách nhóm logic" : "Ungroup Logical"}</span>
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
          {onUpdateEdge && (
            <>
              <div className="flex gap-1 px-1 py-1">
                {(["orthogonal", "bezier", "straight"] as const).map((ps) => {
                  const active =
                    menu.target.kind === "edge" &&
                    (menu.target.edge.pwPathStyle || "bezier") === ps;
                  return (
                    <button
                      key={ps}
                      type="button"
                      onClick={() => {
                        if (menu.target.kind === "edge") {
                          const id = menu.target.edge.id;
                          run(() => onUpdateEdge(id, { pwPathStyle: ps }));
                        }
                      }}
                      className="flex-1 rounded border py-0.5 text-[10px] capitalize cursor-pointer"
                      style={{
                        borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                        backgroundColor: active ? "var(--accent-soft)" : "transparent",
                        color: active ? "var(--accent)" : undefined,
                      }}
                    >
                      {ps === "orthogonal" ? "Ortho" : ps}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => {
                  if (menu.target.kind === "edge") {
                    const ed = menu.target.edge;
                    run(() =>
                      onUpdateEdge(ed.id, {
                        pwLineStyle: ed.pwLineStyle === "dashed" ? "solid" : "dashed",
                      })
                    );
                  }
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <span>{locale === "vi" ? "Nét đứt (Dashed)" : "Toggle Dashed"}</span>
                <span className="text-[10px] opacity-60">
                  {menu.target.edge.pwLineStyle === "dashed" ? "ON" : "OFF"}
                </span>
              </button>
              {(menu.target.edge.pwWaypoints?.length ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (menu.target.kind === "edge") {
                      const id = menu.target.edge.id;
                      run(() => onUpdateEdge(id, { pwWaypoints: [] }));
                    }
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5 opacity-75" />
                  <span>{t("canvasStyleWaypointsClear")}</span>
                </button>
              )}
            </>
          )}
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
