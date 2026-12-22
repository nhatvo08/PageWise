"use client";

import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type {
  CanvasShapeType,
  HighlightItem,
  JsonCanvasEdge,
  JsonCanvasNode,
  JsonCanvasSide,
  NoteItem,
} from "@/contracts";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import {
  findShapeDropTarget,
  replaceNodeShapeInData,
  splitEdgeWithNewShape,
  type DropHitTarget,
} from "./canvas-drop-helpers";
import { buildStrokeSvgPath } from "./canvas-freehand";
import { makeCanvasId } from "./canvas-prefs";
import { resolveShapeDefinition } from "@/core/shapes";
import { getEffectiveNodeHeight } from "./canvas-geometry";
import { getShapeMeta } from "./canvas-shape-catalog";
import { buildCustomStencilSnapshot } from "./shapes/stencil-renderer";
import { cullNodesToViewport, getPanViewport, getZoomLod } from "./canvas-viewport";
import { getCollapsedHiddenNodeIds } from "./engine/container";
import { isHiddenByTags } from "./engine/tags";
import { CanvasEdgesLayer } from "./CanvasEdgesLayer";
import { useEdgeHandlers } from "./useEdgeHandlers";
import { CanvasGuidesWorldLayer } from "./CanvasGuidesOverlay";
import { CanvasMultiSelectOverlay } from "./CanvasMultiSelectOverlay";
import { CanvasStageCard, useStageEvents } from "./CanvasStageCard";
import {
  CanvasQuickConnectPopover,
  type QuickConnectState,
} from "./CanvasQuickConnectPopover";
import {
  CanvasManualGuidesWorld,
  CanvasPageViewOverlay,
  CanvasRulersBar,
} from "./CanvasRulersOverlay";
import type { CanvasContextMenuState } from "./CanvasContextMenu";
import type { CanvasController } from "./useCanvasController";
import { useCanvasStageGestures } from "./useCanvasStageGestures";

interface CanvasStageProps {
  boardRef: React.RefObject<HTMLDivElement | null>;
  ctrl: CanvasController;
  noteMap: Map<string, NoteItem>;
  documents: VaultDocSummary[];
  highlightMap: Map<string, HighlightItem>;
  searchMatchIds: Set<string>;
  activeSearchNodeId: string | null;
  onSaveLinkedNote: (noteId: string, content: string) => void;
  onUploadImageFile: (file: File, pos: { x: number; y: number }) => void;
  onOpenNote: (note: NoteItem) => void;
  onOpenNoteById?: (noteId: string) => void;
  onOpenNoteByTitle?: (title: string) => void;
  onJumpToPage?: (pageId: string) => void;
  onOpenTableEditor?: (nodeId: string) => void;
  onOpenDocument: (docId: string, unitIndex?: number) => void;
  onOpenContextMenu: (state: CanvasContextMenuState | null) => void;
  children?: React.ReactNode;
}

