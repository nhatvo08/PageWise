"use client";

import { memo, useId, useMemo, useRef } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type {
  CanvasArrowHead, CanvasEdgePathStyle, JsonCanvasEdge, JsonCanvasNode, JsonCanvasSide,
} from "@/contracts";
import { type WorldRect } from "./canvas-geometry";
import { buildJumpAwareSvgPath, computeEdgeJumpCrossings } from "./engine/line-jumps";
import { isHiddenByTags } from "./engine/tags";
import { cullEdgesToViewport } from "./canvas-viewport";
import { CanvasEdgeHandlesOverlay } from "./CanvasEdgeHandlesOverlay";
import { useRenderedEdges } from "./useRenderedEdges";
import {
  CanvasEdgeItem,
  EdgeMarkerDefs,
  type EdgeMarkerDef,
} from "./CanvasEdgesLayerParts";

export interface DraftHoverTarget {
  nodeId: string;
  mode: "port" | "floating";
  side: JsonCanvasSide;
  offset: number;
  rowIndex?: number;
  x: number;
  y: number;
}

export interface DraftConnection {
  mode: "create" | "reconnect-from" | "reconnect-to";
  edgeId?: string;
  anchorNodeId: string;
  anchorSide: JsonCanvasSide;
  anchorOffset?: number;
  anchorRowIndex?: number;
  pathStyle?: CanvasEdgePathStyle;
  cursorX: number;
  cursorY: number;
  freeAlt?: boolean;
  hoverTarget?: DraftHoverTarget | null;
}

interface CanvasEdgesLayerProps {
  nodes: JsonCanvasNode[];
  edges: JsonCanvasEdge[];
  viewport?: WorldRect;
  hiddenLayerIds?: Set<string>;
  hiddenNodeIds?: Set<string>;
  hiddenTags?: Set<string>;
  selectedEdgeId: string | null;
  editingEdgeId: string | null;
  defaultJumpStyle?: "none" | "arc" | "gap";
  draftConnection: DraftConnection | null;
  clientToWorld?: (clientX: number, clientY: number) => { x: number; y: number };
  onSelectEdge: (edgeId: string) => void;
  onStartEditEdgeLabel: (edgeId: string) => void;
  onCommitEdgeLabel: (edgeId: string, label: string) => void;
  onCancelEditEdgeLabel: () => void;
  onStartReconnectEdge: (
    edge: JsonCanvasEdge,
    end: "from" | "to",
    e: React.PointerEvent
  ) => void;
  onStartDragWaypoint?: (
    edge: JsonCanvasEdge,
    waypointIdx: number,
    e: React.PointerEvent
  ) => void;
  onStartDragSegment?: (
    edge: JsonCanvasEdge,
    points: Array<{ x: number; y: number }>,
    segIndex: number,
    orientation: "horizontal" | "vertical",
    e: React.PointerEvent
  ) => void;
  onStartInsertWaypoint?: (
    edge: JsonCanvasEdge,
    point: { x: number; y: number },
    insertIdx: number
  ) => void;
  onOpenEdgeContextMenu: (edge: JsonCanvasEdge, e: React.MouseEvent) => void;
  onUpdateEdgeWaypoints?: (
    edgeId: string,
    waypoints: Array<{ x: number; y: number }>
  ) => void;
}

function sanitizeMarkerColorKey(color: string): string {
  return color.replace(/[^a-zA-Z0-9_-]/g, "_");
}

