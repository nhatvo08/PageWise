"use client";

import { useMemo, type CSSProperties } from "react";
import type { CanvasDiagramSettings, CanvasLayer, JsonCanvasData } from "@/contracts";
import type { TranslationKey } from "@/lib/i18n/translations";
import type { DropHitTarget } from "./canvas-drop-helpers";
import { buildStrokeSvgPath } from "./canvas-freehand";
import type { CanvasToolMode } from "./canvas-prefs";
import type { CanvasCamera } from "./canvas-geometry";
import {
  cullNodesToViewport,
  getPanViewport,
  getZoomLod,
} from "./canvas-viewport";
import { getCollapsedHiddenNodeIds } from "./engine/container";
import { isHiddenByTags } from "./engine/tags";

export function useCanvasStageVisibility({
  data,
  cam,
  boardSize,
  selectedNodeIds,
  editingNodeId,
  activeSearchNodeId,
  hiddenLayerIds,
}: {
  data: JsonCanvasData;
  cam: CanvasCamera;
  boardSize: { width: number; height: number };
  selectedNodeIds: Set<string>;
  editingNodeId: string | null;
  activeSearchNodeId: string | null;
  hiddenLayerIds: Set<string>;
}) {
  const { x, y, width, height } = getPanViewport(cam, boardSize);
  const viewportRect = useMemo(() => ({ x, y, width, height }), [x, y, width, height]);
  const lod = useMemo(() => getZoomLod(cam.zoom), [cam.zoom]);

  const hiddenTags = useMemo(
    () => new Set(data.pwHiddenTags ?? []),
    [data.pwHiddenTags]
  );
  const collapsedHidden = useMemo(
    () => getCollapsedHiddenNodeIds(data.nodes),
    [data.nodes]
  );
  const hiddenNodeIds = useMemo(() => {
    if (collapsedHidden.size === 0 && hiddenTags.size === 0) return undefined;
    const set = new Set<string>(collapsedHidden);
    if (hiddenTags.size > 0) {
      for (const n of data.nodes) {
        if (isHiddenByTags(n, hiddenTags)) set.add(n.id);
      }
    }
    return set;
  }, [collapsedHidden, hiddenTags, data.nodes]);

  const visibleNodes = useMemo(() => {
    const keepIds = new Set<string>(selectedNodeIds);
    if (editingNodeId) keepIds.add(editingNodeId);
    if (activeSearchNodeId) keepIds.add(activeSearchNodeId);
    const culled = cullNodesToViewport(data.nodes, viewportRect, {
      keepIds,
      hiddenLayerIds,
    });
    if (!hiddenNodeIds || hiddenNodeIds.size === 0) return culled;
    return culled.filter((n) => !hiddenNodeIds.has(n.id));
  }, [
    data.nodes,
    selectedNodeIds,
    editingNodeId,
    activeSearchNodeId,
    viewportRect,
    hiddenLayerIds,
    hiddenNodeIds,
  ]);

  return { viewportRect, lod, hiddenTags, hiddenNodeIds, visibleNodes };
}

export function buildStageGridStyle(
  diagram: CanvasDiagramSettings | undefined,
  cam: CanvasCamera
): CSSProperties {
  const gridStyle = diagram?.gridStyle ?? "dot";
  const gridSizePx = (diagram?.gridSize ?? 20) * cam.zoom;
  const gridLineColor = diagram?.gridColor || "var(--border-subtle)";
  const gridDotColor = diagram?.gridColor || "var(--border-strong)";
  const gridBgImage =
    gridStyle === "none"
      ? "none"
      : gridStyle === "line"
        ? `linear-gradient(to right, ${gridLineColor} 1px, transparent 1px), linear-gradient(to bottom, ${gridLineColor} 1px, transparent 1px)`
        : `radial-gradient(circle, ${gridDotColor} 1px, transparent 1px)`;

  return {
    backgroundColor: diagram?.backgroundColor || "var(--bg-primary)",
    backgroundImage: gridBgImage,
    backgroundSize: `${gridSizePx}px ${gridSizePx}px`,
    backgroundPosition: `${cam.x}px ${cam.y}px`,
  };
}

