"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Hand, LocateFixed, ZoomIn, ZoomOut } from "lucide-react";
import type { Locale, TranslationKey } from "@/lib/i18n/translations";

const MIN_ZOOM = 0.01;
const MAX_ZOOM = 3.0;
const MAX_FIT_ZOOM = 1.5;
const FIT_PADDING = 28;

export interface MermaidNodeClickInfo {
  domId: string | null;
  rawText: string;
}

function normalizeText(text: string): string {
  return text.replace(/^✓\s*/, "").replace(/\s+/g, " ").trim().toLowerCase();
}

function measureSvgDimensions(svgEl: SVGSVGElement): {
  width: number;
  height: number;
} {
  const vb = svgEl.viewBox?.baseVal;
  if (vb && vb.width > 0 && vb.height > 0) {
    return { width: vb.width, height: vb.height };
  }
  const wAttr = parseFloat(svgEl.getAttribute("width") || "0");
  const hAttr = parseFloat(svgEl.getAttribute("height") || "0");
  if (wAttr > 0 && hAttr > 0) {
    return { width: wAttr, height: hAttr };
  }
  try {
    const bbox = svgEl.getBBox();
    if (bbox.width > 0 && bbox.height > 0) {
      return { width: bbox.width, height: bbox.height };
    }
  } catch {
    // getBBox can throw if element is hidden
  }
  const rect = svgEl.getBoundingClientRect();
  return {
    width: rect.width > 0 ? rect.width : 640,
    height: rect.height > 0 ? rect.height : 360,
  };
}

export function useSvgNodeVisualStates(params: {
  hostRef: React.RefObject<HTMLDivElement | null>;
  svg: string;
  occlusionMode: boolean;
  selectedLabel: string | null;
  selectedDomId: string | null;
  searchQuery: string;
  onSearchMatchCountChange?: (count: number) => void;
}) {
  const {
    hostRef,
    svg,
    occlusionMode,
    selectedLabel,
    selectedDomId,
    searchQuery,
    onSearchMatchCountChange,
  } = params;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const nodes = host.querySelectorAll<SVGGElement>(".node, .mindmap-node");
    const q = searchQuery.trim().toLowerCase();
    const hasSearch = q.length >= 2;
    const normSelected = selectedLabel ? normalizeText(selectedLabel) : null;
    let matches = 0;

    nodes.forEach((nodeEl) => {
      const rawText = (nodeEl.textContent || "").replace(/\s+/g, " ").trim();
      const norm = normalizeText(rawText);
      const domId = nodeEl.getAttribute("id");

      nodeEl.classList.remove(
        "pw-mmd-selected",
        "pw-mmd-match",
        "pw-mmd-dim",
        "pw-mmd-occluded",
        "pw-mmd-revealed"
      );

      if (occlusionMode) {
        if (/^\?\s*#\d+$/.test(rawText)) {
          nodeEl.classList.add("pw-mmd-occluded");
        } else if (rawText.startsWith("✓")) {
          nodeEl.classList.add("pw-mmd-revealed");
        }
      }

      if (hasSearch) {
        if (norm.includes(q)) {
          nodeEl.classList.add("pw-mmd-match");
          matches += 1;
        } else {
          nodeEl.classList.add("pw-mmd-dim");
        }
      }

      if (!occlusionMode && (selectedDomId || normSelected)) {
        const isSel =
          (selectedDomId && domId === selectedDomId) ||
          (normSelected && norm === normSelected);
        if (isSel) {
          nodeEl.classList.add("pw-mmd-selected");
        }
      }
    });

    onSearchMatchCountChange?.(hasSearch ? matches : 0);
  }, [
    hostRef,
    svg,
    occlusionMode,
    selectedLabel,
    selectedDomId,
    searchQuery,
    onSearchMatchCountChange,
  ]);
}

