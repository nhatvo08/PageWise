"use client";

import { useMemo } from "react";
import type { JsonCanvasNode, JsonCanvasSide } from "@/contracts";
import type { ResizeHandle } from "./canvas-geometry";
import {
  getNodeConnectionPorts,
  getRowConnectionPorts,
} from "./engine/constraints";
import { QuickCloneArrows, RotationHandle } from "./CanvasNodeExtras";

const RESIZE_HANDLES: Array<{ handle: ResizeHandle; cls: string }> = [
  { handle: "nw", cls: "-top-1.5 -left-1.5 h-3 w-3 cursor-nwse-resize" },
  { handle: "ne", cls: "-top-1.5 -right-1.5 h-3 w-3 cursor-nesw-resize" },
  { handle: "sw", cls: "-bottom-1.5 -left-1.5 h-3 w-3 cursor-nesw-resize" },
  { handle: "se", cls: "-bottom-1.5 -right-1.5 h-3 w-3 cursor-nwse-resize" },
  { handle: "n", cls: "-top-1 left-3 right-3 h-2 cursor-ns-resize" },
  { handle: "s", cls: "-bottom-1 left-3 right-3 h-2 cursor-ns-resize" },
  { handle: "w", cls: "-left-1 top-3 bottom-3 w-2 cursor-ew-resize" },
  { handle: "e", cls: "-right-1 top-3 bottom-3 w-2 cursor-ew-resize" },
];

export interface ActiveHoverPort {
  side: JsonCanvasSide;
  offset: number;
  rowIndex?: number;
}

interface CanvasNodeHandlesProps {
  node: JsonCanvasNode;
  canInteract: boolean;
  isEditing: boolean;
  isConnecting: boolean;
  isGroup: boolean;
  isLocked: boolean;
  selected: boolean;
  showQuickCloneArrows: boolean;
  showConnectionPoints?: boolean;
  activeHoverPort?: ActiveHoverPort | null;
  onStartConnect: (
    side: JsonCanvasSide,
    e: React.PointerEvent,
    offset?: number,
    rowIndex?: number
  ) => void;
  onCompleteConnect: (
    side?: JsonCanvasSide,
    offset?: number,
    rowIndex?: number
  ) => void;
  onQuickClone?: (
    side: JsonCanvasSide,
    anchorEl?: HTMLElement | null
  ) => void;
  onStartRotate?: (e: React.PointerEvent) => void;
  onStartResize: (handle: ResizeHandle, e: React.PointerEvent) => void;
  onAutosize?: () => void;
}

function GreenCrossGlyph({
  size = 9,
  active = false,
  color = "#10b981",
}: {
  size?: number;
  active?: boolean;
  color?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      className="pointer-events-none"
      style={{ overflow: "visible" }}
    >
      {active && (
        <circle
          cx="5"
          cy="5"
          r="5.5"
          fill="rgba(16, 185, 129, 0.22)"
          stroke={color}
          strokeWidth="1.2"
        />
      )}
      <path
        d="M 2 2 L 8 8 M 8 2 L 2 8"
        stroke={color}
        strokeWidth={active ? 2 : 1.5}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function CanvasNodeHandles({
  node,
  canInteract,
  isEditing,
  isConnecting,
  isGroup,
  isLocked,
  selected,
  showQuickCloneArrows,
  showConnectionPoints = true,
  activeHoverPort,
  onStartConnect,
  onCompleteConnect,
  onQuickClone,
  onStartRotate,
  onStartResize,
  onAutosize,
}: CanvasNodeHandlesProps) {
  const ports = useMemo(() => {
    if (!canInteract || isEditing || !showConnectionPoints) return [];
    const base = getNodeConnectionPorts(node, isConnecting ? "12" : "4");
    const rows = getRowConnectionPorts(node);
    return [...base, ...rows];
  }, [
    canInteract,
    isEditing,
    showConnectionPoints,
    node,
    isConnecting,
  ]);

  const isPortHovered = (
    side: JsonCanvasSide,
    offset: number,
    rowIndex?: number
  ) => {
    if (!activeHoverPort) return false;
    if (rowIndex !== undefined || activeHoverPort.rowIndex !== undefined) {
      return (
        activeHoverPort.side === side && activeHoverPort.rowIndex === rowIndex
      );
    }
    return (
      activeHoverPort.side === side &&
      Math.abs(activeHoverPort.offset - offset) < 0.04
    );
  };

  return (
    <>
      {/* Draw.io Green-Cross Connection Ports along TRUE shape perimeter + table rows */}
      {canInteract && !isEditing && showConnectionPoints && ports.map((p, idx) => {
        const isCardinal = p.rowIndex === undefined && Math.abs(p.offset - 0.5) < 0.01;
        const isRow = p.rowIndex !== undefined;
        const hovered = isPortHovered(p.side, p.offset, p.rowIndex);
        const key = isRow
          ? `row-${p.rowIndex}-${p.side}`
          : `port-${p.side}-${p.offset}-${Math.round(p.lx)}-${Math.round(p.ly)}-${idx}`;

        return (
          <button
            key={key}
            type="button"
            title={
              isRow
                ? `Row ${(p.rowIndex ?? 0) + 1} (${p.side})`
                : `Port ${p.side} (${Math.round(p.offset * 100)}%) — Hold Alt for free placement`
            }
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              onStartConnect(p.side, e, p.offset, p.rowIndex);
            }}
            onPointerUp={(e) => {
              if (isConnecting) {
                e.stopPropagation();
                onCompleteConnect(p.side, p.offset, p.rowIndex);
              }
            }}
            className={`absolute z-20 flex items-center justify-center rounded-full transition-transform cursor-crosshair ${
              hovered
                ? "opacity-100 scale-125"
                : isConnecting || selected
                  ? isCardinal || isRow
                    ? "opacity-90"
                    : "opacity-75"
                  : isRow
                    ? "opacity-0 group-hover/node:opacity-75"
                    : "opacity-0 group-hover/node:opacity-90"
            }`}
            style={{
              left: p.lx - 7,
              top: p.ly - 7,
              width: 14,
              height: 14,
            }}
          >
            <GreenCrossGlyph
              size={hovered ? 11 : isCardinal ? 9 : 7.5}
              active={hovered}
              color={isRow ? "#2563eb" : "#10b981"}
            />
          </button>
        );
      })}

      {/* Draw.io 4-Directional Quick-Connect Hover Arrows (click -> popover, drag -> connect) */}
      {canInteract && !isEditing && !isGroup && !isLocked && onQuickClone && (
        <QuickCloneArrows
          visible={showQuickCloneArrows && !isConnecting}
          onQuickClone={onQuickClone}
          onStartConnect={(side, e) => onStartConnect(side, e, 0.5)}
        />
      )}

      {/* Rotation Handle & Resize Handles when Selected */}
      {selected && canInteract && !isLocked && !isEditing && (
        <>
          {onStartRotate && <RotationHandle onStartRotate={onStartRotate} />}
          {RESIZE_HANDLES.map(({ handle, cls }) => (
            <div
              key={handle}
              title={
                onAutosize ? "Drag to resize · Double-click to autosize" : undefined
              }
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.stopPropagation();
                onStartResize(handle, e);
              }}
              onDoubleClick={(e) => {
                if (!onAutosize) return;
                e.stopPropagation();
                onAutosize();
              }}
              className={`absolute ${cls} z-20 ${
                handle.length === 2
                  ? "rounded-sm border bg-[var(--bg-elevated)] border-[var(--accent)]"
                  : ""
              }`}
            />
          ))}
        </>
      )}
    </>
  );
}