export function computeStageCursorClass(
  toolMode: CanvasToolMode,
  isPanning: boolean
): string {
  if (toolMode === "pan") {
    return isPanning ? "cursor-grabbing" : "cursor-grab";
  }
  if (toolMode === "pen" || toolMode === "line" || toolMode === "shape") {
    return "cursor-crosshair";
  }
  return "cursor-default";
}

export function CanvasStageDrawPreview({
  drawPreview,
}: {
  drawPreview: {
    kind: "pen" | "line" | "shape";
    points: Array<{ x: number; y: number }>;
  } | null;
}) {
  if (!drawPreview || drawPreview.points.length < 2) return null;
  return (
    <svg
      className="pointer-events-none absolute inset-0 overflow-visible"
      style={{ width: 1, height: 1, zIndex: 99995 }}
    >
      {drawPreview.kind === "shape" ? (
        <rect
          x={Math.min(drawPreview.points[0].x, drawPreview.points[1].x)}
          y={Math.min(drawPreview.points[0].y, drawPreview.points[1].y)}
          width={Math.abs(drawPreview.points[1].x - drawPreview.points[0].x)}
          height={Math.abs(drawPreview.points[1].y - drawPreview.points[0].y)}
          rx={8}
          fill="var(--accent-soft)"
          stroke="var(--accent)"
          strokeWidth={2}
          strokeDasharray="6 4"
        />
      ) : (
        <path
          d={buildStrokeSvgPath(drawPreview.points, drawPreview.kind === "pen")}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

export function CanvasStageHudNotices({
  activeLayerObj,
  dropTarget,
  isEmpty,
  locale,
  t,
}: {
  activeLayerObj?: CanvasLayer;
  dropTarget: DropHitTarget | null;
  isEmpty: boolean;
  locale: string;
  t: (key: TranslationKey) => string;
}) {
  return (
    <>
      {activeLayerObj && (!activeLayerObj.visible || activeLayerObj.locked) && (
        <div
          className="pointer-events-none absolute left-3 top-3 z-30 rounded-full border px-2.5 py-1 text-[10.5px] font-semibold shadow-sm"
          style={{
            backgroundColor: "color-mix(in srgb, var(--bg-elevated) 92%, transparent)",
            borderColor: activeLayerObj.locked ? "#f59e0b" : "var(--border-strong)",
            color: activeLayerObj.locked ? "#f59e0b" : "var(--text-muted)",
          }}
        >
          {activeLayerObj.locked
            ? locale === "vi"
              ? `Lớp "${activeLayerObj.name}" đang bị khóa`
              : `Layer "${activeLayerObj.name}" is locked`
            : locale === "vi"
              ? `Lớp "${activeLayerObj.name}" đang bị ẩn`
              : `Layer "${activeLayerObj.name}" is hidden`}
        </div>
      )}

      {dropTarget?.kind === "edge" && (
        <div
          className="pointer-events-none absolute left-1/2 top-4 z-40 -translate-x-1/2 rounded-full border px-3 py-1 text-[11px] font-semibold shadow-lg"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "#10b981",
            color: "#10b981",
          }}
        >
          {t("canvasSplitEdge")}
        </div>
      )}

      {dropTarget?.kind === "node" && (
        <div
          className="pointer-events-none absolute left-1/2 top-4 z-40 -translate-x-1/2 rounded-full border px-3 py-1 text-[11px] font-semibold shadow-lg"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "#10b981",
            color: "#10b981",
          }}
        >
          {t("canvasReplaceShape")}
        </div>
      )}

      {isEmpty && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div
            className="rounded-2xl border px-5 py-3 text-center text-xs shadow-sm"
            style={{
              backgroundColor:
                "color-mix(in srgb, var(--bg-elevated) 90%, transparent)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
          >
            {t("canvasEmptyTitle")}
          </div>
        </div>
      )}
    </>
  );
}