function useStagePanDrag(params: {
  hostRef: React.RefObject<HTMLDivElement | null>;
  transform: { x: number; y: number; scale: number };
  transformRef: React.RefObject<{ x: number; y: number; scale: number }>;
  setTransform: React.Dispatch<React.SetStateAction<{ x: number; y: number; scale: number }>>;
  onNodeClick: (info: MermaidNodeClickInfo) => void;
}) {
  const { hostRef, transform, transformRef, setTransform, onNodeClick } = params;
  const [isDragging, setIsDragging] = useState(false);
  const dragRafRef = useRef<number | null>(null);
  const pendingDragPosRef = useRef<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (dragRafRef.current !== null) cancelAnimationFrame(dragRafRef.current);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement | null)?.closest("[data-mmd-hud]")) return;
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: transform.x,
      origY: transform.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) > 4) {
      d.moved = true;
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore pointer capture issues
      }
    }
    if (d.moved) {
      pendingDragPosRef.current = { x: d.origX + dx, y: d.origY + dy };
      if (dragRafRef.current === null) {
        dragRafRef.current = requestAnimationFrame(() => {
          dragRafRef.current = null;
          const pos = pendingDragPosRef.current;
          const host = hostRef.current;
          if (!pos || !host) return;
          host.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0) scale(${transformRef.current.scale})`;
        });
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (dragRafRef.current !== null) {
      cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = null;
    }
    if (pendingDragPosRef.current) {
      const pos = pendingDragPosRef.current;
      pendingDragPosRef.current = null;
      setTransform((prev) => ({ ...prev, x: pos.x, y: pos.y }));
    }
    if (isDragging) setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (!d || d.moved) return;

    const nodeEl = (e.target as HTMLElement | null)?.closest(".node, .mindmap-node");
    if (!nodeEl) return;
    const rawText = (nodeEl.textContent || "").replace(/\s+/g, " ").trim();
    if (!rawText) return;
    onNodeClick({ domId: nodeEl.getAttribute("id"), rawText });
  };

  return { isDragging, handlePointerDown, handlePointerMove, handlePointerUp };
}

export function useMermaidStageTransform(params: {
  svg: string;
  diagramKey: string;
  stageClassName: string;
  onNodeClick: (info: MermaidNodeClickInfo) => void;
}) {
  const { svg, diagramKey, stageClassName, onNodeClick } = params;
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [transform, setTransform] = useState({ x: 24, y: 24, scale: 1 });
  const transformRef = useRef(transform);
  transformRef.current = transform;

  useLayoutEffect(() => {
    const root = hostRef.current?.querySelector("svg");
    const box = root?.viewBox.baseVal;
    if (!root || !box || box.width <= 0 || box.height <= 0) return;
    const host = hostRef.current;
    if (!host) return;
    host.style.setProperty("--diagram-width", box.width + "px");
    host.style.setProperty("--diagram-height", box.height + "px");
    return () => {
      host.style.removeProperty("--diagram-width");
      host.style.removeProperty("--diagram-height");
    };
  }, [svg]);

  const fitToView = useCallback(() => {
    const vp = viewportRef.current;
    const svgEl = hostRef.current?.querySelector("svg");
    if (!vp || !svgEl) return;
    const vpW = vp.clientWidth;
    const vpH = vp.clientHeight;
    if (vpW <= 0 || vpH <= 0) return;
    const { width: svgW, height: svgH } = measureSvgDimensions(svgEl);
    const availW = Math.max(1, vpW - FIT_PADDING * 2);
    const availH = Math.max(1, vpH - FIT_PADDING - 52);
    const scale = Math.min(availW / svgW, availH / svgH, MAX_FIT_ZOOM);
    const x = Math.round((vpW - svgW * scale) / 2);
    const y = Math.round(FIT_PADDING + (availH - svgH * scale) / 2);
    setTransform({ x, y, scale });
  }, []);

  const resetActualSize = useCallback(() => {
    const vp = viewportRef.current;
    const svgEl = hostRef.current?.querySelector("svg");
    if (!vp || !svgEl) {
      setTransform({ x: 24, y: 24, scale: 1 });
      return;
    }
    const { width: svgW, height: svgH } = measureSvgDimensions(svgEl);
    setTransform({
      x: Math.round((vp.clientWidth - svgW) / 2),
      y: Math.round((vp.clientHeight - svgH) / 2),
      scale: 1,
    });
  }, []);

  const zoomBy = useCallback((factor: number, anchor?: { x: number; y: number }) => {
    const vp = viewportRef.current;
    setTransform((prev) => {
      const floor = Math.min(prev.scale, MIN_ZOOM);
      const nextScale = Math.max(floor, Math.min(MAX_ZOOM, prev.scale * factor));
      if (nextScale === prev.scale) return prev;
      const cx = anchor ? anchor.x : (vp?.clientWidth ?? 400) / 2;
      const cy = anchor ? anchor.y : (vp?.clientHeight ?? 300) / 2;
      const ratio = nextScale / prev.scale;
      return {
        scale: nextScale,
        x: cx - (cx - prev.x) * ratio,
        y: cy - (cy - prev.y) * ratio,
      };
    });
  }, []);

  const hasSvg = Boolean(svg);
  useEffect(() => {
    if (!hasSvg) return;
    const raf = requestAnimationFrame(() => fitToView());
    const vp = viewportRef.current;
    if (!vp || typeof ResizeObserver === "undefined") {
      return () => cancelAnimationFrame(raf);
    }
    let resizeRaf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => fitToView());
    });
    ro.observe(vp);
    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(resizeRaf);
      ro.disconnect();
    };
  }, [diagramKey, hasSvg, stageClassName, fitToView]);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const rect = vp.getBoundingClientRect();
      const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
      zoomBy(factor, { x: e.clientX - rect.left, y: e.clientY - rect.top });
    };
    vp.addEventListener("wheel", onWheel, { passive: false });
    return () => vp.removeEventListener("wheel", onWheel);
  }, [zoomBy]);

  const pan = useStagePanDrag({
    hostRef,
    transform,
    transformRef,
    setTransform,
    onNodeClick,
  });

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement | null)?.closest("[data-mmd-hud], .node, .mindmap-node")) {
      return;
    }
    fitToView();
  };

  return {
    viewportRef,
    hostRef,
    transform,
    fitToView,
    resetActualSize,
    zoomBy,
    handleDoubleClick,
    ...pan,
  };
}

export function MermaidStageHud({
  locale,
  t,
  occlusionMode,
  scale,
  onZoomBy,
  onResetActualSize,
  onFitToView,
}: {
  locale: Locale;
  t: (key: TranslationKey) => string;
  occlusionMode: boolean;
  scale: number;
  onZoomBy: (factor: number) => void;
  onResetActualSize: () => void;
  onFitToView: () => void;
}) {
  return (
    <>
      <div
        data-mmd-hud="true"
        className="pointer-events-none absolute bottom-2.5 left-2.5 hidden sm:inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[10px]"
        style={{
          backgroundColor: "color-mix(in srgb, var(--bg-elevated) 94%, transparent)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
        }}
      >
        <Hand className="h-3 w-3 shrink-0" />
        <span>
          {occlusionMode
            ? locale === "vi"
              ? "Bấm các nút ? #N để lật đáp án · Kéo để di chuyển"
              : "Click ? #N nodes to reveal · Drag to pan"
            : t("mapStageHint")}
        </span>
      </div>

      <div
        data-mmd-hud="true"
        className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-0.5 rounded-lg border p-0.5 shadow-sm text-[10.5px]"
        style={{
          backgroundColor: "color-mix(in srgb, var(--bg-elevated) 96%, transparent)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-secondary)",
        }}
      >
        <button
          type="button"
          onClick={() => onZoomBy(1 / 1.2)}
          className="rounded-md p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
          title={locale === "vi" ? "Thu nhỏ" : "Zoom out"}
          aria-label={locale === "vi" ? "Thu nhỏ" : "Zoom out"}
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onResetActualSize}
          className="rounded-md px-1.5 py-1 font-mono text-[10.5px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer transition-colors min-w-[44px] text-center"
          title={locale === "vi" ? "Đặt lại 100%" : "Reset to 100%"}
        >
          {Math.round(scale * 100)}%
        </button>

        <button
          type="button"
          onClick={() => onZoomBy(1.2)}
          className="rounded-md p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
          title={locale === "vi" ? "Phóng to" : "Zoom in"}
          aria-label={locale === "vi" ? "Phóng to" : "Zoom in"}
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>

        <div
          className="mx-0.5 h-3.5 w-px"
          style={{ backgroundColor: "var(--border-subtle)" }}
        />

        <button
          type="button"
          onClick={onFitToView}
          className="rounded-md p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
          title={t("mapFitView")}
          aria-label={t("mapFitView")}
        >
          <LocateFixed className="h-3.5 w-3.5" />
        </button>
      </div>
    </>
  );
}
