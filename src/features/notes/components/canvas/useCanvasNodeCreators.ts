"use client";

import { useCallback } from "react";
import { resolveShapeDefinition } from "@/core/shapes";
import type {
  CanvasArrowHead,
  CanvasNodeStyle,
  CanvasPathPoint,
  CanvasShapeType,
  HighlightItem,
  JsonCanvasData,
  JsonCanvasEdge,
  JsonCanvasNode,
  JsonCanvasSide,
  NoteItem,
} from "@/contracts";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import { getEffectiveNodeHeight } from "./canvas-geometry";
import { makeCanvasId } from "./canvas-prefs";
import { buildCustomStencilSnapshot, cloneCustomStencil } from "./shapes/stencil-renderer";
import { getShapeMeta } from "./canvas-shape-catalog";
import type { ScratchpadItem } from "./canvas-scratchpad";
import type { CustomLibraryStencil } from "./engine/custom-stencils";
import { createDefaultTableNode } from "./engine/geometry-helpers";

interface UseCanvasNodeCreatorsOptions {
  locale: "vi" | "en";
  activeLayerId: string;
  defaultEdgeStyle?: "bezier" | "straight" | "orthogonal";
  getViewportCenter: () => { x: number; y: number };
  mutateData: (
    updater: (prev: JsonCanvasData) => JsonCanvasData,
    opts?: { recordHistory?: boolean }
  ) => void;
  setSelectedNodeIds: (ids: Set<string>) => void;
  setSelectedEdgeId: (id: string | null) => void;
  setEditingNodeId: (id: string | null) => void;
}

