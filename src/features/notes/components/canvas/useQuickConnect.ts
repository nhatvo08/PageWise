"use client";

import type { CanvasShapeType, JsonCanvasEdge, JsonCanvasNode, JsonCanvasSide } from "@/contracts";
import { makeCanvasId } from "./canvas-prefs";
import { resolveShapeDefinition } from "@/core/shapes";
import { getEffectiveNodeHeight } from "./canvas-geometry";
import { getShapeMeta } from "./canvas-shape-catalog";
import { buildCustomStencilSnapshot } from "./shapes/stencil-renderer";
import type { useCanvasController } from "./useCanvasController";

interface UseQuickConnectArgs {
  ctrl: ReturnType<typeof useCanvasController>;
}

export function useQuickConnect({ ctrl }: UseQuickConnectArgs) {
  const handleQuickConnectShape = (
    source: JsonCanvasNode,
    side: JsonCanvasSide,
    shape: CanvasShapeType
  ) => {
    const meta = getShapeMeta(shape);
    const w = meta?.defaultW ?? 180;
    const h = meta?.defaultH ?? 100;
    const gap = 80;
    const x =
      side === "right"
        ? source.x + source.width + gap
        : side === "left"
          ? source.x - w - gap
          : source.x + (source.width - w) / 2;
    const srcH = getEffectiveNodeHeight(source);
    const y =
      side === "bottom"
        ? source.y + srcH + gap
        : side === "top"
          ? source.y - h - gap
          : source.y + (srcH - h) / 2;
    const newNode: JsonCanvasNode = {
      id: makeCanvasId("node"),
      type: "text",
      x: Math.round(x),
      y: Math.round(y),
      width: w,
      height: h,
      text: meta?.defaultText ?? "",
      pwShape: shape,
      pwKind: "shape",
      pwLayerId: source.pwLayerId || ctrl.activeLayerId,
      pwCustomStencil: buildCustomStencilSnapshot(resolveShapeDefinition(shape)),
      pwStyle: meta?.defaultStyle ? { ...meta.defaultStyle } : undefined,
      pwTableRows: meta?.defaultTableRows ? [...meta.defaultTableRows] : undefined,
    };
    const opp: Record<JsonCanvasSide, JsonCanvasSide> = {
      top: "bottom",
      bottom: "top",
      left: "right",
      right: "left",
    };
    const newEdge: JsonCanvasEdge = {
      id: makeCanvasId("edge"),
      fromNode: source.id,
      fromSide: side,
      pwFromPort: { side, offset: 0.5 },
      toNode: newNode.id,
      toSide: opp[side],
      pwToPort: { side: opp[side], offset: 0.5 },
      toEnd: "arrow",
      pwPathStyle: ctrl.data.pwDiagram?.defaultEdgeStyle ?? "orthogonal",
      pwRounded: true,
    };
    ctrl.mutateData((prev) => ({
      ...prev,
      nodes: [...prev.nodes, newNode],
      edges: [...prev.edges, newEdge],
    }));
    ctrl.setSelectedNodeIds(new Set([newNode.id]));
    ctrl.setSelectedEdgeId(null);
    ctrl.setEditingNodeId(newNode.id);
  };

  return { handleQuickConnectShape };
}
