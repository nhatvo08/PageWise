"use client";

import { memo, useId, useMemo, useRef } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type {
  CanvasArrowHead,
  CanvasEdgePathStyle,
  JsonCanvasEdge,
  JsonCanvasNode,
  JsonCanvasSide,
} from "@/contracts";
import { pickAutoSides, resolveCanvasColor } from "./canvas-colors";
import {
  getEffectiveNodeHeight,
  type WorldRect,
} from "./canvas-geometry";
import {
  buildRoutedEdgePath,
  getArrowMarkerPath,
  getPortAnchorPoint,
  resolveEdgeArrowHead,
  resolveEdgePort,
} from "./canvas-routing";
import {
  buildJumpAwareSvgPath,
  computeEdgeJumpCrossings,
} from "./engine/line-jumps";
import { getFloatingPerimeterPoint } from "./engine/perimeter";
import { isHiddenByTags } from "./engine/tags";
import { cullEdgesToViewport } from "./canvas-viewport";
import { CanvasEdgeHandlesOverlay } from "./CanvasEdgeHandlesOverlay";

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

function getStrokeDasharray(
  style?: JsonCanvasEdge["pwLineStyle"],
  animated?: boolean
): string | undefined {
  if (animated) return "8 6";
  if (style === "dashed") return "8 5";
  if (style === "dotted") return "2.5 5";
  return undefined;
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
  const renderedEdges = useMemo(() => {
    return visibleEdges
      .map((edge) => {
        if (reconnectingId === edge.id) return null;
        const from = nodeMap.get(edge.fromNode);
        const to = nodeMap.get(edge.toNode);
        if (!from || !to) return null;

        const auto = pickAutoSides(from, to);
        const fromPort = resolveEdgePort(edge.fromSide, edge.pwFromPort, auto.fromSide);
        const toPort = resolveEdgePort(edge.toSide, edge.pwToPort, auto.toSide);
        const toCenter = {
          x: to.x + to.width / 2,
          y: to.y + getEffectiveNodeHeight(to) / 2,
        };
        const fromCenter = {
          x: from.x + from.width / 2,
          y: from.y + getEffectiveNodeHeight(from) / 2,
        };
        const p1 = edge.pwFloatingFrom
          ? getFloatingPerimeterPoint(from, toCenter)
          : getPortAnchorPoint(from, fromPort.side, fromPort.offset, fromPort.rowIndex);
        const p2 = edge.pwFloatingTo
          ? getFloatingPerimeterPoint(to, fromCenter)
          : getPortAnchorPoint(to, toPort.side, toPort.offset, toPort.rowIndex);

        const obstacles = edge.pwAutoRoute
          ? nodes.filter(
              (n) =>
                n.id !== from.id &&
                n.id !== to.id &&
                n.type !== "group" &&
                !n.pwHidden &&
                !hiddenNodeIds?.has(n.id) &&
                !hiddenLayerIds?.has(n.pwLayerId || "layer_default")
            )
          : undefined;

        const routed = buildRoutedEdgePath(
          p1,
          fromPort.side,
          p2,
          toPort.side,
          edge.pwPathStyle || "bezier",
          {
            waypoints: edge.pwWaypoints,
            obstacles,
            autoRoute: edge.pwAutoRoute,
            rounded: edge.pwRounded,
            labelOffset: edge.pwLabelOffset,
          }
        );

        const selected = selectedEdgeId === edge.id;
        const resolved = resolveCanvasColor(edge.color);
        const strokeColor = selected
          ? "var(--accent)"
          : resolved?.border || "var(--text-muted)";

        const fromArrow = resolveEdgeArrowHead(edge, "from");
        const toArrow = resolveEdgeArrowHead(edge, "to");

        return {
          edge,
          p1,
          p2,
          d: routed.d,
          points: routed.points,
          midX: routed.midX,
          midY: routed.midY,
          selected,
          strokeColor,
          fromArrow,
          toArrow,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [
    visibleEdges,
    reconnectingId,
    nodeMap,
    nodes,
    hiddenLayerIds,
    hiddenNodeIds,
    selectedEdgeId,
  ]);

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
    const map = new Map<
      string,
      { id: string; head: CanvasArrowHead; color: string }
    >();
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
        <defs>
          {markerDefs.map((m) => {
            const spec = getArrowMarkerPath(m.head);
            if (!spec) return null;
            const fillValue = !spec.filled
              ? "none"
              : spec.fillColor === "surface"
                ? "var(--bg-elevated)"
                : m.color;
            return (
              <marker
                key={m.id}
                id={m.id}
                viewBox="0 0 10 10"
                refX={spec.refX}
                refY={spec.refY ?? 5}
                markerWidth={spec.width ?? 7.5}
                markerHeight={spec.height ?? 7.5}
                orient="auto-start-reverse"
              >
                <path
                  d={spec.d}
                  fill={fillValue}
                  stroke={m.color}
                  strokeWidth={spec.filled && spec.fillColor !== "surface" ? 0.8 : 1.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </marker>
            );
          })}
        </defs>

        {jumpAppliedEdges.map((item) => {
          const { edge, d, midX, midY, selected, strokeColor, fromArrow, toArrow } = item;
          const isEditingLabel = editingEdgeId === edge.id;
          const dash = getStrokeDasharray(edge.pwLineStyle, edge.pwAnimated);
          const strokeWidth = edge.pwStrokeWidth ?? 2;
          const startMarkerId = getMarkerId(fromArrow, strokeColor);
          const endMarkerId = getMarkerId(toArrow, strokeColor);

          return (
            <g key={edge.id}>
              {/* Wide invisible hit target */}
              <path
                d={d}
                fill="none"
                stroke="transparent"
                strokeWidth={16}
                className="pointer-events-auto cursor-pointer"
                onPointerDown={(e) => {
                  if (e.button === 1) return;
                  e.stopPropagation();
                  onSelectEdge(edge.id);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  if (e.altKey && onUpdateEdgeWaypoints) {
                    const pt = clientToWorld
                      ? clientToWorld(e.clientX, e.clientY)
                      : { x: midX, y: midY };
                    onUpdateEdgeWaypoints(edge.id, [
                      ...(edge.pwWaypoints || []),
                      { x: Math.round(pt.x), y: Math.round(pt.y) },
                    ]);
                  } else {
                    onStartEditEdgeLabel(edge.id);
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onSelectEdge(edge.id);
                  onOpenEdgeContextMenu(edge, e);
                }}
              />

              {/* Visible edge stroke */}
              <path
                d={d}
                fill="none"
                stroke={strokeColor}
                strokeWidth={
                  selected ? Math.max(strokeWidth + 0.8, 2.8) : strokeWidth
                }
                strokeDasharray={dash}
                strokeLinecap="round"
                strokeLinejoin="round"
                markerEnd={endMarkerId ? `url(#${endMarkerId})` : undefined}
                markerStart={startMarkerId ? `url(#${startMarkerId})` : undefined}
              >
                {edge.pwAnimated && (
                  <animate
                    attributeName="stroke-dashoffset"
                    from="28"
                    to="0"
                    dur="0.9s"
                    repeatCount="indefinite"
                  />
                )}
              </path>

              {/* Inline Label Editor */}
              {isEditingLabel ? (
                <foreignObject
                  x={midX - 96}
                  y={midY - 18}
                  width={192}
                  height={36}
                  className="overflow-visible pointer-events-auto"
                >
                  <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className="flex h-full w-full items-center justify-center"
                  >
                    <input
                      autoFocus
                      defaultValue={edge.label || ""}
                      placeholder={t("canvasEdgeLabelPlaceholder")}
                      className="w-44 rounded-lg border px-2 py-1 text-center text-[11px] font-medium shadow-md outline-none"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--accent)",
                        color: "var(--text-primary)",
                      }}
                      onFocus={() => {
                        edgeLabelDoneRef.current = false;
                      }}
                      onKeyDown={(e) => {
                        e.stopPropagation();
                        if (e.key === "Enter") {
                          edgeLabelDoneRef.current = true;
                          onCommitEdgeLabel(
                            edge.id,
                            (e.target as HTMLInputElement).value
                          );
                        } else if (e.key === "Escape") {
                          edgeLabelDoneRef.current = true;
                          onCancelEditEdgeLabel();
                        }
                      }}
                      onBlur={(e) => {
                        if (edgeLabelDoneRef.current) return;
                        edgeLabelDoneRef.current = true;
                        onCommitEdgeLabel(edge.id, e.target.value);
                      }}
                    />
                  </div>
                </foreignObject>
              ) : edge.label ? (
                <g
                  transform={`translate(${midX}, ${midY})`}
                  className="pointer-events-auto cursor-pointer"
                  onPointerDown={(e) => {
                    if (e.button === 1) return;
                    e.stopPropagation();
                    onSelectEdge(edge.id);
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    onStartEditEdgeLabel(edge.id);
                  }}
                >
                  <rect
                    x={-(Math.max(44, edge.label.length * 6.8 + 18) / 2)}
                    y={-12}
                    width={Math.max(44, edge.label.length * 6.8 + 18)}
                    height={24}
                    rx={6}
                    fill={edge.pwLabelBg || "var(--bg-elevated)"}
                    stroke={selected ? "var(--accent)" : "var(--border-subtle)"}
                    strokeWidth={1}
                  />
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={edge.pwFontSize ?? 11}
                    fontWeight={500}
                    fill="var(--text-secondary)"
                  >
                    {edge.label}
                  </text>
                </g>
              ) : null}
            </g>
          );
        })}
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
