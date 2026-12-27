"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type { HighlightItem, NoteItem } from "@/contracts";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import { findShapeDropTarget, type DropHitTarget } from "./canvas-drop-helpers";
import { CanvasEdgesLayer } from "./CanvasEdgesLayer";
import { useEdgeHandlers } from "./useEdgeHandlers";
import { CanvasGuidesWorldLayer } from "./CanvasGuidesOverlay";
import { CanvasMultiSelectOverlay } from "./CanvasMultiSelectOverlay";
import { CanvasStageCard, useStageEvents } from "./CanvasStageCard";
import { CanvasQuickConnectPopover, type QuickConnectState } from "./CanvasQuickConnectPopover";
import { CanvasManualGuidesWorld, CanvasPageViewOverlay, CanvasRulersBar } from "./CanvasRulersOverlay";
import type { CanvasContextMenuState } from "./CanvasContextMenu";
import type { CanvasController } from "./useCanvasController";
import { useCanvasStageGestures } from "./useCanvasStageGestures";
import { useQuickConnect } from "./useQuickConnect";
import { useCanvasDrop } from "./useCanvasDrop";
import {
  buildStageGridStyle,
  CanvasStageDrawPreview,
  CanvasStageHudNotices,
  computeStageCursorClass,
  useCanvasStageVisibility,
} from "./CanvasStageParts";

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

  const setBoardSizeRef = useRef(ctrl.setBoardSize);
  setBoardSizeRef.current = ctrl.setBoardSize;

  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r && r.width > 0 && r.height > 0) {
        setBoardSizeRef.current({ width: r.width, height: r.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [boardRef]);

  const g = useCanvasStageGestures({ boardRef, ctrl });
  const [dropTarget, setDropTarget] = useState<DropHitTarget | null>(null);
  const [quickConnect, setQuickConnect] = useState<QuickConnectState | null>(null);

  const selectedNodes = useMemo(
    () => ctrl.data.nodes.filter((n) => ctrl.selectedNodeIds.has(n.id)),
    [ctrl.data.nodes, ctrl.selectedNodeIds]
  );

  const { handleQuickConnectShape } = useQuickConnect({ ctrl });

  const events = useStageEvents({
    ctrl,
    g,
    boardRef,
    setQuickConnect,
    onOpenTableEditor,
    onSaveLinkedNote,
    onOpenContextMenu,
    onOpenNote,
    onOpenNoteById,
    onOpenNoteByTitle,
    onJumpToPage,
    onOpenDocument,
  });
  const edgeHandlers = useEdgeHandlers(events);

  const { viewportRect, lod, hiddenTags, hiddenNodeIds, visibleNodes } =
    useCanvasStageVisibility({
      data: ctrl.data,
      cam: ctrl.cam,
      boardSize: ctrl.boardSize,
      selectedNodeIds: ctrl.selectedNodeIds,
      editingNodeId: ctrl.editingNodeId,
      activeSearchNodeId,
      hiddenLayerIds: ctrl.layerLookup.hiddenLayerIds,
    });

  const activePageTitle = useMemo(
    () => ctrl.pages.find((p) => p.id === ctrl.activePageId)?.title || "Page 1",
    [ctrl.pages, ctrl.activePageId]
  );
  const activeLayerObj = useMemo(
    () => ctrl.layers.find((l) => l.id === ctrl.activeLayerId),
    [ctrl.layers, ctrl.activeLayerId]
  );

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

  const { handleDrop } = useCanvasDrop({
    setDropTarget,
    g,
    ctrl,
    hiddenNodeIds,
    noteMap,
    documents,
    highlightMap,
    onUploadImageFile,
  });

  const diagram = ctrl.data.pwDiagram;
  const cursorClass = computeStageCursorClass(ctrl.effectiveToolMode, g.isPanning);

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
      style={buildStageGridStyle(diagram, ctrl.cam)}
    >
      <CanvasRulersBar
        visible={Boolean(diagram?.showRulers)}
        cam={ctrl.cam}
        boardSize={ctrl.boardSize}
        onAddGuide={ctrl.addManualGuide}
      />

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

        <div className="pointer-events-auto">
          {visibleNodes.map((node) => {
            const linked = node.pwNoteId ? noteMap.get(node.pwNoteId) : null;
            const selected = ctrl.selectedNodeIds.has(node.id);
            const layerInfo = ctrl.layerLookup.layerById.get(
              node.pwLayerId || "layer_default"
            );
            const hoverPort =
              g.draftConn?.hoverTarget?.nodeId === node.id &&
              g.draftConn.hoverTarget.mode === "port"
                ? {
                    side: g.draftConn.hoverTarget.side,
                    offset: g.draftConn.hoverTarget.offset,
                    rowIndex: g.draftConn.hoverTarget.rowIndex,
                  }
                : null;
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
                activeHoverPort={hoverPort}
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

        <CanvasStageDrawPreview drawPreview={g.drawPreview} />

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

      <CanvasStageHudNotices
        activeLayerObj={activeLayerObj}
        dropTarget={dropTarget}
        isEmpty={ctrl.data.nodes.length === 0}
        locale={locale}
        t={t}
      />

      <CanvasQuickConnectPopover
        state={quickConnect}
        boardSize={ctrl.boardSize}
        onClose={() => setQuickConnect(null)}
        onPickShape={handleQuickConnectShape}
        onCloneSame={(src, side) => ctrl.quickCloneFromNode(src, side)}
      />

      {children}
    </div>
  );
}
