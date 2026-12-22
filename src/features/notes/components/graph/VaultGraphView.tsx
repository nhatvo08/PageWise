"use client";

import { usePreferences, usePreferenceDefault } from "@/features/settings";
import { useEffect, useRef, useState, useCallback } from "react";
import {
  RotateCcw,
  Search,
  SlidersHorizontal,
  Loader2,
  ZoomIn,
  ZoomOut,
  Network,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { VaultGraphData } from "@/contracts";
import { fetchVaultGraphApi } from "../../api";
import { ForceGraphSimulation, type SimNode } from "../../graph-engine";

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
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;

    const readThemeColors = () => {
      const cs = getComputedStyle(document.documentElement);
      return {
        bg: cs.getPropertyValue("--bg-primary").trim() || "#0b0d11",
        accent: cs.getPropertyValue("--accent").trim() || "#8db4ff",
        text: cs.getPropertyValue("--text-primary").trim() || "#f2f4f8",
        muted: cs.getPropertyValue("--text-muted").trim() || "#667085",
        border: cs.getPropertyValue("--border-strong").trim() || "#2b3447",
      };
    };

    let colors = readThemeColors();

    const draw = () => {
      rafId = 0;
      const sim = simRef.current;
      const { w, h } = sizeRef.current;
      const stillSimulating = sim ? sim.tick() : false;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = colors.bg;
      ctx.fillRect(0, 0, w, h);

      if (sim) {
        const cam = cameraRef.current;
        ctx.save();
        ctx.translate(w / 2 + cam.x, h / 2 + cam.y);
        ctx.scale(cam.zoom, cam.zoom);

        const hovered = hoveredRef.current;
        const q = searchRef.current.trim().toLowerCase();

        const connectedIds = new Set<string>();
        if (hovered) {
          connectedIds.add(hovered.id);
          for (const e of sim.edges) {
            if (e.source.id === hovered.id) connectedIds.add(e.target.id);
            if (e.target.id === hovered.id) connectedIds.add(e.source.id);
          }
        }

        // 1. Draw edges
        for (const e of sim.edges) {
          const isHighlighted =
            hovered &&
            (e.source.id === hovered.id || e.target.id === hovered.id);
          ctx.beginPath();
          ctx.moveTo(e.source.x, e.source.y);
          ctx.lineTo(e.target.x, e.target.y);
          ctx.strokeStyle = isHighlighted
            ? colors.accent
            : e.type === "tag"
              ? "rgba(138, 134, 125, 0.25)"
              : colors.border;
          ctx.globalAlpha = hovered ? (isHighlighted ? 0.9 : 0.14) : 0.55;
          ctx.lineWidth = isHighlighted ? 1.8 / cam.zoom : 1 / cam.zoom;
          if (e.type === "embed") {
            ctx.setLineDash([4 / cam.zoom, 3 / cam.zoom]);
          } else {
            ctx.setLineDash([]);
          }
          ctx.stroke();
        }
        ctx.setLineDash([]);

        // 2. Draw nodes
        for (const node of sim.nodes) {
          const isCenter = centerNoteId && node.id === `note:${centerNoteId}`;
          const matchesSearch = q && node.label.toLowerCase().includes(q);
          const dimmed =
            (hovered && !connectedIds.has(node.id)) || (q && !matchesSearch);

          ctx.globalAlpha = dimmed ? 0.18 : 1;

          if (node.type === "document") {
            const s = node.radius;
            ctx.beginPath();
            ctx.moveTo(node.x, node.y - s);
            ctx.lineTo(node.x + s, node.y);
            ctx.lineTo(node.x, node.y + s);
            ctx.lineTo(node.x - s, node.y);
            ctx.closePath();
            ctx.fillStyle = "#d97706";
            ctx.fill();
          } else if (node.type === "tag") {
            ctx.beginPath();
            ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
            ctx.fillStyle = "#7c3aed";
            ctx.fill();
          } else if (node.type === "ghost") {
            ctx.beginPath();
            ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
            ctx.fillStyle = colors.bg;
            ctx.fill();
            ctx.strokeStyle = colors.muted;
            ctx.lineWidth = 1.4 / cam.zoom;
            ctx.setLineDash([3 / cam.zoom, 2 / cam.zoom]);
            ctx.stroke();
            ctx.setLineDash([]);
          } else {
            ctx.beginPath();
            ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
            ctx.fillStyle = isCenter ? "#2563eb" : colors.accent;
            ctx.fill();
          }

          if (isCenter || matchesSearch || hovered?.id === node.id) {
            ctx.beginPath();
            ctx.arc(node.x, node.y, node.radius + 3 / cam.zoom, 0, Math.PI * 2);
            ctx.strokeStyle = colors.accent;
            ctx.lineWidth = 1.6 / cam.zoom;
            ctx.stroke();
          }

          const showLabel =
            cam.zoom >= (compact ? 0.65 : 0.72) ||
            hovered?.id === node.id ||
            isCenter ||
            matchesSearch ||
            node.degree >= 3;

          if (showLabel) {
            ctx.font = `${isCenter || hovered?.id === node.id ? "600 " : ""}${Math.max(
              9,
              11 / Math.sqrt(cam.zoom)
            )}px ui-sans-serif, system-ui, sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "top";
            ctx.fillStyle = colors.text;
            const label =
              node.label.length > 26
                ? `${node.label.slice(0, 24)}…`
                : node.label;
            ctx.fillText(label, node.x, node.y + node.radius + 4 / cam.zoom);
          }
        }

        ctx.restore();
      }

      if (stillSimulating || draggedRef.current || panningRef.current.active) {
        rafId = requestAnimationFrame(draw);
      }
    };

    const scheduleDraw = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(draw);
      }
    };
    scheduleDrawRef.current = scheduleDraw;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      sizeRef.current = { w: Math.max(1, rect.width), h: Math.max(1, rect.height) };
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      colors = readThemeColors();
      scheduleDraw();
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    // Native non-passive wheel listener for smooth cursor-centered zoom
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const cam = cameraRef.current;
      const prevZoom = cam.zoom;
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      const nextZoom = Math.max(0.22, Math.min(3.2, prevZoom * factor));
      const worldX = (sx - rect.width / 2 - cam.x) / prevZoom;
      const worldY = (sy - rect.height / 2 - cam.y) / prevZoom;
      cam.zoom = nextZoom;
      cam.x = sx - rect.width / 2 - worldX * nextZoom;
      cam.y = sy - rect.height / 2 - worldY * nextZoom;
      scheduleDraw();
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      canvas.removeEventListener("wheel", onWheel);
    };
  }, [centerNoteId, compact, theme]);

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
        <div
          className={`absolute z-20 rounded-xl border shadow-lg text-[11px] max-w-[calc(100%-1.25rem)] max-h-[calc(100%-3.25rem)] overflow-y-auto ${
            compact
              ? "right-2.5 top-11 w-44 p-2 space-y-1.5"
              : "left-2.5 top-2.5 w-56 p-2.5 space-y-2"
          }`}
          style={{
            backgroundColor:
              "color-mix(in srgb, var(--bg-elevated) 95%, transparent)",
            borderColor: "var(--border-strong)",
            color: "var(--text-primary)",
            backdropFilter: "blur(8px)",
          }}
        >
          {!compact && (
            <div
              className="flex items-center gap-1.5 rounded-lg border px-2 py-1"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <Search
                className="h-3 w-3 shrink-0"
                style={{ color: "var(--text-muted)" }}
              />
              <input
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder={t("graphSearchPlaceholder")}
                className="w-full bg-transparent text-[11px] outline-none"
              />
            </div>
          )}

          {centerNoteId && (
            <label className="flex items-center justify-between gap-2">
              <span style={{ color: "var(--text-secondary)" }}>
                {t("graphDepthLabel")}: <strong>{depth}</strong>
              </span>
              <input
                type="range"
                min={1}
                max={3}
                value={depth}
                onChange={(e) => setDepth(Number(e.target.value))}
                className="w-24 accent-[var(--accent)]"
              />
            </label>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={includeGhosts}
                onChange={(e) => setIncludeGhosts(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>{t("graphFilterGhosts")}</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={includeDocuments}
                onChange={(e) => setIncludeDocuments(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>{t("graphFilterDocs")}</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={includeTags}
                onChange={(e) => setIncludeTags(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>{t("graphFilterTags")}</span>
            </label>
            {!centerNoteId && (
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeOrphans}
                  onChange={(e) => setIncludeOrphans(e.target.checked)}
                  className="accent-[var(--accent)]"
                />
                <span>{t("graphFilterOrphans")}</span>
              </label>
            )}
          </div>

          {!compact && (
            <div
              className="space-y-1 border-t pt-1.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <label className="flex items-center justify-between gap-2">
                <span style={{ color: "var(--text-muted)" }}>Repel</span>
                <input
                  type="range"
                  min={300}
                  max={8800}
                  step={200}
                  value={repel}
                  onChange={(e) => setRepel(Number(e.target.value))}
                  className="w-24 accent-[var(--accent)]"
                />
              </label>
              <label className="flex items-center justify-between gap-2">
                <span style={{ color: "var(--text-muted)" }}>Link dist</span>
                <input
                  type="range"
                  min={45}
                  max={180}
                  step={5}
                  value={linkDist}
                  onChange={(e) => setLinkDist(Number(e.target.value))}
                  className="w-24 accent-[var(--accent)]"
                />
              </label>
            </div>
          )}

          {/* Legend */}
          <div
            className="flex flex-wrap items-center gap-2 border-t pt-1.5 text-[10px]"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
          >
            <span className="inline-flex items-center gap-1">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: "var(--accent)" }}
              />
              {t("graphFilterNotes")}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rotate-45 bg-amber-600" />
              {t("graphFilterDocs")}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-violet-600" />
              {t("graphFilterTags")}
            </span>
          </div>
        </div>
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
