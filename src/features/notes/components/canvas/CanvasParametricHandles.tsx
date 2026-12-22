"use client";

import { useMemo } from "react";
import { resolveShapeDefinition } from "@/core/shapes";
import type { JsonCanvasNode } from "@/contracts";
import {
  getShapeControlHandles,
  type ShapeControlHandle,
} from "./canvas-shape-params";

interface CanvasParametricHandlesProps {
  node: JsonCanvasNode;
  visible: boolean;
  onStartDragParam: (handle: ShapeControlHandle, e: React.PointerEvent) => void;
}

/**
 * Draw.io iconic orange-diamond parametric control handles for live geometry morphing.
 */
export function CanvasParametricHandles({
  node,
  visible,
  onStartDragParam,
}: CanvasParametricHandlesProps) {
  const handles = useMemo(() => {
    if (!visible || !node.pwShape) return [];
    const def = resolveShapeDefinition(node.pwShape);
    if (def && def.source !== "builtin" && def.getControlHandles) {
      return def.getControlHandles(
        node.width,
        node.height,
        node.pwShapeParams as Record<string, number | undefined> | undefined,
        node.pwStyle?.borderRadius ?? 12
      );
    }
    return getShapeControlHandles(
      node.pwShape,
      node.width,
      node.height,
      node.pwShapeParams,
      node.pwStyle?.borderRadius ?? 12
    );
  }, [
    visible,
    node.pwShape,
    node.width,
    node.height,
    node.pwShapeParams,
    node.pwStyle?.borderRadius,
  ]);

  if (!visible || handles.length === 0) return null;

  return (
    <>
      {handles.map((h) => (
        <div
          key={h.id}
          title={h.label}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            onStartDragParam(h, e);
          }}
          style={{
            left: h.lx - 5.5,
            top: h.ly - 5.5,
            width: 11,
            height: 11,
            backgroundColor: "#f59e0b",
            borderColor: "#ffffff",
            transform: "rotate(45deg)",
            cursor: h.cursor,
          }}
          className="absolute z-30 rounded-[2px] border-[1.5px] shadow-md transition-transform hover:scale-125"
        />
      ))}
    </>
  );
}
