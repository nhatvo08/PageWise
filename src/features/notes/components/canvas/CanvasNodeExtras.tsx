"use client";

import type { JsonCanvasNode } from "@/contracts";
import { buildStrokeSvgPath } from "./canvas-freehand";
import type { ResizeHandle } from "./canvas-geometry";
import { getArrowMarkerPath } from "./canvas-routing";
import { getShapeStrokeDash } from "./canvas-shapes";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, RotateCw } from "lucide-react";
import type { JsonCanvasSide } from "@/contracts";

interface CanvasStrokeNodeProps {
  node: JsonCanvasNode;
  selected: boolean;
  isLocked: boolean;
  zIndex: number;
  layerOpacity: number;
  canInteract: boolean;
  onPointerDown: (e: React.PointerEvent) => void;
  onStartResize?: (handle: ResizeHandle, e: React.PointerEvent) => void;
  onContextMenu: (e: React.MouseEvent) => void;
}

const CORNER_HANDLES: Array<{ handle: ResizeHandle; cls: string }> = [
  { handle: "nw", cls: "-top-1.5 -left-1.5 cursor-nwse-resize" },
  { handle: "ne", cls: "-top-1.5 -right-1.5 cursor-nesw-resize" },
  { handle: "sw", cls: "-bottom-1.5 -left-1.5 cursor-nesw-resize" },
  { handle: "se", cls: "-bottom-1.5 -right-1.5 cursor-nwse-resize" },
];

export function CanvasStrokeNode({
  node,
  selected,
  isLocked,
  zIndex,
  layerOpacity,
  canInteract,
  onPointerDown,
  onStartResize,
  onContextMenu,
}: CanvasStrokeNodeProps) {
  const stroke = node.pwStyle?.stroke || "var(--text-primary)";
  const strokeWidth = node.pwStyle?.strokeWidth ?? 2.5;
  const dash = getShapeStrokeDash(node.pwStyle?.strokeDash);
  const d = buildStrokeSvgPath(node.pwPathPoints || [], node.pwKind === "freehand");
  const startSpec =
    node.pwKind === "line" && node.pwStartArrow
      ? getArrowMarkerPath(node.pwStartArrow)
      : null;
  const endSpec =
    node.pwKind === "line"
      ? getArrowMarkerPath(node.pwEndArrow ?? "arrow")
      : null;
  const mStartId = `pw-ls-${node.id}`;
  const mEndId = `pw-le-${node.id}`;

  return (
    <div
      data-canvas-node-id={node.id}
      onPointerDown={onPointerDown}
      onContextMenu={onContextMenu}
      className="absolute select-none"
      style={{
        left: node.x,
        top: node.y,
        width: node.width,
        height: node.height,
        zIndex,
        opacity: (node.pwStyle?.opacity ?? 1) * layerOpacity,
        transform: node.pwRotation ? `rotate(${node.pwRotation}deg)` : undefined,
        cursor: !canInteract ? "inherit" : isLocked ? "default" : "grab",
        outline: selected ? "1.5px dashed var(--accent)" : undefined,
        outlineOffset: 4,
        borderRadius: 6,
      }}
    >
      <svg
        width={node.width}
        height={node.height}
        viewBox={`0 0 ${node.width} ${node.height}`}
        className="overflow-visible"
      >
        <defs>
          {startSpec && (
            <marker
              id={mStartId}
              viewBox="0 0 10 10"
              refX={startSpec.refX}
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path
                d={startSpec.d}
                fill={startSpec.filled ? stroke : "none"}
                stroke={stroke}
                strokeWidth={startSpec.filled ? 0.8 : 1.5}
              />
            </marker>
          )}
          {endSpec && (
            <marker
              id={mEndId}
              viewBox="0 0 10 10"
              refX={endSpec.refX}
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path
                d={endSpec.d}
                fill={endSpec.filled ? stroke : "none"}
                stroke={stroke}
                strokeWidth={endSpec.filled ? 0.8 : 1.5}
              />
            </marker>
          )}
        </defs>
        <path d={d} fill="none" stroke="transparent" strokeWidth={16} />
        <path
          d={d}
          fill="none"
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeDasharray={dash}
          strokeLinecap="round"
          strokeLinejoin="round"
          markerStart={startSpec ? `url(#${mStartId})` : undefined}
          markerEnd={endSpec ? `url(#${mEndId})` : undefined}
        />
      </svg>

      {/* Proportional resize handles for freehand / line strokes */}
      {selected && canInteract && !isLocked && onStartResize &&
        CORNER_HANDLES.map(({ handle, cls }) => (
          <div
            key={handle}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              onStartResize(handle, e);
            }}
            className={`absolute ${cls} z-20 h-3 w-3 rounded-sm border bg-[var(--bg-elevated)] border-[var(--accent)]`}
          />
        ))}
    </div>
  );
}