export function CanvasStage({
  boardRef,
  ctrl,
  noteMap,
  documents,
  highlightMap,
  searchMatchIds,
  activeSearchNodeId,
  onSaveLinkedNote,
  onUploadImageFile,
  onOpenNote,
  onOpenNoteById,
  onOpenNoteByTitle,
  onJumpToPage,
  onOpenTableEditor,
  onOpenDocument,
  onOpenContextMenu,
  children,
}: CanvasStageProps) {
  const { t, locale, theme } = useApp();
  const isDarkTheme = theme === "dark";

  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r && r.width > 0 && r.height > 0) {
        ctrl.setBoardSize({ width: r.width, height: r.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardRef]);

  const g = useCanvasStageGestures({ boardRef, ctrl });
  const [dropTarget, setDropTarget] = useState<DropHitTarget | null>(null);
  const [quickConnect, setQuickConnect] = useState<QuickConnectState | null>(null);

  const selectedNodes = useMemo(
    () => ctrl.data.nodes.filter((n) => ctrl.selectedNodeIds.has(n.id)),
    [ctrl.data.nodes, ctrl.selectedNodeIds]
  );

  const handleQuickConnectShape = (
    source: JsonCanvasNode,
    side: JsonCanvasSide,
    shape: CanvasShapeType
  ) => {
    const meta = getShapeMeta(shape);
    const w = meta?.defaultW ?? 180;
    const h = meta?.defaultH ?? 100;
    const gap = 80;
    const x =
      side === "right"
        ? source.x + source.width + gap
        : side === "left"
          ? source.x - w - gap
          : source.x + (source.width - w) / 2;
    const srcH = getEffectiveNodeHeight(source);
    const y =
      side === "bottom"
        ? source.y + srcH + gap
        : side === "top"
          ? source.y - h - gap
          : source.y + (srcH - h) / 2;
    const newNode: JsonCanvasNode = {
      id: makeCanvasId("node"),
      type: "text",
      x: Math.round(x),
      y: Math.round(y),
      width: w,
      height: h,
      text: meta?.defaultText ?? "",
      pwShape: shape,
      pwKind: "shape",
      pwLayerId: source.pwLayerId || ctrl.activeLayerId,
      pwCustomStencil: buildCustomStencilSnapshot(resolveShapeDefinition(shape)),
      pwStyle: meta?.defaultStyle ? { ...meta.defaultStyle } : undefined,
      pwTableRows: meta?.defaultTableRows ? [...meta.defaultTableRows] : undefined,
    };
    const opp: Record<JsonCanvasSide, JsonCanvasSide> = {
      top: "bottom",
      bottom: "top",
      left: "right",
      right: "left",
    };
    const newEdge: JsonCanvasEdge = {
      id: makeCanvasId("edge"),
      fromNode: source.id,
      fromSide: side,
      pwFromPort: { side, offset: 0.5 },
      toNode: newNode.id,
      toSide: opp[side],
      pwToPort: { side: opp[side], offset: 0.5 },
      toEnd: "arrow",
      pwPathStyle: ctrl.data.pwDiagram?.defaultEdgeStyle ?? "orthogonal",
      pwRounded: true,
    };
    ctrl.mutateData((prev) => ({
      ...prev,
      nodes: [...prev.nodes, newNode],
      edges: [...prev.edges, newEdge],
    }));
    ctrl.setSelectedNodeIds(new Set([newNode.id]));
    ctrl.setSelectedEdgeId(null);
    ctrl.setEditingNodeId(newNode.id);
  };

  const events = useStageEvents({
    ctrl, g, boardRef, setQuickConnect, onOpenTableEditor, onSaveLinkedNote, onOpenContextMenu,
    onOpenNote, onOpenNoteById, onOpenNoteByTitle, onJumpToPage, onOpenDocument,
  });
  const edgeHandlers = useEdgeHandlers(events);
  const { x, y, width, height } = getPanViewport(ctrl.cam, ctrl.boardSize);
  const viewportRect = useMemo(() => ({ x, y, width, height }), [x, y, width, height]);
  const lod = useMemo(() => getZoomLod(ctrl.cam.zoom), [ctrl.cam.zoom]);

  const hiddenTags = useMemo(
    () => new Set(ctrl.data.pwHiddenTags ?? []),
    [ctrl.data.pwHiddenTags]
  );
  const collapsedHidden = useMemo(
    () => getCollapsedHiddenNodeIds(ctrl.data.nodes),
    [ctrl.data.nodes]
  );
  const hiddenNodeIds = useMemo(() => {
    if (collapsedHidden.size === 0 && hiddenTags.size === 0) return undefined;
    const set = new Set<string>(collapsedHidden);
    if (hiddenTags.size > 0) {
      for (const n of ctrl.data.nodes) {
        if (isHiddenByTags(n, hiddenTags)) set.add(n.id);
      }
    }
    return set;
  }, [collapsedHidden, hiddenTags, ctrl.data.nodes]);

  const activePageTitle = useMemo(
    () => ctrl.pages.find((p) => p.id === ctrl.activePageId)?.title || "Page 1",
    [ctrl.pages, ctrl.activePageId]
  );
  const activeLayerObj = useMemo(
    () => ctrl.layers.find((l) => l.id === ctrl.activeLayerId),
    [ctrl.layers, ctrl.activeLayerId]
  );

  const visibleNodes = useMemo(() => {
    const keepIds = new Set<string>(ctrl.selectedNodeIds);
    if (ctrl.editingNodeId) keepIds.add(ctrl.editingNodeId);
    if (activeSearchNodeId) keepIds.add(activeSearchNodeId);
    const culled = cullNodesToViewport(ctrl.data.nodes, viewportRect, {
      keepIds,
      hiddenLayerIds: ctrl.layerLookup.hiddenLayerIds,
    });
    if (!hiddenNodeIds || hiddenNodeIds.size === 0) return culled;
    return culled.filter((n) => !hiddenNodeIds.has(n.id));
  }, [
    ctrl.data.nodes,
    ctrl.selectedNodeIds,
    ctrl.editingNodeId,
    activeSearchNodeId,
    viewportRect,
    ctrl.layerLookup.hiddenLayerIds,
    hiddenNodeIds,
  ]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.types.includes("application/x-pw-shape")) {
      const pos = g.clientToWorld(e.clientX, e.clientY);
      const hit = findShapeDropTarget(ctrl.data, pos.x, pos.y, {
        hiddenLayerIds: ctrl.layerLookup.hiddenLayerIds,
        lockedLayerIds: ctrl.layerLookup.lockedLayerIds,
        hiddenNodeIds,
      });
      setDropTarget((prev) =>
        prev?.kind === hit?.kind && prev?.id === hit?.id ? prev : hit
      );
    } else if (dropTarget) {
      setDropTarget(null);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDropTarget(null);
    const pos = g.clientToWorld(e.clientX, e.clientY);

    const shapeType = e.dataTransfer.getData("application/x-pw-shape") as CanvasShapeType;
    if (shapeType) {
      ctrl.setActiveShape(shapeType);
      const hit = findShapeDropTarget(ctrl.data, pos.x, pos.y, {
        hiddenLayerIds: ctrl.layerLookup.hiddenLayerIds,
        lockedLayerIds: ctrl.layerLookup.lockedLayerIds,
        hiddenNodeIds,
      });
      if (hit?.kind === "node") {
        ctrl.mutateData((prev) => replaceNodeShapeInData(prev, hit.id, shapeType));
        ctrl.setSelectedNodeIds(new Set([hit.id]));
        ctrl.setSelectedEdgeId(null);
        return;
      }
      if (hit?.kind === "edge") {
        let createdId: string | null = null;
        ctrl.mutateData((prev) => {
          const res = splitEdgeWithNewShape(
            prev,
            hit.id,
            shapeType,
            pos,
            ctrl.activeLayerId
          );
          if (!res) return prev;
          createdId = res.newNodeId;
          return res.data;
        });
        if (createdId) {
          ctrl.setSelectedNodeIds(new Set([createdId]));
          ctrl.setSelectedEdgeId(null);
        }
        return;
      }
      ctrl.addShapeNodeAt(shapeType, pos);
      return;
    }

    const noteId = e.dataTransfer.getData("application/x-pw-note");
    if (noteId) {
      const n = noteMap.get(noteId);
      if (n) ctrl.addNoteNodeAt(n, pos);
      return;
    }

    const docId = e.dataTransfer.getData("application/x-pw-doc");
    if (docId) {
      const doc = documents.find((d) => d.id === docId);
      if (doc) ctrl.addDocNodeAt(doc, pos);
      return;
    }

    const hlId = e.dataTransfer.getData("application/x-pw-highlight");
    if (hlId) {
      const hl = highlightMap.get(hlId);
      if (hl) ctrl.addHighlightNodeAt(hl, pos);
      return;
    }

    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) {
      onUploadImageFile(file, pos);
      return;
    }

    const text = e.dataTransfer.getData("text/plain")?.trim();
    if (text) {
      if (/^https?:\/\/\S+$/i.test(text)) {
        ctrl.addLinkNodeAt(text, pos);
      } else {
        ctrl.addTextNodeAt(pos, text);
      }
    }
  };

  const diagram = ctrl.data.pwDiagram;
  const gridStyle = diagram?.gridStyle ?? "dot";
  const gridSizePx = (diagram?.gridSize ?? 20) * ctrl.cam.zoom;
  const gridLineColor = diagram?.gridColor || "var(--border-subtle)";
  const gridDotColor = diagram?.gridColor || "var(--border-strong)";
  const gridBgImage =
    gridStyle === "none"
      ? "none"
      : gridStyle === "line"
        ? `linear-gradient(to right, ${gridLineColor} 1px, transparent 1px), linear-gradient(to bottom, ${gridLineColor} 1px, transparent 1px)`
        : `radial-gradient(circle, ${gridDotColor} 1px, transparent 1px)`;

  const cursorClass =
    ctrl.effectiveToolMode === "pan"
      ? g.isPanning
        ? "cursor-grabbing"
        : "cursor-grab"
      : ctrl.effectiveToolMode === "pen" ||
          ctrl.effectiveToolMode === "line" ||
          ctrl.effectiveToolMode === "shape"
        ? "cursor-crosshair"
        : "cursor-default";

  return (
    <div
      ref={boardRef}
      data-canvas-board=""
      onPointerDown={(e) => {
        onOpenContextMenu(null);
        setQuickConnect(null);
        g.startBoardPointerDown(e);
      }}
      onDoubleClick={(e) => {
        if (ctrl.effectiveToolMode !== "select") return;
        if (e.target !== e.currentTarget) return;
        ctrl.addTextNodeAt(g.clientToWorld(e.clientX, e.clientY));
      }}
      onContextMenu={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        const rect = boardRef.current?.getBoundingClientRect();
        const wp = g.clientToWorld(e.clientX, e.clientY);
        onOpenContextMenu({
          screenX: e.clientX - (rect?.left ?? 0),
          screenY: e.clientY - (rect?.top ?? 0),
          worldX: wp.x,
          worldY: wp.y,
          target: { kind: "board" },
        });
      }}
      onDragOver={handleDragOver}
      onDragLeave={() => setDropTarget(null)}
      onDrop={handleDrop}
      className={`relative flex-1 overflow-hidden select-none ${cursorClass}`}
      style={{
        backgroundColor: diagram?.backgroundColor || "var(--bg-primary)",
        backgroundImage: gridBgImage,
        backgroundSize: `${gridSizePx}px ${gridSizePx}px`,
        backgroundPosition: `${ctrl.cam.x}px ${ctrl.cam.y}px`,
      }}
    >
      {/* Interactive Rulers */}
      <CanvasRulersBar
        visible={Boolean(diagram?.showRulers)}
        cam={ctrl.cam}
        boardSize={ctrl.boardSize}
        onAddGuide={ctrl.addManualGuide}
      />

      {/* World Coordinate Layer */}
      <div
        className="pointer-events-none absolute left-0 top-0 origin-top-left"
        style={{
          transform: `translate3d(${ctrl.cam.x}px, ${ctrl.cam.y}px, 0) scale(${ctrl.cam.zoom})`,
        }}
      >
        <CanvasPageViewOverlay diagram={diagram} />

        <CanvasManualGuidesWorld
          guides={ctrl.data.pwGuides}
          onRemoveGuide={ctrl.removeManualGuide}
        />

        <CanvasEdgesLayer
          nodes={ctrl.data.nodes}
          edges={ctrl.data.edges}
          viewport={viewportRect}
          hiddenLayerIds={ctrl.layerLookup.hiddenLayerIds}
          hiddenNodeIds={hiddenNodeIds}
          hiddenTags={hiddenTags}
          selectedEdgeId={ctrl.selectedEdgeId}
          editingEdgeId={ctrl.editingEdgeId}
          defaultJumpStyle={ctrl.data.pwDiagram?.lineJumps ?? "none"}
          draftConnection={g.draftConn}
          {...edgeHandlers}
        />

        {/* Nodes */}
        <div className="pointer-events-auto">
          {visibleNodes.map((node) => {
            const linked = node.pwNoteId ? noteMap.get(node.pwNoteId) : null;
            const selected = ctrl.selectedNodeIds.has(node.id);
            const layerInfo = ctrl.layerLookup.layerById.get(
              node.pwLayerId || "layer_default"
            );
            return (
              <CanvasStageCard
                key={node.id}
                node={node}
                linkedNote={linked}
                pageTitle={activePageTitle}
                canvasTitle={ctrl.title}
                selected={selected}
                showParamHandles={selected && ctrl.selectedNodeIds.size === 1}
                isEditing={ctrl.editingNodeId === node.id}
                isConnecting={Boolean(g.draftConn)}
                isDropReplaceTarget={dropTarget?.kind === "node" && dropTarget.id === node.id}
                activeHoverPort={
                  g.draftConn?.hoverTarget?.nodeId === node.id &&
                  g.draftConn.hoverTarget.mode === "port"
                    ? {
                        side: g.draftConn.hoverTarget.side,
                        offset: g.draftConn.hoverTarget.offset,
                        rowIndex: g.draftConn.hoverTarget.rowIndex,
                      }
                    : null
                }
                isSearchMatch={searchMatchIds.has(node.id)}
                isSearchActive={activeSearchNodeId === node.id}
                toolMode={ctrl.effectiveToolMode}
                showQuickCloneArrows={diagram?.showConnectionArrows !== false}
                showConnectionPoints={diagram?.showConnectionPoints !== false}
                adaptiveColors={Boolean(
                  diagram?.adaptiveColors ?? ctrl.data.pwAdaptiveColors
                )}
                isDarkTheme={isDarkTheme}
                lod={lod}
                layerOrder={layerInfo?.order ?? 0}
                layerOpacity={layerInfo?.opacity ?? 1}
                layerLocked={Boolean(layerInfo?.locked)}
                events={events}
                hasTableEditor={Boolean(onOpenTableEditor)}
              />
            );
          })}
        </div>

        {/* Live Draw Preview (always on top: zIndex 99995) */}
        {g.drawPreview && g.drawPreview.points.length >= 2 && (
          <svg
            className="pointer-events-none absolute inset-0 overflow-visible"
            style={{ width: 1, height: 1, zIndex: 99995 }}
          >
            {g.drawPreview.kind === "shape" ? (
              <rect
                x={Math.min(g.drawPreview.points[0].x, g.drawPreview.points[1].x)}
                y={Math.min(g.drawPreview.points[0].y, g.drawPreview.points[1].y)}
                width={Math.abs(g.drawPreview.points[1].x - g.drawPreview.points[0].x)}
                height={Math.abs(g.drawPreview.points[1].y - g.drawPreview.points[0].y)}
                rx={8}
                fill="var(--accent-soft)"
                stroke="var(--accent)"
                strokeWidth={2}
                strokeDasharray="6 4"
              />
            ) : (
              <path
                d={buildStrokeSvgPath(
                  g.drawPreview.points,
                  g.drawPreview.kind === "pen"
                )}
                fill="none"
                stroke="var(--accent)"
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
          </svg>
        )}

        <CanvasMultiSelectOverlay
          selectedNodes={selectedNodes}
          lockedLayerIds={ctrl.layerLookup.lockedLayerIds}
          onStartGroupResize={g.startGroupResize}
          onStartGroupRotate={g.startGroupRotate}
        />

        <CanvasGuidesWorldLayer
          guides={g.snapGuides}
          marquee={g.marqueeRect}
          zoom={ctrl.cam.zoom}
        />
      </div>

      {/* Active Layer Locked / Hidden Notice */}
      {activeLayerObj && (!activeLayerObj.visible || activeLayerObj.locked) && (
        <div
          className="pointer-events-none absolute left-3 top-3 z-30 rounded-full border px-2.5 py-1 text-[10.5px] font-semibold shadow-sm"
          style={{
            backgroundColor: "color-mix(in srgb, var(--bg-elevated) 92%, transparent)",
            borderColor: activeLayerObj.locked ? "#f59e0b" : "var(--border-strong)",
            color: activeLayerObj.locked ? "#f59e0b" : "var(--text-muted)",
          }}
        >
          {activeLayerObj.locked
            ? locale === "vi"
              ? `Lớp "${activeLayerObj.name}" đang bị khóa`
              : `Layer "${activeLayerObj.name}" is locked`
            : locale === "vi"
              ? `Lớp "${activeLayerObj.name}" đang bị ẩn`
              : `Layer "${activeLayerObj.name}" is hidden`}
        </div>
      )}

      {/* Edge drop-to-split hint badge */}
      {dropTarget?.kind === "edge" && (
        <div
          className="pointer-events-none absolute left-1/2 top-4 z-40 -translate-x-1/2 rounded-full border px-3 py-1 text-[11px] font-semibold shadow-lg"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "#10b981",
            color: "#10b981",
          }}
        >
          {t("canvasSplitEdge")}
        </div>
      )}

      {/* Node drop-to-replace hint badge */}
      {dropTarget?.kind === "node" && (
        <div
          className="pointer-events-none absolute left-1/2 top-4 z-40 -translate-x-1/2 rounded-full border px-3 py-1 text-[11px] font-semibold shadow-lg"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "#10b981",
            color: "#10b981",
          }}
        >
          {t("canvasReplaceShape")}
        </div>
      )}

      {/* Draw.io Quick-Connect shape picker popover */}
      <CanvasQuickConnectPopover
        state={quickConnect}
        boardSize={ctrl.boardSize}
        onClose={() => setQuickConnect(null)}
        onPickShape={handleQuickConnectShape}
        onCloneSame={(src, side) => ctrl.quickCloneFromNode(src, side)}
      />

      {/* Empty Canvas Hint */}
      {ctrl.data.nodes.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div
            className="rounded-2xl border px-5 py-3 text-center text-xs shadow-sm"
            style={{
              backgroundColor:
                "color-mix(in srgb, var(--bg-elevated) 90%, transparent)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
          >
            {t("canvasEmptyTitle")}
          </div>
        </div>
      )}

      {children}
    </div>
  );
}
