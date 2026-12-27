import { resolveShapeDefinition } from "@/core/shapes";
import type {
  CanvasArrowHead, CanvasNodeStyle, CanvasPathPoint, CanvasShapeType,
  JsonCanvasEdge, JsonCanvasNode, JsonCanvasSide,
} from "@/contracts";
import { getEffectiveNodeHeight } from "./canvas-geometry";
import { makeCanvasId } from "./canvas-prefs";
import { buildCustomStencilSnapshot, cloneCustomStencil } from "./shapes/stencil-renderer";
import { getShapeMeta } from "./canvas-shape-catalog";
import type { ScratchpadItem } from "./canvas-scratchpad";
import type { CustomLibraryStencil } from "./engine/custom-stencils";

export interface StrokeNodePayload {
  kind: "freehand" | "line";
  x: number;
  y: number;
  width: number;
  height: number;
  points: CanvasPathPoint[];
  style?: CanvasNodeStyle;
  startArrow?: CanvasArrowHead;
  endArrow?: CanvasArrowHead;
}

const OPPOSITE_SIDE: Record<JsonCanvasSide, JsonCanvasSide> = {
  top: "bottom",
  bottom: "top",
  left: "right",
  right: "left",
};

export function buildTextNode(
  c: { x: number; y: number },
  initialText: string,
  activeLayerId: string
): JsonCanvasNode {
  return {
    id: makeCanvasId("node"),
    type: "text",
    x: Math.round(c.x - 140),
    y: Math.round(c.y - 80),
    width: 280,
    height: 160,
    text: initialText,
    pwLayerId: activeLayerId,
  };
}

export function buildShapeNode(
  shape: CanvasShapeType,
  c: { x: number; y: number },
  customSize: { width: number; height: number } | undefined,
  activeLayerId: string
): { node: JsonCanvasNode; shouldEdit: boolean } {
  const meta = getShapeMeta(shape);
  const regDef = resolveShapeDefinition(shape);
  const w = Math.max(40, Math.round(customSize?.width ?? meta?.defaultW ?? 200));
  const h = Math.max(32, Math.round(customSize?.height ?? meta?.defaultH ?? 100));
  const snapshot = buildCustomStencilSnapshot(regDef);
  const node: JsonCanvasNode = {
    id: makeCanvasId("shp"),
    type: "text",
    x: Math.round(c.x - w / 2),
    y: Math.round(c.y - h / 2),
    width: w,
    height: h,
    text: meta?.defaultText ?? "",
    pwShape: shape,
    pwKind: "shape",
    pwLayerId: activeLayerId,
    pwTableRows: meta?.defaultTableRows ? [...meta.defaultTableRows] : undefined,
    pwCustomStencil: snapshot,
    pwStyle: {
      textAlign: "center",
      verticalAlign: "middle",
      strokeWidth: 2,
      ...(meta?.defaultStyle ?? {}),
    },
  };
  return { node, shouldEdit: !meta?.defaultText };
}

export function buildScratchpadNodes(
  item: ScratchpadItem,
  c: { x: number; y: number },
  activeLayerId: string
): { nodes: JsonCanvasNode[]; isGroup: boolean } {
  if (item.groupNodes && item.groupNodes.length > 0) {
    const originX = Math.round(c.x - item.width / 2);
    const originY = Math.round(c.y - item.height / 2);
    const groupId = makeCanvasId("lgrp");
    const createdNodes: JsonCanvasNode[] = item.groupNodes.map((tpl) => ({
      ...tpl,
      id: makeCanvasId("shp"),
      x: originX + tpl.x,
      y: originY + tpl.y,
      pwGroupId: groupId,
      pwLayerId: activeLayerId,
      pwStyle: tpl.pwStyle ? { ...tpl.pwStyle } : undefined,
      pwShapeParams: tpl.pwShapeParams ? { ...tpl.pwShapeParams } : undefined,
      pwTableRows: tpl.pwTableRows ? [...tpl.pwTableRows] : undefined,
    }));
    return { nodes: createdNodes, isGroup: true };
  }
  const node: JsonCanvasNode = {
    id: makeCanvasId("shp"),
    type: "text",
    x: Math.round(c.x - item.width / 2),
    y: Math.round(c.y - item.height / 2),
    width: item.width,
    height: item.height,
    text: item.text ?? item.label,
    pwShape: item.shape,
    pwShapeParams: item.shapeParams ? { ...item.shapeParams } : undefined,
    pwKind: "shape",
    pwLayerId: activeLayerId,
    pwStyle: item.style ? { ...item.style } : undefined,
    pwTableRows: item.tableRows ? [...item.tableRows] : undefined,
  };
  return { nodes: [node], isGroup: false };
}

