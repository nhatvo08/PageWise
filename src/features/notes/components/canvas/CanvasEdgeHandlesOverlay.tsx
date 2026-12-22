"use client";

import type {
  CanvasArrowHead,
  JsonCanvasEdge,
  JsonCanvasNode,
} from "@/contracts";
import { getEffectiveNodeHeight, pickDynamicSideFromVector } from "./canvas-geometry";
import {
  buildRoutedEdgePath,
  getOrthogonalSegmentHandles,
  getPortAnchorPoint,
} from "./canvas-routing";
import type { DraftConnection } from "./CanvasEdgesLayer";

export interface SelectedRenderedEdge {
  edge: JsonCanvasEdge;
  p1: { x: number; y: number };
  p2: { x: number; y: number };
  points: Array<{ x: number; y: number }>;
  midX: number;
  midY: number;
}

interface CanvasEdgeHandlesOverlayProps {
  selectedRendered: SelectedRenderedEdge | null;
  draftConnection: DraftConnection | null;
  nodeMap: Map<string, JsonCanvasNode>;
  getMarkerId: (head: CanvasArrowHead, color: string) => string | undefined;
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
  onUpdateEdgeWaypoints?: (
    edgeId: string,
    waypoints: Array<{ x: number; y: number }>
  ) => void;
}

