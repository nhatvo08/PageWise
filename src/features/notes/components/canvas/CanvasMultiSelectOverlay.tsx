"use client";

import { RotateCw } from "lucide-react";
import type { JsonCanvasNode } from "@/contracts";
import { computeNodesBounds, type ResizeHandle } from "./canvas-geometry";
import { isNodeEffectivelyLocked } from "./canvas-layers";

interface CanvasMultiSelectOverlayProps {
  selectedNodes: JsonCanvasNode[];
  lockedLayerIds?: Set<string>;
  onStartGroupResize: (
    nodes: JsonCanvasNode[],
    handle: ResizeHandle,
    e: React.PointerEvent
  ) => void;
  onStartGroupRotate: (nodes: JsonCanvasNode[], e: React.PointerEvent) => void;
}

const CORNERS: Array<{ handle: ResizeHandle; cls: string }> = [
  { handle: "nw", cls: "-top-1.5 -left-1.5 cursor-nwse-resize" },
  { handle: "ne", cls: "-top-1.5 -right-1.5 cursor-nesw-resize" },
  { handle: "sw", cls: "-bottom-1.5 -left-1.5 cursor-nesw-resize" },
  { handle: "se", cls: "-bottom-1.5 -right-1.5 cursor-nwse-resize" },
];

export function CanvasMultiSelectOverlay({
  selectedNodes,
  lockedLayerIds,
  onStartGroupResize,
  onStartGroupRotate,
}: CanvasMultiSelectOverlayProps) {
  const lockedSet = lockedLayerIds ?? new Set<string>();
  const unlocked = selectedNodes.filter((n) => !isNodeEffectivelyLocked(n, lockedSet));
  if (unlocked.length < 2) return null;
  const bounds = computeNodesBounds(unlocked);
  if (!bounds) return null;

  const pad = 8;
  return (
    <div
      className="pointer-events-none absolute rounded-lg border-2 border-dashed"
      style={{
        left: bounds.x - pad,
        top: bounds.y - pad,
        width: bounds.width + pad * 2,
        height: bounds.height + pad * 2,
        borderColor: "var(--accent)",
        zIndex: 99985,
      }}
    >
      {/* Group Rotation Handle */}
      <button
        type="button"
        title="Drag to rotate selection (hold Shift for 15° snap)"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.stopPropagation();
          onStartGroupRotate(unlocked, e);
        }}
        className="pointer-events-auto absolute -top-8 left-1/2 -translate-x-1/2 flex h-5 w-5 items-center justify-center rounded-full border shadow cursor-grab"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--accent)",
          color: "var(--accent)",
        }}
      >
        <RotateCw className="h-3 w-3" />
      </button>

      {/* Proportional Corner Resize Handles */}
      {CORNERS.map(({ handle, cls }) => (
        <div
          key={handle}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            onStartGroupResize(unlocked, handle, e);
          }}
          className={`pointer-events-auto absolute ${cls} h-3.5 w-3.5 rounded-sm border-2`}
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--accent)",
          }}
        />
      ))}
    </div>
  );
}
