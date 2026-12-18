"use client";

import { useId, useMemo } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type {
  JsonCanvasEdge,
  JsonCanvasNode,
  JsonCanvasSide,
} from "@/contracts";
import {
  CANVAS_COLOR_PRESETS,
  pickAutoSides,
  resolveCanvasColor,
} from "./canvas-colors";
import {
  buildEdgePath,
  getNodeAnchorPoint,
  pickDynamicSideFromVector,
} from "./canvas-geometry";

export interface DraftConnection {
  mode: "create" | "reconnect-from" | "reconnect-to";
  edgeId?: string;
  anchorNodeId: string;
  anchorSide: JsonCanvasSide;
  cursorX: number;
  cursorY: number;
}

interface CanvasEdgesLayerProps {
  nodes: JsonCanvasNode[];
  edges: JsonCanvasEdge[];
  selectedEdgeId: string | null;
  editingEdgeId: string | null;
  draftConnection: DraftConnection | null;
  onSelectEdge: (edgeId: string) => void;
  onStartEditEdgeLabel: (edgeId: string) => void;
  onCommitEdgeLabel: (edgeId: string, label: string) => void;
  onCancelEditEdgeLabel: () => void;
  onStartReconnectEdge: (
    edge: JsonCanvasEdge,
    end: "from" | "to",
    e: React.PointerEvent
  ) => void;
  onOpenEdgeContextMenu: (edge: JsonCanvasEdge, e: React.MouseEvent) => void;
}

function getStrokeDasharray(style?: JsonCanvasEdge["pwLineStyle"]): string | undefined {
  if (style === "dashed") return "8 5";
  if (style === "dotted") return "2.5 5";
  return undefined;
}