interface StructuredTableBodyProps {
  title: string;
  rows: string[];
  textColor?: string;
  strokeColor: string;
  fontSize: number;
}

export function StructuredTableBody({
  title,
  rows,
  textColor,
  strokeColor,
  fontSize,
}: StructuredTableBodyProps) {
  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden text-left"
      style={{ color: textColor }}
    >
      <div
        className="border-b px-2.5 py-1.5 text-center font-bold whitespace-pre-line"
        style={{
          borderColor: strokeColor,
          fontSize,
          backgroundColor: "rgba(99, 102, 241, 0.08)",
        }}
      >
        {title || "Entity"}
      </div>
      <div className="flex-1 overflow-y-auto px-2 py-1 font-mono space-y-0.5">
        {rows.map((row, idx) =>
          row.trim() === "---" ? (
            <div
              key={idx}
              className="my-1 border-t"
              style={{ borderColor: strokeColor, opacity: 0.6 }}
            />
          ) : (
            <div
              key={idx}
              className="truncate leading-snug"
              style={{ fontSize: Math.max(10, fontSize - 2) }}
            >
              {row}
            </div>
          )
        )}
      </div>
    </div>
  );
}

interface QuickCloneArrowsProps {
  visible: boolean;
  onQuickClone: (side: JsonCanvasSide, anchorEl?: HTMLElement | null) => void;
  onStartConnect?: (side: JsonCanvasSide, e: React.PointerEvent) => void;
}

export function QuickCloneArrows({
  visible,
  onQuickClone,
  onStartConnect,
}: QuickCloneArrowsProps) {
  if (!visible) return null;
  const items: Array<{
    side: JsonCanvasSide;
    pos: string;
    Icon: typeof ChevronUp;
  }> = [
    { side: "top", pos: "-top-7 left-1/2 -translate-x-1/2", Icon: ChevronUp },
    { side: "right", pos: "top-1/2 -right-7 -translate-y-1/2", Icon: ChevronRight },
    { side: "bottom", pos: "-bottom-7 left-1/2 -translate-x-1/2", Icon: ChevronDown },
    { side: "left", pos: "top-1/2 -left-7 -translate-y-1/2", Icon: ChevronLeft },
  ];
  return (
    <>
      {items.map(({ side, pos, Icon }) => (
        <button
          key={side}
          type="button"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            if (!onStartConnect) return;
            const startX = e.clientX;
            const startY = e.clientY;
            const btnEl = e.currentTarget;
            let dragged = false;
            const onMove = (me: PointerEvent) => {
              if (!dragged && Math.hypot(me.clientX - startX, me.clientY - startY) > 6) {
                dragged = true;
                window.removeEventListener("pointermove", onMove);
                window.removeEventListener("pointerup", onUp);
                onStartConnect(side, {
                  ...e,
                  clientX: me.clientX,
                  clientY: me.clientY,
                } as React.PointerEvent);
              }
            };
            const onUp = () => {
              window.removeEventListener("pointermove", onMove);
              window.removeEventListener("pointerup", onUp);
              if (!dragged) {
                onQuickClone(side, btnEl);
              }
            };
            window.addEventListener("pointermove", onMove);
            window.addEventListener("pointerup", onUp);
          }}
          title={`Click: choose next shape (${side}) · Drag: connect to any block`}
          className={`absolute ${pos} z-20 flex h-5 w-5 items-center justify-center rounded-full border opacity-0 shadow-sm transition-all hover:scale-115 group-hover/node:opacity-85 hover:!opacity-100 cursor-pointer`}
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--accent)",
            color: "var(--accent)",
          }}
        >
          <Icon className="h-3 w-3" />
        </button>
      ))}
    </>
  );
}

export function RotationHandle({
  onStartRotate,
}: {
  onStartRotate: (e: React.PointerEvent) => void;
}) {
  return (
    <button
      type="button"
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.button === 0) onStartRotate(e);
      }}
      title="Drag to rotate (Shift for 15° snap)"
      className="absolute -top-8 left-1/2 z-30 flex h-5 w-5 -translate-x-1/2 items-center justify-center rounded-full border shadow-sm cursor-grab active:cursor-grabbing"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--accent)",
        color: "var(--accent)",
      }}
    >
      <RotateCw className="h-3 w-3" />
    </button>
  );
}
