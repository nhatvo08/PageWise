"use client";

import type { RefObject } from "react";
import type { CanvasArrowHead, JsonCanvasEdge } from "@/contracts";
import { getArrowMarkerPath } from "./canvas-routing";

export interface EdgeMarkerDef {
  id: string;
  head: CanvasArrowHead;
  color: string;
}

interface RenderedEdgeView {
  edge: JsonCanvasEdge;
  d: string;
  midX: number;
  midY: number;
  selected: boolean;
  strokeColor: string;
  fromArrow: CanvasArrowHead;
  toArrow: CanvasArrowHead;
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

export function EdgeMarkerDefs({ markerDefs }: { markerDefs: EdgeMarkerDef[] }) {
  return (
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
  );
}

export function CanvasEdgeItem({
  item,
  isEditingLabel,
  labelPlaceholder,
  edgeLabelDoneRef,
  getMarkerId,
  clientToWorld,
  onSelectEdge,
  onStartEditEdgeLabel,
  onCommitEdgeLabel,
  onCancelEditEdgeLabel,
  onOpenEdgeContextMenu,
  onUpdateEdgeWaypoints,
}: {
  item: RenderedEdgeView;
  isEditingLabel: boolean;
  labelPlaceholder: string;
  edgeLabelDoneRef: RefObject<boolean>;
  getMarkerId: (head: CanvasArrowHead, color: string) => string | undefined;
  clientToWorld?: (clientX: number, clientY: number) => { x: number; y: number };
  onSelectEdge: (edgeId: string) => void;
  onStartEditEdgeLabel: (edgeId: string) => void;
  onCommitEdgeLabel: (edgeId: string, label: string) => void;
  onCancelEditEdgeLabel: () => void;
  onOpenEdgeContextMenu: (edge: JsonCanvasEdge, e: React.MouseEvent) => void;
  onUpdateEdgeWaypoints?: (
    edgeId: string,
    waypoints: Array<{ x: number; y: number }>
  ) => void;
}) {
  const { edge, d, midX, midY, selected, strokeColor, fromArrow, toArrow } = item;
  const dash = getStrokeDasharray(edge.pwLineStyle, edge.pwAnimated);
  const strokeWidth = edge.pwStrokeWidth ?? 2;
  const startMarkerId = getMarkerId(fromArrow, strokeColor);
  const endMarkerId = getMarkerId(toArrow, strokeColor);

  return (
    <g>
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
        strokeWidth={selected ? Math.max(strokeWidth + 0.8, 2.8) : strokeWidth}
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
              placeholder={labelPlaceholder}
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
                  onCommitEdgeLabel(edge.id, (e.target as HTMLInputElement).value);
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
}
