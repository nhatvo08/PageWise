"use client";

import { useEffect } from "react";
import {
  RotateCcw,
  SlidersHorizontal,
  Loader2,
  ZoomIn,
  ZoomOut,
  Network,
} from "lucide-react";
import type { useApp } from "@/components/providers/AppProvider";
import type { ForceGraphSimulation, SimNode } from "../../graph-engine";

export interface GraphCallbacks {
  onOpenNoteById: (noteId: string) => void;
  onOpenGhostNote: (title: string) => void;
  onOpenDocument: (docId: string) => void;
  onClickTag?: (tag: string) => void;
}

export interface PanningState {
  active: boolean;
  startX: number;
  startY: number;
  camX: number;
  camY: number;
  moved: boolean;
}

function dispatchGraphNodeClick(node: SimNode, cbs: GraphCallbacks) {
  if (node.type === "note") {
    cbs.onOpenNoteById(node.id.replace(/^note:/, ""));
  } else if (node.type === "ghost") {
    cbs.onOpenGhostNote(node.label);
  } else if (node.type === "document" && node.documentId) {
    cbs.onOpenDocument(node.documentId);
  } else if (node.type === "tag") {
    cbs.onClickTag?.(node.label.replace(/^#/, ""));
  }
}

interface UseGraphWindowInteractionArgs {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  simRef: React.RefObject<ForceGraphSimulation | null>;
  cameraRef: React.RefObject<{ x: number; y: number; zoom: number }>;
  hoveredRef: React.RefObject<SimNode | null>;
  draggedRef: React.RefObject<SimNode | null>;
  panningRef: React.RefObject<PanningState>;
  callbacksRef: React.RefObject<GraphCallbacks>;
  scheduleDrawRef: React.RefObject<() => void>;
  toWorld: (clientX: number, clientY: number) => { x: number; y: number };
}

export function useGraphWindowInteraction({
  canvasRef,
  simRef,
  cameraRef,
  hoveredRef,
  draggedRef,
  panningRef,
  callbacksRef,
  scheduleDrawRef,
  toWorld,
}: UseGraphWindowInteractionArgs) {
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
          dispatchGraphNodeClick(dragged, callbacksRef.current);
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
  }, [
    callbacksRef,
    cameraRef,
    canvasRef,
    draggedRef,
    hoveredRef,
    panningRef,
    scheduleDrawRef,
    simRef,
    toWorld,
  ]);
}

interface GraphOverlayControlsProps {
  loading: boolean;
  isEmpty: boolean;
  showFilters: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetView: () => void;
  onToggleFilters: () => void;
  t: ReturnType<typeof useApp>["t"];
}

export function GraphOverlayControls({
  loading,
  isEmpty,
  showFilters,
  onZoomIn,
  onZoomOut,
  onResetView,
  onToggleFilters,
  t,
}: GraphOverlayControlsProps) {
  return (
    <>
      {!loading && isEmpty && (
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
          onClick={onZoomIn}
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
          onClick={onZoomOut}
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
          onClick={onResetView}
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
          onClick={onToggleFilters}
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
    </>
  );
}