export function useCanvasNodeCreators({
  locale,
  activeLayerId,
  defaultEdgeStyle = "orthogonal",
  getViewportCenter,
  mutateData,
  setSelectedNodeIds,
  setSelectedEdgeId,
  setEditingNodeId,
}: UseCanvasNodeCreatorsOptions) {
  const selectCreated = useCallback(
    (id: string, startEditing = false) => {
      setSelectedNodeIds(new Set([id]));
      setSelectedEdgeId(null);
      if (startEditing) setEditingNodeId(id);
    },
    [setSelectedNodeIds, setSelectedEdgeId, setEditingNodeId]
  );

  const addTextNodeAt = useCallback(
    (pos?: { x: number; y: number }, initialText = "") => {
      const c = pos ?? getViewportCenter();
      const node: JsonCanvasNode = {
        id: makeCanvasId("node"),
        type: "text",
        x: Math.round(c.x - 140),
        y: Math.round(c.y - 80),
        width: 280,
        height: 160,
        text: initialText,
        pwLayerId: activeLayerId,
      };
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      selectCreated(node.id, true);
      return node;
    },
    [activeLayerId, getViewportCenter, mutateData, selectCreated]
  );

  const addShapeNodeAt = useCallback(
    (
      shape: CanvasShapeType,
      pos?: { x: number; y: number },
      customSize?: { width: number; height: number }
    ) => {
      const meta = getShapeMeta(shape);
      const regDef = resolveShapeDefinition(shape);
      const w = Math.max(40, Math.round(customSize?.width ?? meta?.defaultW ?? 200));
      const h = Math.max(32, Math.round(customSize?.height ?? meta?.defaultH ?? 100));
      const c = pos ?? getViewportCenter();
      // Embed portable stencil snapshot when inserting a declarative/pack shape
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
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      selectCreated(node.id, !meta?.defaultText);
      return node;
    },
    [activeLayerId, getViewportCenter, mutateData, selectCreated]
  );

  const addScratchpadItemAt = useCallback(
    (item: ScratchpadItem, pos?: { x: number; y: number }) => {
      const c = pos ?? getViewportCenter();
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
        mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, ...createdNodes] }));
        setSelectedNodeIds(new Set(createdNodes.map((n) => n.id)));
        setSelectedEdgeId(null);
        return createdNodes[0];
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
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      selectCreated(node.id, false);
      return node;
    },
    [activeLayerId, getViewportCenter, mutateData, selectCreated, setSelectedEdgeId, setSelectedNodeIds]
  );

  const addStrokeNode = useCallback(
    (payload: {
      kind: "freehand" | "line";
      x: number;
      y: number;
      width: number;
      height: number;
      points: CanvasPathPoint[];
      style?: CanvasNodeStyle;
      startArrow?: CanvasArrowHead;
      endArrow?: CanvasArrowHead;
    }) => {
      const node: JsonCanvasNode = {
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
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      selectCreated(node.id, false);
      return node;
    },
    [activeLayerId, mutateData, selectCreated]
  );

  const addGroupNodeAt = useCallback(
    (pos?: { x: number; y: number }) => {
      const c = pos ?? getViewportCenter();
      const node: JsonCanvasNode = {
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
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      selectCreated(node.id, false);
      return node;
    },
    [activeLayerId, getViewportCenter, locale, mutateData, selectCreated]
  );

  const addNoteNodeAt = useCallback(
    (note: NoteItem, pos?: { x: number; y: number }) => {
      const c = pos ?? getViewportCenter();
      const node: JsonCanvasNode = {
        id: makeCanvasId("note"),
        type: "file",
        x: Math.round(c.x - 160),
        y: Math.round(c.y - 120),
        width: 320,
        height: 240,
        file: `${note.title || "Note"}.md`,
        pwNoteId: note.id,
        pwLayerId: activeLayerId,
      };
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      selectCreated(node.id, false);
      return node;
    },
    [activeLayerId, getViewportCenter, mutateData, selectCreated]
  );

  const addDocNodeAt = useCallback(
    (doc: VaultDocSummary, pos?: { x: number; y: number }, unitIndex?: number) => {
      const c = pos ?? getViewportCenter();
      const node: JsonCanvasNode = {
        id: makeCanvasId("doc"),
        type: "file",
        x: Math.round(c.x - 150),
        y: Math.round(c.y - 80),
        width: 300,
        height: 155,
        file: doc.title,
        label: unitIndex ? `${doc.title} · #${unitIndex}` : doc.title,
        pwDocId: doc.id,
        pwUnitIndex: unitIndex,
        pwLayerId: activeLayerId,
      };
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      selectCreated(node.id, false);
      return node;
    },
    [activeLayerId, getViewportCenter, mutateData, selectCreated]
  );

  const addHighlightNodeAt = useCallback(
    (hl: HighlightItem, pos?: { x: number; y: number }) => {
      const c = pos ?? getViewportCenter();
      const snippet = hl.note?.trim()
        ? `> ${hl.selectedText}\n\n${hl.note}`
        : `> ${hl.selectedText}`;
      const node: JsonCanvasNode = {
        id: makeCanvasId("hl"),
        type: "text",
        x: Math.round(c.x - 155),
        y: Math.round(c.y - 95),
        width: 310,
        height: 190,
        text: snippet,
        label: hl.documentTitle
          ? `${hl.documentTitle}${hl.unitLabel ? ` · ${hl.unitLabel}` : ""}`
          : hl.unitLabel || undefined,
        pwHighlightId: hl.id,
        pwHighlightColor: hl.color,
        pwDocId: hl.documentId,
        pwUnitIndex: hl.unitIndex ?? undefined,
        pwLayerId: activeLayerId,
      };
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      selectCreated(node.id, false);
      return node;
    },
    [activeLayerId, getViewportCenter, mutateData, selectCreated]
  );

  const addLinkNodeAt = useCallback(
    (url: string, pos?: { x: number; y: number }) => {
      const trimmed = url.trim();
      if (!trimmed) return null;
      const safeUrl = /^https?:\/\//i.test(trimmed)
        ? trimmed
        : `https://${trimmed}`;
      const c = pos ?? getViewportCenter();
      const node: JsonCanvasNode = {
        id: makeCanvasId("lnk"),
        type: "link",
        x: Math.round(c.x - 150),
        y: Math.round(c.y - 70),
        width: 300,
        height: 136,
        url: safeUrl,
        pwLayerId: activeLayerId,
      };
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      selectCreated(node.id, false);
      return node;
    },
    [activeLayerId, getViewportCenter, mutateData, selectCreated]
  );

  const addImageNodeAt = useCallback(
    (assetUrl: string, fileName: string, pos?: { x: number; y: number }) => {
      const c = pos ?? getViewportCenter();
      const node: JsonCanvasNode = {
        id: makeCanvasId("img"),
        type: "file",
        x: Math.round(c.x - 160),
        y: Math.round(c.y - 115),
        width: 320,
        height: 230,
        file: fileName,
        label: fileName,
        pwAssetUrl: assetUrl,
        pwLayerId: activeLayerId,
      };
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      selectCreated(node.id, false);
      return node;
    },
    [activeLayerId, getViewportCenter, mutateData, selectCreated]
  );

  /**
   * Draw.io signature feature: clicking one of the 4 hover directional arrows
   * clones the shape in that direction and connects it with a clean orthogonal edge!
   */
  const quickCloneFromNode = useCallback(
    (source: JsonCanvasNode, side: JsonCanvasSide) => {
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
      const opposite: Record<JsonCanvasSide, JsonCanvasSide> = {
        top: "bottom",
        bottom: "top",
        left: "right",
        right: "left",
      };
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
        toSide: opposite[side],
        toEnd: "arrow",
        pwPathStyle: source.pwShape ? defaultEdgeStyle : "bezier",
        pwRounded: true,
      };
      mutateData((prev) => ({
        ...prev,
        nodes: [...prev.nodes, newNode],
        edges: [...prev.edges, newEdge],
      }));
      selectCreated(newNode.id, true);
      return newNode;
    },
    [activeLayerId, defaultEdgeStyle, mutateData, selectCreated]
  );

  const addCustomStencilAt = useCallback(
    (stencil: CustomLibraryStencil, pos?: { x: number; y: number }) => {
      const c = pos ?? getViewportCenter();
      const node: JsonCanvasNode = {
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
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      selectCreated(node.id, false);
      return node;
    },
    [activeLayerId, getViewportCenter, mutateData, selectCreated]
  );

  const addTableNodeAt = useCallback(
    (pos?: { x: number; y: number }) => {
      const c = pos ?? getViewportCenter();
      const node = createDefaultTableNode(
        makeCanvasId("tbl"),
        c,
        activeLayerId,
        locale
      );
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      selectCreated(node.id, false);
      return node;
    },
    [activeLayerId, getViewportCenter, locale, mutateData, selectCreated]
  );

  return {
    addTextNodeAt,
    addShapeNodeAt,
    addScratchpadItemAt,
    addCustomStencilAt,
    addTableNodeAt,
    addStrokeNode,
    addGroupNodeAt,
    addNoteNodeAt,
    addDocNodeAt,
    addHighlightNodeAt,
    addLinkNodeAt,
    addImageNodeAt,
    quickCloneFromNode,
  };
}
