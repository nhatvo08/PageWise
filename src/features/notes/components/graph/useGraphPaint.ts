"use client";

import { useEffect } from "react";
import { ForceGraphSimulation, type SimNode } from "../../graph-engine";
import type { ThemeMode } from "@/components/providers/AppProvider";

interface UseGraphPaintArgs {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  containerRef: React.RefObject<HTMLDivElement | null>;
  simRef: React.RefObject<ForceGraphSimulation | null>;
  sizeRef: React.RefObject<{ w: number; h: number; }>;
  cameraRef: React.RefObject<{ x: number; y: number; zoom: number; }>;
  hoveredRef: React.RefObject<SimNode | null>;
  searchRef: React.RefObject<string>;
  centerNoteId: string | null;
  compact: boolean;
  draggedRef: React.RefObject<SimNode | null>;
  panningRef: React.RefObject<{ active: boolean; startX: number; startY: number; camX: number; camY: number; moved: boolean; }>;
  scheduleDrawRef: React.RefObject<() => void>;
  theme: ThemeMode;
}

export function useGraphPaint({
  canvasRef, containerRef, simRef, sizeRef, cameraRef, hoveredRef, searchRef, centerNoteId,
  compact, draggedRef, panningRef, scheduleDrawRef, theme,
}: UseGraphPaintArgs) {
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
  }, [
    cameraRef, canvasRef, centerNoteId, compact, containerRef, draggedRef, hoveredRef,
    panningRef, scheduleDrawRef, searchRef, simRef, sizeRef, theme,
  ]);
}