export function CanvasEdgeHandlesOverlay({
  selectedRendered,
  draftConnection,
  nodeMap,
  getMarkerId,
  onStartReconnectEdge,
  onStartDragWaypoint,
  onStartDragSegment,
  onStartInsertWaypoint,
  onUpdateEdgeWaypoints,
}: CanvasEdgeHandlesOverlayProps) {
  if (!selectedRendered && !draftConnection) return null;

  const isOrthoSelected =
    selectedRendered &&
    (selectedRendered.edge.pwPathStyle ?? "bezier") === "orthogonal";
  const segHandles =
    isOrthoSelected && onStartDragSegment
      ? getOrthogonalSegmentHandles(selectedRendered.points)
      : [];

  return (
    <svg
      className="pointer-events-none absolute inset-0 overflow-visible"
      style={{ width: 1, height: 1, zIndex: 99990 }}
    >
      {selectedRendered && (
        <g>
          {/* Orthogonal segment direct-drag handles (draw.io style) */}
          {segHandles.map((sh) => {
            const isH = sh.orientation === "horizontal";
            const w = isH ? Math.min(26, Math.max(14, sh.length * 0.45)) : 8;
            const h = isH ? 8 : Math.min(26, Math.max(14, sh.length * 0.45));
            return (
              <rect
                key={`seg-${sh.segIndex}`}
                x={sh.midX - w / 2}
                y={sh.midY - h / 2}
                width={w}
                height={h}
                rx={4}
                fill="var(--accent)"
                fillOpacity={0.85}
                stroke="var(--bg-elevated)"
                strokeWidth={1.5}
                className={`pointer-events-auto ${
                  isH ? "cursor-ns-resize" : "cursor-ew-resize"
                }`}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  onStartDragSegment?.(
                    selectedRendered.edge,
                    selectedRendered.points,
                    sh.segIndex,
                    sh.orientation,
                    e
                  );
                }}
              >
                <title>
                  {isH ? "Drag vertically to shift segment" : "Drag horizontally to shift segment"}
                </title>
              </rect>
            );
          })}

          {onUpdateEdgeWaypoints &&
            (selectedRendered.edge.pwWaypoints || []).map((wp, idx) => (
              <circle
                key={`wp-${idx}`}
                cx={wp.x}
                cy={wp.y}
                r={5.5}
                fill="#f59e0b"
                stroke="var(--bg-elevated)"
                strokeWidth={2}
                className="pointer-events-auto cursor-move"
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  onStartDragWaypoint?.(selectedRendered.edge, idx, e);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  const next = (
                    selectedRendered.edge.pwWaypoints || []
                  ).filter((_, i) => i !== idx);
                  onUpdateEdgeWaypoints(selectedRendered.edge.id, next);
                }}
              />
            ))}

          {/* Midpoint bend handle for non-orthogonal connectors */}
          {!isOrthoSelected &&
            onStartInsertWaypoint &&
            selectedRendered.points.length >= 2 && (
              <circle
                cx={selectedRendered.midX}
                cy={selectedRendered.midY}
                r={4.5}
                fill="var(--accent)"
                fillOpacity={0.75}
                stroke="var(--bg-elevated)"
                strokeWidth={1.5}
                className="pointer-events-auto cursor-copy"
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  onStartInsertWaypoint(
                    selectedRendered.edge,
                    { x: selectedRendered.midX, y: selectedRendered.midY },
                    Math.floor(
                      (selectedRendered.edge.pwWaypoints?.length ?? 0) / 2
                    )
                  );
                }}
              >
                <title>Drag to bend connector (add waypoint)</title>
              </circle>
            )}

          <circle
            cx={selectedRendered.p1.x}
            cy={selectedRendered.p1.y}
            r={6}
            fill="var(--bg-elevated)"
            stroke="var(--accent)"
            strokeWidth={2}
            className="pointer-events-auto cursor-grab"
            onPointerDown={(e) => {
              e.stopPropagation();
              if (e.button === 0) {
                onStartReconnectEdge(selectedRendered.edge, "from", e);
              }
            }}
          />
          <circle
            cx={selectedRendered.p2.x}
            cy={selectedRendered.p2.y}
            r={6}
            fill="var(--bg-elevated)"
            stroke="var(--accent)"
            strokeWidth={2}
            className="pointer-events-auto cursor-grab"
            onPointerDown={(e) => {
              e.stopPropagation();
              if (e.button === 0) {
                onStartReconnectEdge(selectedRendered.edge, "to", e);
              }
            }}
          />
        </g>
      )}

      {draftConnection &&
        (() => {
          const anchorNode = nodeMap.get(draftConnection.anchorNodeId);
          if (!anchorNode) return null;
          const p1 = getPortAnchorPoint(
            anchorNode,
            draftConnection.anchorSide,
            draftConnection.anchorOffset ?? 0.5,
            draftConnection.anchorRowIndex
          );
          const ht = draftConnection.hoverTarget;
          const p2 = ht
            ? { x: ht.x, y: ht.y }
            : { x: draftConnection.cursorX, y: draftConnection.cursorY };
          const targetSide =
            ht?.side ?? pickDynamicSideFromVector(p2.x - p1.x, p2.y - p1.y);
          const { d } = buildRoutedEdgePath(
            p1,
            draftConnection.anchorSide,
            p2,
            targetSide,
            draftConnection.pathStyle || "orthogonal",
            { rounded: true }
          );
          const targetNode = ht ? nodeMap.get(ht.nodeId) : null;
          return (
            <g>
              {/* Draw.io green hover target outline */}
              {targetNode && (
                <rect
                  x={targetNode.x - 4}
                  y={targetNode.y - 4}
                  width={targetNode.width + 8}
                  height={getEffectiveNodeHeight(targetNode) + 8}
                  rx={12}
                  fill={
                    ht?.mode === "floating"
                      ? "rgba(16, 185, 129, 0.08)"
                      : "none"
                  }
                  stroke="#10b981"
                  strokeWidth={2.5}
                  strokeDasharray={ht?.mode === "floating" ? "5 3" : undefined}
                />
              )}
              <path
                d={d}
                fill="none"
                stroke={ht ? "#10b981" : "var(--accent)"}
                strokeWidth={2.2}
                strokeDasharray="6 4"
                markerEnd={`url(#${getMarkerId("arrow", ht ? "#10b981" : "var(--accent)")})`}
              />
              {/* Snapped green-cross marker */}
              {ht && (
                <g transform={`translate(${ht.x}, ${ht.y})`}>
                  <circle
                    r={7}
                    fill="rgba(16, 185, 129, 0.25)"
                    stroke="#10b981"
                    strokeWidth={1.8}
                  />
                  <path
                    d="M -4 -4 L 4 4 M 4 -4 L -4 4"
                    stroke="#10b981"
                    strokeWidth={2}
                    strokeLinecap="round"
                  />
                </g>
              )}
            </g>
          );
        })()}
    </svg>
  );
}