export function CanvasEdgesLayer({
  nodes,
  edges,
  selectedEdgeId,
  editingEdgeId,
  draftConnection,
  onSelectEdge,
  onStartEditEdgeLabel,
  onCommitEdgeLabel,
  onCancelEditEdgeLabel,
  onStartReconnectEdge,
  onOpenEdgeContextMenu,
}: CanvasEdgesLayerProps) {
  const { t } = useApp();
  const uid = useId().replace(/:/g, "");
  const nodeMap = useMemo(
    () => new Map(nodes.map((n) => [n.id, n])),
    [nodes]
  );

  const markerColors: Array<{ key: string; fill: string }> = [
    { key: "default", fill: "var(--text-muted)" },
    { key: "selected", fill: "var(--accent)" },
    ...Object.entries(CANVAS_COLOR_PRESETS).map(([code, meta]) => ({
      key: `c-${code}`,
      fill: meta.border,
    })),
  ];

  const getMarkerId = (selected: boolean, color?: string) => {
    if (selected) return `pw-arrow-${uid}-selected`;
    if (color && CANVAS_COLOR_PRESETS[color])
      return `pw-arrow-${uid}-c-${color}`;
    return `pw-arrow-${uid}-default`;
  };

  return (
    <svg
      className="pointer-events-none absolute inset-0 overflow-visible"
      style={{ width: 1, height: 1, zIndex: 15 }}
    >
      <defs>
        {markerColors.map((m) => (
          <marker
            key={m.key}
            id={`pw-arrow-${uid}-${m.key}`}
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={m.fill} />
          </marker>
        ))}
      </defs>

      {edges.map((edge) => {
        // Hide original edge while actively reconnecting it
        if (
          draftConnection &&
          draftConnection.edgeId === edge.id &&
          draftConnection.mode !== "create"
        ) {
          return null;
        }

        const from = nodeMap.get(edge.fromNode);
        const to = nodeMap.get(edge.toNode);
        if (!from || !to) return null;

        const auto = pickAutoSides(from, to);
        const fromSide = edge.fromSide || auto.fromSide;
        const toSide = edge.toSide || auto.toSide;
        const p1 = getNodeAnchorPoint(from, fromSide);
        const p2 = getNodeAnchorPoint(to, toSide);
        const { d, midX, midY } = buildEdgePath(
          p1,
          fromSide,
          p2,
          toSide,
          edge.pwPathStyle || "bezier"
        );

        const resolvedColor = resolveCanvasColor(edge.color);
        const selected = selectedEdgeId === edge.id;
        const isEditingLabel = editingEdgeId === edge.id;
        const strokeColor = selected
          ? "var(--accent)"
          : resolvedColor?.border || "var(--text-muted)";
        const markerUrl = `url(#${getMarkerId(selected, edge.color)})`;
        const dash = getStrokeDasharray(edge.pwLineStyle);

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
                onStartEditEdgeLabel(edge.id);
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
              strokeWidth={selected ? 2.8 : 2}
              strokeDasharray={dash}
              strokeLinecap="round"
              markerEnd={edge.toEnd === "none" ? undefined : markerUrl}
              markerStart={edge.fromEnd === "arrow" ? markerUrl : undefined}
            />

            {/* Reconnect Endpoint Knots when selected */}
            {selected && (
              <>
                <circle
                  cx={p1.x}
                  cy={p1.y}
                  r={6}
                  fill="var(--bg-elevated)"
                  stroke="var(--accent)"
                  strokeWidth={2}
                  className="pointer-events-auto cursor-grab"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    if (e.button === 0) onStartReconnectEdge(edge, "from", e);
                  }}
                />
                <circle
                  cx={p2.x}
                  cy={p2.y}
                  r={6}
                  fill="var(--bg-elevated)"
                  stroke="var(--accent)"
                  strokeWidth={2}
                  className="pointer-events-auto cursor-grab"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    if (e.button === 0) onStartReconnectEdge(edge, "to", e);
                  }}
                />
              </>
            )}

            {/* Inline Label Editor right on edge midpoint */}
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
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === "Enter") {
                        onCommitEdgeLabel(
                          edge.id,
                          (e.target as HTMLInputElement).value
                        );
                      } else if (e.key === "Escape") {
                        onCancelEditEdgeLabel();
                      }
                    }}
                    onBlur={(e) => onCommitEdgeLabel(edge.id, e.target.value)}
                    className="w-full rounded-lg border px-2.5 py-1 text-center text-xs font-medium shadow-lg outline-none"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--accent)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
              </foreignObject>
            ) : edge.label ? (
              <foreignObject
                x={midX - 110}
                y={midY - 14}
                width={220}
                height={28}
                className="overflow-visible pointer-events-none"
              >
                <div className="flex h-full w-full items-center justify-center">
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onSelectEdge(edge.id);
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      onStartEditEdgeLabel(edge.id);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onSelectEdge(edge.id);
                      onOpenEdgeContextMenu(edge, e);
                    }}
                    className="pointer-events-auto max-w-[200px] truncate rounded-full border px-2.5 py-0.5 text-[11px] font-medium shadow-sm cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: strokeColor,
                      color: "var(--text-primary)",
                    }}
                  >
                    {edge.label}
                  </button>
                </div>
              </foreignObject>
            ) : null}
          </g>
        );
      })}

      {/* Live drag-to-connect or drag-to-reconnect preview */}
      {draftConnection &&
        (() => {
          const anchorNode = nodeMap.get(draftConnection.anchorNodeId);
          if (!anchorNode) return null;
          const pAnchor = getNodeAnchorPoint(
            anchorNode,
            draftConnection.anchorSide
          );
          const cursor = {
            x: draftConnection.cursorX,
            y: draftConnection.cursorY,
          };
          const dx = cursor.x - pAnchor.x;
          const dy = cursor.y - pAnchor.y;
          const dynamicSide = pickDynamicSideFromVector(dx, dy);
          const isReversing = draftConnection.mode === "reconnect-from";
          const p1 = isReversing ? cursor : pAnchor;
          const s1 = isReversing ? dynamicSide : draftConnection.anchorSide;
          const p2 = isReversing ? pAnchor : cursor;
          const s2 = isReversing ? draftConnection.anchorSide : dynamicSide;
          const { d } = buildEdgePath(p1, s1, p2, s2, "bezier");
          return (
            <path
              d={d}
              fill="none"
              stroke="var(--accent)"
              strokeWidth={2.2}
              strokeDasharray="6 4"
              markerEnd={`url(#pw-arrow-${uid}-selected)`}
            />
          );
        })()}
    </svg>
  );
}
