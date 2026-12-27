"use client";

import {
  Type, SquareDashed, ClipboardPaste, Maximize2, CheckSquare, Trash2, Tag, ArrowLeftRight,
  LayoutGrid, Table2, RotateCcw,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { JsonCanvasEdge, JsonCanvasNode } from "@/contracts";
import type { TranslationKey } from "@/lib/i18n/translations";
import { NodeMenu } from "./NodeMenu";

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

const MENU_BTN =
  "flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer";

function BoardContextMenuSection({
  worldX,
  worldY,
  locale,
  t,
  run,
  onAddTextAt,
  onAddGroupAt,
  onAddTableAt,
  onPaste,
  onSelectAll,
  onAutoLayoutGrid,
  onFitView,
  onResetZoom,
}: {
  worldX: number;
  worldY: number;
  locale: string;
  t: (key: TranslationKey) => string;
  run: (fn: () => void) => void;
  onAddTextAt: (pos: { x: number; y: number }) => void;
  onAddGroupAt: (pos: { x: number; y: number }) => void;
  onAddTableAt?: (pos: { x: number; y: number }) => void;
  onPaste: () => void;
  onSelectAll: () => void;
  onAutoLayoutGrid: () => void;
  onFitView: () => void;
  onResetZoom?: () => void;
}) {
  return (
    <>
      <button type="button" onClick={() => run(() => onAddTextAt({ x: worldX, y: worldY }))} className={MENU_BTN}>
        <Type className="h-3.5 w-3.5 opacity-75" />
        <span>{t("canvasAddText")}</span>
      </button>
      <button type="button" onClick={() => run(() => onAddGroupAt({ x: worldX, y: worldY }))} className={MENU_BTN}>
        <SquareDashed className="h-3.5 w-3.5 opacity-75" />
        <span>{t("canvasAddGroup")}</span>
      </button>
      {onAddTableAt && (
        <button type="button" onClick={() => run(() => onAddTableAt({ x: worldX, y: worldY }))} className={MENU_BTN}>
          <Table2 className="h-3.5 w-3.5 opacity-75" />
          <span>{locale === "vi" ? "Chèn bảng" : "Insert Table"}</span>
        </button>
      )}
      <button type="button" onClick={() => run(onPaste)} className={MENU_BTN}>
        <ClipboardPaste className="h-3.5 w-3.5 opacity-75" />
        <span>{t("canvasPaste")}</span>
      </button>
      <div className="my-1 border-t" style={{ borderColor: "var(--border-subtle)" }} />
      <button type="button" onClick={() => run(onSelectAll)} className={MENU_BTN}>
        <CheckSquare className="h-3.5 w-3.5 opacity-75" />
        <span>{t("canvasSelectAll")}</span>
      </button>
      <button type="button" onClick={() => run(onAutoLayoutGrid)} className={MENU_BTN}>
        <LayoutGrid className="h-3.5 w-3.5 opacity-75" />
        <span>{t("canvasLayoutGrid")}</span>
      </button>
      <button type="button" onClick={() => run(onFitView)} className={MENU_BTN}>
        <Maximize2 className="h-3.5 w-3.5 opacity-75" />
        <span>{t("canvasFitView")}</span>
      </button>
      {onResetZoom && (
        <button type="button" onClick={() => run(onResetZoom)} className={MENU_BTN}>
          <RotateCcw className="h-3.5 w-3.5 opacity-75" />
          <span>{locale === "vi" ? "Zoom 100%" : "Reset Zoom 100%"}</span>
        </button>
      )}
    </>
  );
}

function EdgeContextMenuSection({
  edge,
  locale,
  t,
  run,
  onEditEdgeLabel,
  onReverseEdge,
  onUpdateEdge,
  onDelete,
}: {
  edge: JsonCanvasEdge;
  locale: string;
  t: (key: TranslationKey) => string;
  run: (fn: () => void) => void;
  onEditEdgeLabel: (edgeId: string) => void;
  onReverseEdge: (edge: JsonCanvasEdge) => void;
  onUpdateEdge?: (edgeId: string, patch: Partial<JsonCanvasEdge>) => void;
  onDelete: () => void;
}) {
  return (
    <>
      <button type="button" onClick={() => run(() => onEditEdgeLabel(edge.id))} className={MENU_BTN}>
        <Tag className="h-3.5 w-3.5 opacity-75" />
        <span>{t("canvasEdgeLabelPlaceholder")}</span>
      </button>
      <button type="button" onClick={() => run(() => onReverseEdge(edge))} className={MENU_BTN}>
        <ArrowLeftRight className="h-3.5 w-3.5 opacity-75" />
        <span>{t("canvasEdgeReverse")}</span>
      </button>
      {onUpdateEdge && (
        <>
          <div className="flex gap-1 px-1 py-1">
            {(["orthogonal", "bezier", "straight"] as const).map((ps) => {
              const active = (edge.pwPathStyle || "bezier") === ps;
              return (
                <button
                  key={ps}
                  type="button"
                  onClick={() => run(() => onUpdateEdge(edge.id, { pwPathStyle: ps }))}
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
            onClick={() =>
              run(() =>
                onUpdateEdge(edge.id, {
                  pwLineStyle: edge.pwLineStyle === "dashed" ? "solid" : "dashed",
                })
              )
            }
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <span>{locale === "vi" ? "Nét đứt (Dashed)" : "Toggle Dashed"}</span>
            <span className="text-[10px] opacity-60">
              {edge.pwLineStyle === "dashed" ? "ON" : "OFF"}
            </span>
          </button>
          {(edge.pwWaypoints?.length ?? 0) > 0 && (
            <button
              type="button"
              onClick={() => run(() => onUpdateEdge(edge.id, { pwWaypoints: [] }))}
              className={MENU_BTN}
            >
              <RotateCcw className="h-3.5 w-3.5 opacity-75" />
              <span>{t("canvasStyleWaypointsClear")}</span>
            </button>
          )}
        </>
      )}
      <div className="my-1 border-t" style={{ borderColor: "var(--border-subtle)" }} />
      <button
        type="button"
        onClick={() => run(onDelete)}
        className={MENU_BTN}
        style={{ color: "var(--danger)" }}
      >
        <Trash2 className="h-3.5 w-3.5" />
        <span>{t("delete")}</span>
      </button>
    </>
  );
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
        <BoardContextMenuSection
          worldX={menu.worldX}
          worldY={menu.worldY}
          locale={locale}
          t={t}
          run={run}
          onAddTextAt={onAddTextAt}
          onAddGroupAt={onAddGroupAt}
          onAddTableAt={onAddTableAt}
          onPaste={onPaste}
          onSelectAll={onSelectAll}
          onAutoLayoutGrid={onAutoLayoutGrid}
          onFitView={onFitView}
          onResetZoom={onResetZoom}
        />
      )}

      <NodeMenu
        {...{
          menu,
          selectedCount,
          run,
          onEditNode,
          t,
          onAutosizeNode,
          onConvertTextToNote,
          onEditTable,
          locale,
          onEditMetadata,
          onCopy,
          onCut,
          onDuplicate,
          onCopyStyle,
          hasCopiedStyle,
          onPasteStyle,
          onGroupSelection,
          onGroupLogical,
          hasLogicalGroup,
          onUngroupLogical,
          onToggleLock,
          onReorderZ,
          onOpenAi,
          onDelete,
        }}
      />

      {menu.target.kind === "edge" && (
        <EdgeContextMenuSection
          edge={menu.target.edge}
          locale={locale}
          t={t}
          run={run}
          onEditEdgeLabel={onEditEdgeLabel}
          onReverseEdge={onReverseEdge}
          onUpdateEdge={onUpdateEdge}
          onDelete={onDelete}
        />
      )}
    </div>
  );
}