export const CanvasEdgesLayer = memo(function CanvasEdgesLayer({
  nodes,
  edges,
  viewport,
  hiddenLayerIds,
  hiddenNodeIds,
  hiddenTags,
  selectedEdgeId,
  editingEdgeId,
  defaultJumpStyle = "none",
  draftConnection,
  clientToWorld,
  onSelectEdge,
  onStartEditEdgeLabel,
  onCommitEdgeLabel,
  onCancelEditEdgeLabel,
  onStartReconnectEdge,
  onStartDragWaypoint,
  onStartDragSegment,
  onStartInsertWaypoint,
  onOpenEdgeContextMenu,
  onUpdateEdgeWaypoints,
}: CanvasEdgesLayerProps) {
  const { t } = useApp();
  const uid = useId().replace(/:/g, "");
  const edgeLabelDoneRef = useRef(false);
  const nodeMap = useMemo(
    () => new Map(nodes.map((n) => [n.id, n])),
    [nodes]
  );

  const visibleEdges = useMemo(() => {
    const filtered = edges.filter((e) => {
      if (hiddenNodeIds && (hiddenNodeIds.has(e.fromNode) || hiddenNodeIds.has(e.toNode))) {
        return false;
      }
      if (hiddenTags && hiddenTags.size > 0 && isHiddenByTags(e, hiddenTags)) {
        return false;
      }
      return true;
    });
    if (!viewport) return filtered;
    const keepEdgeIds = new Set<string>();
    if (selectedEdgeId) keepEdgeIds.add(selectedEdgeId);
    if (editingEdgeId) keepEdgeIds.add(editingEdgeId);
    return cullEdgesToViewport(filtered, nodeMap, viewport, {
      keepEdgeIds,
      hiddenLayerIds,
    });
  }, [edges, nodeMap, viewport, selectedEdgeId, editingEdgeId, hiddenLayerIds, hiddenNodeIds, hiddenTags]);

  const reconnectingId = draftConnection?.mode === "create" ? undefined : draftConnection?.edgeId;
  const { renderedEdges } = useRenderedEdges({
    visibleEdges, reconnectingId, nodeMap, nodes, hiddenNodeIds, hiddenLayerIds,
    selectedEdgeId,
  });

  // Compute line jump crossings for edges with arc/gap style
  const jumpAppliedEdges = useMemo(() => {
    const needsAny = renderedEdges.some(
      (r) => (r.edge.pwJumpStyle ?? defaultJumpStyle) !== "none"
    );
    if (!needsAny) return renderedEdges;
    const crossings = computeEdgeJumpCrossings(
      renderedEdges.map((r) => ({ edgeId: r.edge.id, points: r.points }))
    );
    return renderedEdges.map((r) => {
      const js = r.edge.pwJumpStyle ?? defaultJumpStyle;
      if (js === "none") return r;
      const edgeHits = crossings.get(r.edge.id);
      if (!edgeHits || edgeHits.size === 0) return r;
      return {
        ...r,
        d: buildJumpAwareSvgPath(r.points, edgeHits, js, 7),
      };
    });
  }, [renderedEdges, defaultJumpStyle]);

  // Dynamically build SVG <marker> definitions for every (head, color) pair actually in use
  const markerDefs = useMemo(() => {
    const map = new Map<string, EdgeMarkerDef>();
    const add = (head: CanvasArrowHead, color: string) => {
      if (head === "none") return;
      const key = `${head}::${color}`;
      if (!map.has(key)) {
        map.set(key, {
          id: `pw-m-${uid}-${head}-${sanitizeMarkerColorKey(color)}`,
          head,
          color,
        });
      }
    };
    add("arrow", "var(--accent)");
    add("arrow", "#10b981");
    for (const item of renderedEdges) {
      add(item.fromArrow, item.strokeColor);
      add(item.toArrow, item.strokeColor);
    }
    return Array.from(map.values());
  }, [renderedEdges, uid]);

  const getMarkerId = (head: CanvasArrowHead, color: string) => {
    if (head === "none") return undefined;
    return `pw-m-${uid}-${head}-${sanitizeMarkerColorKey(color)}`;
  };

  const selectedRendered = renderedEdges.find((r) => r.selected) ?? null;

  return (
    <>
      <svg
        className="pointer-events-none absolute inset-0 overflow-visible"
        style={{ width: 1, height: 1, zIndex: 15 }}
      >
        <EdgeMarkerDefs markerDefs={markerDefs} />

        {jumpAppliedEdges.map((item) => (
          <CanvasEdgeItem
            key={item.edge.id}
            item={item}
            isEditingLabel={editingEdgeId === item.edge.id}
            labelPlaceholder={t("canvasEdgeLabelPlaceholder")}
            edgeLabelDoneRef={edgeLabelDoneRef}
            getMarkerId={getMarkerId}
            clientToWorld={clientToWorld}
            onSelectEdge={onSelectEdge}
            onStartEditEdgeLabel={onStartEditEdgeLabel}
            onCommitEdgeLabel={onCommitEdgeLabel}
            onCancelEditEdgeLabel={onCancelEditEdgeLabel}
            onOpenEdgeContextMenu={onOpenEdgeContextMenu}
            onUpdateEdgeWaypoints={onUpdateEdgeWaypoints}
          />
        ))}
      </svg>

      {/* Top overlay SVG for selected edge handles (waypoints + reconnect knots) & draft connection */}
      <CanvasEdgeHandlesOverlay
        selectedRendered={selectedRendered}
        draftConnection={draftConnection}
        nodeMap={nodeMap}
        getMarkerId={getMarkerId}
        onStartReconnectEdge={onStartReconnectEdge}
        onStartDragWaypoint={onStartDragWaypoint}
        onStartDragSegment={onStartDragSegment}
        onStartInsertWaypoint={onStartInsertWaypoint}
        onUpdateEdgeWaypoints={onUpdateEdgeWaypoints}
      />
    </>
  );
});