export function buildStrokeNode(
  payload: StrokeNodePayload,
  activeLayerId: string
): JsonCanvasNode {
  return {
    id: makeCanvasId(payload.kind === "line" ? "line" : "pen"),
    type: "text",
    x: payload.x,
    y: payload.y,
    width: payload.width,
    height: payload.height,
    pwKind: payload.kind,
    pwPathPoints: payload.points,
    pwStyle: payload.style,
    pwStartArrow: payload.startArrow,
    pwEndArrow: payload.endArrow,
    pwLayerId: activeLayerId,
  };
}

export function buildGroupNode(
  c: { x: number; y: number },
  activeLayerId: string,
  locale: "vi" | "en"
): JsonCanvasNode {
  return {
    id: makeCanvasId("grp"),
    type: "group",
    x: Math.round(c.x - 240),
    y: Math.round(c.y - 160),
    width: 480,
    height: 320,
    label: locale === "vi" ? "Nhóm mới" : "New Group",
    color: "5",
    pwLayerId: activeLayerId,
  };
}

export function buildQuickClonePair(
  source: JsonCanvasNode,
  side: JsonCanvasSide,
  activeLayerId: string,
  defaultEdgeStyle: "bezier" | "straight" | "orthogonal"
): { newNode: JsonCanvasNode; newEdge: JsonCanvasEdge } {
  const gap = 84;
  const h = getEffectiveNodeHeight(source);
  const x =
    side === "right"
      ? source.x + source.width + gap
      : side === "left"
        ? source.x - source.width - gap
        : source.x;
  const y =
    side === "bottom"
      ? source.y + h + gap
      : side === "top"
        ? source.y - h - gap
        : source.y;
  const newNode: JsonCanvasNode = {
    id: makeCanvasId(source.pwShape ? "shp" : "node"),
    type: "text",
    x: Math.round(x),
    y: Math.round(y),
    width: source.width,
    height: h,
    text: "",
    color: source.color,
    pwShape: source.pwShape,
    pwShapeParams: source.pwShapeParams ? { ...source.pwShapeParams } : undefined,
    pwKind: source.pwShape || source.pwCustomStencil ? "shape" : undefined,
    pwStyle: source.pwStyle ? { ...source.pwStyle } : undefined,
    pwTableRows: source.pwTableRows ? [...source.pwTableRows] : undefined,
    pwTableData: source.pwTableData
      ? {
          ...source.pwTableData,
          rows: source.pwTableData.rows.map((r) => [...r]),
          colWidths: source.pwTableData.colWidths ? [...source.pwTableData.colWidths] : undefined,
        }
      : undefined,
    pwCustomStencil: cloneCustomStencil(source.pwCustomStencil),
    pwLayerId: source.pwLayerId || activeLayerId,
  };
  const newEdge: JsonCanvasEdge = {
    id: makeCanvasId("edge"),
    fromNode: source.id,
    fromSide: side,
    toNode: newNode.id,
    toSide: OPPOSITE_SIDE[side],
    toEnd: "arrow",
    pwPathStyle: source.pwShape ? defaultEdgeStyle : "bezier",
    pwRounded: true,
  };
  return { newNode, newEdge };
}

export function buildCustomStencilNode(
  stencil: CustomLibraryStencil,
  c: { x: number; y: number },
  activeLayerId: string
): JsonCanvasNode {
  return {
    id: makeCanvasId("cst"),
    type: "text",
    x: Math.round(c.x - stencil.width / 2),
    y: Math.round(c.y - stencil.height / 2),
    width: stencil.width,
    height: stencil.height,
    text: stencil.name || "",
    pwShape: stencil.shapeId,
    pwKind: "shape",
    pwLayerId: activeLayerId,
    pwCustomStencil: {
      svgPath: stencil.svgPath,
      svgBody: stencil.svgBody,
      colorMode: stencil.colorMode,
      viewBox: stencil.viewBox,
      name: stencil.name,
      packId: stencil.packId,
      shapeId: stencil.shapeId,
      primitives: stencil.primitives ? [...stencil.primitives] : undefined,
      anchors: stencil.anchors ? [...stencil.anchors] : undefined,
      textBox: stencil.textBox ? { ...stencil.textBox } : undefined,
      keepAspect: stencil.keepAspect,
    },
    pwStyle: {
      fill: "var(--bg-elevated)",
      stroke: "var(--accent)",
      strokeWidth: 1.8,
      textColor: "var(--text-primary)",
      labelPosition: "bottom",
    },
  };
}
