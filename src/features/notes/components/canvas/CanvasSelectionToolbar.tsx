"use client";

import { useState } from "react";
import {
  Palette,
  Trash2,
  Copy,
  Lock,
  Unlock,
  Minimize2,
  Maximize2,
  ExternalLink,
  FilePlus2,
  FileOutput,
  Pencil,
  Sparkles,
  AlignLeft,
  AlignCenterHorizontal,
  AlignRight,
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignVerticalSpaceAround,
  StretchHorizontal,
  Group,
  ArrowUpToLine,
  ArrowDownToLine,
  ArrowRight,
  ArrowLeftRight,
  Minus,
  ArrowLeftRight as ReverseIcon,
  Spline,
  Slash,
  CornerDownRight,
  Tag,
  Scan,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type {
  CanvasEdgeLineStyle,
  CanvasEdgePathStyle,
  JsonCanvasEdge,
  JsonCanvasNode,
  NoteItem,
} from "@/contracts";
import { CANVAS_COLOR_PRESETS } from "./canvas-colors";
import {
  computeNodesBounds,
  getNodeAnchorPoint,
  worldToScreen,
  type CanvasCamera,
} from "./canvas-geometry";
import { pickAutoSides } from "./canvas-colors";
import type { AlignMode } from "./canvas-layout";

interface CanvasSelectionToolbarProps {
  nodes: JsonCanvasNode[];
  edges: JsonCanvasEdge[];
  selectedNodeIds: Set<string>;
  selectedEdgeId: string | null;
  cam: CanvasCamera;
  boardSize: { width: number; height: number };
  noteMap: Map<string, NoteItem>;
  onColorNodes: (color: string | undefined) => void;
  onStartEditNode: (nodeId: string) => void;
  onConvertTextToNote: (node: JsonCanvasNode) => void;
  onDetachNoteToText: (node: JsonCanvasNode) => void;
  onToggleCollapse: (node: JsonCanvasNode) => void;
  onToggleLock: () => void;
  onDuplicate: () => void;
  onGroupSelection: () => void;
  onFitGroup: (groupId: string) => void;
  onReorderZ: (dir: "front" | "back") => void;
  onAlign: (mode: AlignMode) => void;
  onDistribute: (axis: "horizontal" | "vertical") => void;
  onMatchWidth: () => void;
  onOpenNote?: (note: NoteItem) => void;
  onOpenDocument?: (docId: string, unitIndex?: number) => void;
  onUpdateEdge: (edgeId: string, patch: Partial<JsonCanvasEdge>) => void;
  onEditEdgeLabel: (edgeId: string) => void;
  onOpenAi: () => void;
  onDelete: () => void;
}

export function CanvasSelectionToolbar({
  nodes,
  edges,
  selectedNodeIds,
  selectedEdgeId,
  cam,
  boardSize,
  noteMap,
  onColorNodes,
  onStartEditNode,
  onConvertTextToNote,
  onDetachNoteToText,
  onToggleCollapse,
  onToggleLock,
  onDuplicate,
  onGroupSelection,
  onFitGroup,
  onReorderZ,
  onAlign,
  onDistribute,
  onMatchWidth,
  onOpenNote,
  onOpenDocument,
  onUpdateEdge,
  onEditEdgeLabel,
  onOpenAi,
  onDelete,
}: CanvasSelectionToolbarProps) {
  const { t } = useApp();
  const [subMenu, setSubMenu] = useState<"color" | "align" | null>(null);

  const selectedNodes = nodes.filter((n) => selectedNodeIds.has(n.id));
  const selectedEdge = selectedEdgeId
    ? edges.find((e) => e.id === selectedEdgeId) ?? null
    : null;

  if (selectedNodes.length === 0 && !selectedEdge) return null;

  // Compute screen anchor above selection
  let anchorScreenX = boardSize.width / 2;
  let anchorScreenY = 64;

  if (selectedNodes.length > 0) {
    const b = computeNodesBounds(selectedNodes);
    if (b) {
      const topCenter = worldToScreen(b.x + b.width / 2, b.y, cam);
      anchorScreenX = topCenter.x;
      anchorScreenY = topCenter.y - 50;
    }
  } else if (selectedEdge) {
    const from = nodes.find((n) => n.id === selectedEdge.fromNode);
    const to = nodes.find((n) => n.id === selectedEdge.toNode);
    if (from && to) {
      const auto = pickAutoSides(from, to);
      const p1 = getNodeAnchorPoint(from, selectedEdge.fromSide || auto.fromSide);
      const p2 = getNodeAnchorPoint(to, selectedEdge.toSide || auto.toSide);
      const mid = worldToScreen((p1.x + p2.x) / 2, (p1.y + p2.y) / 2, cam);
      anchorScreenX = mid.x;
      anchorScreenY = mid.y - 54;
    }
  }

  const clampedX = Math.max(190, Math.min(boardSize.width - 190, anchorScreenX));
  const clampedY = Math.max(58, Math.min(boardSize.height - 96, anchorScreenY));

  const renderColorPopover = (onPick: (color: string | undefined) => void) => (
    <div
      className="absolute left-1/2 top-full mt-1.5 -translate-x-1/2 flex items-center gap-1.5 rounded-xl border p-1.5 shadow-xl"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
      }}
    >
      <button
        type="button"
        onClick={() => {
          onPick(undefined);
          setSubMenu(null);
        }}
        className="h-4 w-4 rounded-full border cursor-pointer hover:scale-110 transition-transform"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-strong)",
        }}
        title="Default"
      />
      {Object.entries(CANVAS_COLOR_PRESETS).map(([code, meta]) => (
        <button
          key={code}
          type="button"
          onClick={() => {
            onPick(code);
            setSubMenu(null);
          }}
          className="h-4 w-4 rounded-full cursor-pointer hover:scale-110 transition-transform"
          style={{ backgroundColor: meta.border }}
          title={meta.label}
        />
      ))}
    </div>
  );

  // EDGE TOOLBAR
  if (selectedEdge) {
    const pathStyle: CanvasEdgePathStyle =
      selectedEdge.pwPathStyle || "bezier";
    const lineStyle: CanvasEdgeLineStyle = selectedEdge.pwLineStyle || "solid";
    const arrowMode =
      selectedEdge.fromEnd === "arrow" && selectedEdge.toEnd !== "none"
        ? "both"
        : selectedEdge.toEnd === "none" && selectedEdge.fromEnd !== "arrow"
          ? "none"
          : "one";

    return (
      <div
        onPointerDown={(e) => e.stopPropagation()}
        style={{
          left: clampedX,
          top: clampedY,
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
        className="absolute z-30 -translate-x-1/2 flex items-center gap-0.5 rounded-xl border px-1.5 py-1 shadow-xl"
      >
        <div className="relative">
          <button
            type="button"
            onClick={() => setSubMenu(subMenu === "color" ? null : "color")}
            className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
            title="Color"
          >
            <Palette className="h-3.5 w-3.5" />
          </button>
          {subMenu === "color" &&
            renderColorPopover((color) =>
              onUpdateEdge(selectedEdge.id, { color })
            )}
        </div>

        <button
          type="button"
          onClick={() => onEditEdgeLabel(selectedEdge.id)}
          className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          title={t("canvasEdgeLabelPlaceholder")}
        >
          <Tag className="h-3.5 w-3.5" />
        </button>

        <div className="mx-0.5 h-4 w-px bg-[var(--border-subtle)]" />

        {/* Arrow mode */}
        <button
          type="button"
          onClick={() =>
            onUpdateEdge(selectedEdge.id, { fromEnd: "none", toEnd: "arrow" })
          }
          className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          style={
            arrowMode === "one"
              ? { backgroundColor: "var(--accent-soft)", color: "var(--accent)" }
              : undefined
          }
          title={t("canvasEdgeArrowOne")}
        >
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() =>
            onUpdateEdge(selectedEdge.id, { fromEnd: "arrow", toEnd: "arrow" })
          }
          className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          style={
            arrowMode === "both"
              ? { backgroundColor: "var(--accent-soft)", color: "var(--accent)" }
              : undefined
          }
          title={t("canvasEdgeArrowBoth")}
        >
          <ArrowLeftRight className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() =>
            onUpdateEdge(selectedEdge.id, { fromEnd: "none", toEnd: "none" })
          }
          className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          style={
            arrowMode === "none"
              ? { backgroundColor: "var(--accent-soft)", color: "var(--accent)" }
              : undefined
          }
          title={t("canvasEdgeArrowNone")}
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() =>
            onUpdateEdge(selectedEdge.id, {
              fromNode: selectedEdge.toNode,
              fromSide: selectedEdge.toSide,
              toNode: selectedEdge.fromNode,
              toSide: selectedEdge.fromSide,
            })
          }
          className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          title={t("canvasEdgeReverse")}
        >
          <ReverseIcon className="h-3.5 w-3.5 rotate-90" />
        </button>

        <div className="mx-0.5 h-4 w-px bg-[var(--border-subtle)]" />

        {/* Path style */}
        {(
          [
            ["bezier", Spline, t("canvasEdgePathBezier")],
            ["straight", Slash, t("canvasEdgePathStraight")],
            ["orthogonal", CornerDownRight, t("canvasEdgePathOrthogonal")],
          ] as const
        ).map(([mode, Icon, label]) => (
          <button
            key={mode}
            type="button"
            onClick={() => onUpdateEdge(selectedEdge.id, { pwPathStyle: mode })}
            className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
            style={
              pathStyle === mode
                ? {
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }
                : undefined
            }
            title={label}
          >
            <Icon className="h-3.5 w-3.5" />
          </button>
        ))}

        {/* Line dash toggle */}
        <button
          type="button"
          onClick={() => {
            const next: CanvasEdgeLineStyle =
              lineStyle === "solid"
                ? "dashed"
                : lineStyle === "dashed"
                  ? "dotted"
                  : "solid";
            onUpdateEdge(selectedEdge.id, { pwLineStyle: next });
          }}
          className="rounded-lg px-1.5 py-1 text-[10px] font-semibold hover:bg-[var(--bg-hover)] cursor-pointer"
          title={
            lineStyle === "solid"
              ? t("canvasEdgeLineSolid")
              : lineStyle === "dashed"
                ? t("canvasEdgeLineDashed")
                : t("canvasEdgeLineDotted")
          }
        >
          {lineStyle === "solid" ? "—" : lineStyle === "dashed" ? "- -" : "···"}
        </button>

        <div className="mx-0.5 h-4 w-px bg-[var(--border-subtle)]" />

        <button
          type="button"
          onClick={onDelete}
          className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{ color: "var(--danger)" }}
          title={t("delete")}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  // NODE(S) TOOLBAR
  const single = selectedNodes.length === 1 ? selectedNodes[0] : null;
  const anyLocked = selectedNodes.some((n) => n.pwLocked);
  const linkedNote =
    single?.type === "file" && single.pwNoteId
      ? noteMap.get(single.pwNoteId) ?? null
      : null;

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        left: clampedX,
        top: clampedY,
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
      }}
      className="absolute z-30 -translate-x-1/2 flex items-center gap-0.5 rounded-xl border px-1.5 py-1 shadow-xl"
    >
      {selectedNodes.length > 1 && (
        <span
          className="px-1.5 text-[10px] font-bold"
          style={{ color: "var(--accent)" }}
        >
          {selectedNodes.length} {t("canvasSelectedCount")}
        </span>
      )}

      {/* Color Picker */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setSubMenu(subMenu === "color" ? null : "color")}
          className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          title="Color"
        >
          <Palette className="h-3.5 w-3.5" />
        </button>
        {subMenu === "color" && renderColorPopover(onColorNodes)}
      </div>

      {/* Single node specific actions */}
      {single && (single.type === "text" || (single.type === "file" && linkedNote)) && (
        <button
          type="button"
          onClick={() => onStartEditNode(single.id)}
          className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          title={t("canvasEditCard")}
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
      )}

      {single && single.type === "text" && (
        <button
          type="button"
          onClick={() => onConvertTextToNote(single)}
          className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          title={t("canvasConvertToVaultNote")}
        >
          <FilePlus2 className="h-3.5 w-3.5" />
        </button>
      )}

      {single && single.type === "file" && linkedNote && (
        <>
          <button
            type="button"
            onClick={() => onDetachNoteToText(single)}
            className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
            title={t("canvasConvertToTextCard")}
          >
            <FileOutput className="h-3.5 w-3.5" />
          </button>
          {onOpenNote && (
            <button
              type="button"
              onClick={() => onOpenNote(linkedNote)}
              className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
              title={t("canvasOpenNoteTab")}
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
          )}
        </>
      )}

      {single && single.pwDocId && onOpenDocument && (
        <button
          type="button"
          onClick={() => onOpenDocument(single.pwDocId!, single.pwUnitIndex)}
          className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          title={t("canvasOpenDocReader")}
        >
          <ExternalLink className="h-3.5 w-3.5" />
        </button>
      )}

      {single && single.type !== "group" && (
        <button
          type="button"
          onClick={() => onToggleCollapse(single)}
          className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          title={single.pwCollapsed ? t("canvasExpand") : t("canvasCollapse")}
        >
          {single.pwCollapsed ? (
            <Maximize2 className="h-3.5 w-3.5" />
          ) : (
            <Minimize2 className="h-3.5 w-3.5" />
          )}
        </button>
      )}

      {single && single.type === "group" && (
        <button
          type="button"
          onClick={() => onFitGroup(single.id)}
          className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          title={t("canvasFitGroup")}
        >
          <Scan className="h-3.5 w-3.5" />
        </button>
      )}

      {/* Multi-select Align & Group */}
      {selectedNodes.length >= 2 && (
        <>
          <div className="relative">
            <button
              type="button"
              onClick={() => setSubMenu(subMenu === "align" ? null : "align")}
              className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
              title={t("canvasAlignLeft")}
            >
              <AlignLeft className="h-3.5 w-3.5" />
            </button>
            {subMenu === "align" && (
              <div
                className="absolute left-1/2 top-full mt-1.5 -translate-x-1/2 flex items-center gap-0.5 rounded-xl border p-1 shadow-xl"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-strong)",
                }}
              >
                {(
                  [
                    ["left", AlignLeft, t("canvasAlignLeft")],
                    ["center-h", AlignCenterHorizontal, t("canvasAlignCenterH")],
                    ["right", AlignRight, t("canvasAlignRight")],
                    ["top", AlignStartVertical, t("canvasAlignTop")],
                    ["center-v", AlignCenterVertical, t("canvasAlignCenterV")],
                    ["bottom", AlignEndVertical, t("canvasAlignBottom")],
                  ] as const
                ).map(([mode, Icon, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      onAlign(mode);
                      setSubMenu(null);
                    }}
                    className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
                    title={label}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                ))}
                <div className="mx-0.5 h-4 w-px bg-[var(--border-subtle)]" />
                <button
                  type="button"
                  onClick={() => {
                    onMatchWidth();
                    setSubMenu(null);
                  }}
                  className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
                  title={t("canvasMatchWidth")}
                >
                  <StretchHorizontal className="h-3.5 w-3.5" />
                </button>
                {selectedNodes.length >= 3 && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onDistribute("horizontal");
                        setSubMenu(null);
                      }}
                      className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
                      title={t("canvasDistributeH")}
                    >
                      <AlignHorizontalSpaceAround className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDistribute("vertical");
                        setSubMenu(null);
                      }}
                      className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
                      title={t("canvasDistributeV")}
                    >
                      <AlignVerticalSpaceAround className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onGroupSelection}
            className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
            title={t("canvasGroupSelected")}
          >
            <Group className="h-3.5 w-3.5" />
          </button>
        </>
      )}

      {/* Lock, Z-order, Duplicate */}
      <button
        type="button"
        onClick={onToggleLock}
        className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
        title={anyLocked ? t("canvasUnlock") : t("canvasLock")}
      >
        {anyLocked ? (
          <Unlock className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
        ) : (
          <Lock className="h-3.5 w-3.5" />
        )}
      </button>

      {single && single.type !== "group" && (
        <>
          <button
            type="button"
            onClick={() => onReorderZ("front")}
            className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
            title={t("canvasBringFront")}
          >
            <ArrowUpToLine className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onReorderZ("back")}
            className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
            title={t("canvasSendBack")}
          >
            <ArrowDownToLine className="h-3.5 w-3.5" />
          </button>
        </>
      )}

      <button
        type="button"
        onClick={onDuplicate}
        className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
        title={t("canvasDuplicate")}
      >
        <Copy className="h-3.5 w-3.5" />
      </button>

      <div className="mx-0.5 h-4 w-px bg-[var(--border-subtle)]" />

      {/* AI Action Button */}
      <button
        type="button"
        onClick={onOpenAi}
        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer hover:opacity-90"
        style={{
          backgroundColor: "var(--accent-soft)",
          color: "var(--accent)",
        }}
        title={t("canvasAiMenu")}
      >
        <Sparkles className="h-3.5 w-3.5" />
        <span>AI</span>
      </button>

      <button
        type="button"
        onClick={onDelete}
        className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
        style={{ color: "var(--danger)" }}
        title={t("delete")}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
