"use client";

import { usePreferences, usePreferenceDefault } from "@/features/settings";
import { useEffect, useRef, useState, useCallback } from "react";
import { RotateCcw, SlidersHorizontal, Loader2, ZoomIn, ZoomOut, Network } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { VaultGraphData } from "@/contracts";
import { fetchVaultGraphApi } from "../../api";
import { ForceGraphSimulation, type SimNode } from "../../graph-engine";
import { useGraphPaint } from "./useGraphPaint";
import { GraphFilters } from "./GraphFilters";

interface VaultGraphViewProps {
  centerNoteId?: string | null;
  compact?: boolean;
  refreshSignal?: number;
  onOpenNoteById: (noteId: string) => void;
  onOpenGhostNote: (title: string) => void;
  onOpenDocument: (docId: string) => void;
  onClickTag?: (tag: string) => void;
}

export function VaultGraphView({
  centerNoteId = null,
  compact = false,
  refreshSignal = 0,
  onOpenNoteById,
  onOpenGhostNote,
  onOpenDocument,
  onClickTag,
}: VaultGraphViewProps) {
  const { t, theme } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const simRef = useRef<ForceGraphSimulation | null>(null);
  const sizeRef = useRef({ w: 300, h: 300 });
  const scheduleDrawRef = useRef<() => void>(() => {});

  const [loading, setLoading] = useState(true);
  const [graphData, setGraphData] = useState<VaultGraphData>({
    nodes: [],
    edges: [],
  });
  const [showFilters, setShowFilters] = useState(!compact);
  const [includeTags, setIncludeTags] = useState(!compact);
  const [includeDocuments, setIncludeDocuments] = useState(true);
  const [includeGhosts, setIncludeGhosts] = useState(true);
  const { graphShowOrphans, graphChargeStrength } = usePreferences().knowledgeWorkspaceSettings;
  const [includeOrphans, setIncludeOrphans] = usePreferenceDefault(graphShowOrphans);
  const [depth, setDepth] = useState(1);
  const [searchFilter, setSearchFilter] = useState("");
  const [repel, setRepel] = usePreferenceDefault(Math.round((compact ? 1500 : 2600) * (-graphChargeStrength / 180)));
  const [linkDist, setLinkDist] = useState(compact ? 70 : 95);

  const cameraRef = useRef({ x: 0, y: 0, zoom: compact ? 0.85 : 1 });
  const hoveredRef = useRef<SimNode | null>(null);
  const draggedRef = useRef<SimNode | null>(null);
  const panningRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    camX: number;
    camY: number;
    moved: boolean;
  }>({ active: false, startX: 0, startY: 0, camX: 0, camY: 0, moved: false });
  const searchRef = useRef(searchFilter);
  searchRef.current = searchFilter;
  const callbacksRef = useRef({
    onOpenNoteById,
    onOpenGhostNote,
    onOpenDocument,
    onClickTag,
  });
  callbacksRef.current = {
    onOpenNoteById,
    onOpenGhostNote,
    onOpenDocument,
    onClickTag,
  };

  // Reset camera to center whenever the active Local Graph note changes
  useEffect(() => {
    cameraRef.current = { x: 0, y: 0, zoom: compact ? 0.85 : 1 };
    scheduleDrawRef.current();
  }, [centerNoteId, compact]);

  // Close compact filter popover with Escape so it never blocks the small inspector
  useEffect(() => {
    if (!compact || !showFilters) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowFilters(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [compact, showFilters]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchVaultGraphApi({
      centerNoteId: centerNoteId || undefined,
      depth,
      includeTags,
      includeDocuments,
      includeGhosts,
      includeOrphans,
    })
      .then((data) => {
        if (!cancelled) setGraphData(data);
      })
      .catch(() => {
        if (!cancelled) setGraphData({ nodes: [], edges: [] });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    centerNoteId,
    depth,
    includeTags,
    includeDocuments,
    includeGhosts,
    includeOrphans,
    refreshSignal,
  ]);

  // Separate data updates from physics slider updates so dragging sliders never resets node refs
  useEffect(() => {
    hoveredRef.current = null;
    draggedRef.current = null;
    if (!simRef.current) {
      simRef.current = new ForceGraphSimulation(graphData, {
        repelStrength: repel,
        linkDistance: linkDist,
        centerStrength: 0.04,
      });
    } else {
      simRef.current.setData(graphData);
    }
    scheduleDrawRef.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graphData]);

  useEffect(() => {
    if (simRef.current) {
      simRef.current.setOptions({
        repelStrength: repel,
        linkDistance: linkDist,
      });
      scheduleDrawRef.current();
    }
  }, [repel, linkDist]);

  useEffect(() => {
    scheduleDrawRef.current();
  }, [searchFilter]);

  // Demand-driven Canvas 2D renderer (sleeps when simulation settles; zero per-frame layout reflows)
  useGraphPaint({
    canvasRef, containerRef, simRef, sizeRef, cameraRef, hoveredRef, searchRef, centerNoteId,
    compact, draggedRef, panningRef, scheduleDrawRef, theme,
  });

  const toWorld = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const cam = cameraRef.current;
    return {
      x: (sx - rect.width / 2 - cam.x) / cam.zoom,
      y: (sy - rect.height / 2 - cam.y) / cam.zoom,
    };
  }, []);

  // Keep active node drag / canvas pan alive even when cursor crosses floating controls
  useEffect(() => {
    const onWindowMove = (e: MouseEvent) => {
      const sim = simRef.current;
      if (!sim) return;

      if (draggedRef.current) {
        const world = toWorld(e.clientX, e.clientY);
        const dx = Math.abs(e.clientX - panningRef.current.startX);
        const dy = Math.abs(e.clientY - panningRef.current.startY);
        if (dx + dy > 4) panningRef.current.moved = true;
        draggedRef.current.x = world.x;
        draggedRef.current.y = world.y;
        sim.reheat(0.25);
        scheduleDrawRef.current();
        return;
      }

      if (panningRef.current.active) {
        const dx = e.clientX - panningRef.current.startX;
        const dy = e.clientY - panningRef.current.startY;
        if (Math.abs(dx) + Math.abs(dy) > 3) panningRef.current.moved = true;
        cameraRef.current.x = panningRef.current.camX + dx;
        cameraRef.current.y = panningRef.current.camY + dy;
        scheduleDrawRef.current();
      }
    };

    const onWindowUp = () => {
      const dragged = draggedRef.current;
      const wasPanning = panningRef.current.active;
      if (!dragged && !wasPanning) return;

      const moved = panningRef.current.moved;
      if (dragged) {
        dragged.pinned = false;
        draggedRef.current = null;
        if (!moved) {
          const cbs = callbacksRef.current;
          if (dragged.type === "note") {
            cbs.onOpenNoteById(dragged.id.replace(/^note:/, ""));
          } else if (dragged.type === "ghost") {
            cbs.onOpenGhostNote(dragged.label);
          } else if (dragged.type === "document" && dragged.documentId) {
            cbs.onOpenDocument(dragged.documentId);
          } else if (dragged.type === "tag") {
            cbs.onClickTag?.(dragged.label.replace(/^#/, ""));
          }
        }
      }
      panningRef.current.active = false;
      if (canvasRef.current) {
        canvasRef.current.style.cursor = hoveredRef.current ? "pointer" : "grab";
      }
      scheduleDrawRef.current();
    };

    window.addEventListener("mousemove", onWindowMove);
    window.addEventListener("mouseup", onWindowUp);
    return () => {
      window.removeEventListener("mousemove", onWindowMove);
      window.removeEventListener("mouseup", onWindowUp);
    };
  }, [toWorld]);

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const sim = simRef.current;
    if (!sim) return;
    const world = toWorld(e.clientX, e.clientY);
    const hit = sim.hitTest(world.x, world.y, cameraRef.current.zoom);
    if (hit) {
      draggedRef.current = hit;
      hit.pinned = true;
      sim.reheat(0.35);
      panningRef.current = {
        active: false,
        startX: e.clientX,
        startY: e.clientY,
        camX: cameraRef.current.x,
        camY: cameraRef.current.y,
        moved: false,
      };
      if (canvasRef.current) canvasRef.current.style.cursor = "grabbing";
    } else {
      panningRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        camX: cameraRef.current.x,
        camY: cameraRef.current.y,
        moved: false,
      };
      if (canvasRef.current) canvasRef.current.style.cursor = "grabbing";
    }
    scheduleDrawRef.current();
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const sim = simRef.current;
    if (!sim) return;
    if (draggedRef.current || panningRef.current.active) return;

    const world = toWorld(e.clientX, e.clientY);
    const hit = sim.hitTest(world.x, world.y, cameraRef.current.zoom);
    if (hoveredRef.current?.id !== hit?.id) {
      hoveredRef.current = hit;
      scheduleDrawRef.current();
    }
    if (canvasRef.current) {
      canvasRef.current.style.cursor = hit ? "pointer" : "grab";
    }
  };

  const zoomBy = (factor: number) => {
    const cam = cameraRef.current;
    const prevZoom = cam.zoom;
    const nextZoom = Math.max(0.22, Math.min(3.2, prevZoom * factor));
    const ratio = nextZoom / prevZoom;
    cam.zoom = nextZoom;
    cam.x *= ratio;
    cam.y *= ratio;
    scheduleDrawRef.current();
  };

  const resetView = () => {
    cameraRef.current = { x: 0, y: 0, zoom: compact ? 0.85 : 1 };
    simRef.current?.reheat(0.5);
    scheduleDrawRef.current();
  };

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden">
      <canvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => {
          if (!draggedRef.current && !panningRef.current.active) {
            hoveredRef.current = null;
            scheduleDrawRef.current();
          }
        }}
        className="block h-full w-full"
      />

      {!loading && graphData.nodes.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center">
          <Network
            className="h-7 w-7 opacity-40"
            style={{ color: "var(--text-muted)" }}
          />
          <p className="text-xs max-w-[240px]" style={{ color: "var(--text-muted)" }}>
            {t("graphEmpty")}
          </p>
        </div>
      )}

      {/* Top-right Controls */}
      <div className="absolute right-2.5 top-2.5 z-10 flex items-center gap-1">
        <button
          type="button"
          onClick={() => zoomBy(1.22)}
          className="rounded-lg border p-1.5 shadow-xs cursor-pointer hover:opacity-85"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
          title={t("graphZoomIn")}
          aria-label={t("graphZoomIn")}
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => zoomBy(0.82)}
          className="rounded-lg border p-1.5 shadow-xs cursor-pointer hover:opacity-85"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
          title={t("graphZoomOut")}
          aria-label={t("graphZoomOut")}
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={resetView}
          className="rounded-lg border p-1.5 shadow-xs cursor-pointer hover:opacity-85"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
          title={t("graphResetView")}
          aria-label={t("graphResetView")}
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setShowFilters((v) => !v)}
          className="rounded-lg border p-1.5 shadow-xs cursor-pointer hover:opacity-85"
          style={{
            backgroundColor: showFilters
              ? "var(--accent-soft)"
              : "var(--bg-elevated)",
            borderColor: showFilters ? "var(--accent)" : "var(--border-subtle)",
            color: showFilters ? "var(--accent)" : "var(--text-secondary)",
          }}
          title={t("vaultGraph")}
          aria-label={t("vaultGraph")}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Filter Popover */}
      {showFilters && (
        <GraphFilters {...{
          compact, searchFilter, setSearchFilter, t, centerNoteId, depth, setDepth,
          includeGhosts, setIncludeGhosts, includeDocuments, setIncludeDocuments, includeTags,
          setIncludeTags, includeOrphans, setIncludeOrphans, repel, setRepel, linkDist,
          setLinkDist,
        }} />
      )}

      {loading && (
        <div
          className="pointer-events-none absolute bottom-3 right-3 rounded-lg border px-2 py-1 text-[11px] flex items-center gap-1.5"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <Loader2 className="h-3 w-3 animate-spin" />
        </div>
      )}
    </div>
  );
}
