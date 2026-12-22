"use client";

import { useEffect, useMemo } from "react";
import { ChevronLeft, ChevronRight, Presentation, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { JsonCanvasNode } from "@/contracts";

interface CanvasPresentationBarProps {
  active: boolean;
  nodes: JsonCanvasNode[];
  slideIndex: number;
  onChangeSlide: (nextIdx: number, node: JsonCanvasNode) => void;
  onExit: () => void;
}

export function getPresentationSlides(nodes: JsonCanvasNode[]): JsonCanvasNode[] {
  const visible = nodes.filter(
    (n) => !n.pwHidden && n.pwKind !== "freehand" && n.pwKind !== "line"
  );
  const explicit = visible
    .filter((n) => typeof n.pwFrameOrder === "number" && n.pwFrameOrder > 0)
    .sort((a, b) => (a.pwFrameOrder ?? 0) - (b.pwFrameOrder ?? 0));
  if (explicit.length > 0) return explicit;

  // Fallback: groups first, or all nodes in reading order (top-to-bottom, left-to-right)
  const groups = visible.filter((n) => n.type === "group");
  const pool = groups.length >= 2 ? groups : visible;
  return [...pool].sort(
    (a, b) => Math.round(a.y / 120) - Math.round(b.y / 120) || a.x - b.x
  );
}

export function CanvasPresentationBar({
  active,
  nodes,
  slideIndex,
  onChangeSlide,
  onExit,
}: CanvasPresentationBarProps) {
  const { locale } = useApp();
  const slides = useMemo(() => getPresentationSlides(nodes), [nodes]);
  const safeIdx = slides.length > 0 ? Math.min(slideIndex, slides.length - 1) : 0;
  const current = slides[safeIdx] ?? null;

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onExit();
      } else if (e.key === "ArrowRight" || e.key === " ") {
        if (slides.length > 1) {
          e.preventDefault();
          const next = (safeIdx + 1) % slides.length;
          onChangeSlide(next, slides[next]);
        }
      } else if (e.key === "ArrowLeft") {
        if (slides.length > 1) {
          e.preventDefault();
          const prev = (safeIdx - 1 + slides.length) % slides.length;
          onChangeSlide(prev, slides[prev]);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, safeIdx, slides, onChangeSlide, onExit]);

  if (!active) return null;

  const slideTitle =
    current?.pwFrameTitle ||
    current?.label ||
    (current?.text || "").split(/\r?\n/)[0]?.replace(/^#+\s*/, "").slice(0, 42) ||
    `${locale === "vi" ? "Bước" : "Slide"} ${safeIdx + 1}`;

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-2xl border px-3 py-2 shadow-2xl backdrop-blur-md"
      style={{
        backgroundColor: "color-mix(in srgb, var(--bg-elevated) 95%, transparent)",
        borderColor: "var(--accent)",
      }}
    >
      <Presentation className="h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} />
      <button
        type="button"
        disabled={slides.length <= 1}
        onClick={() => {
          const prev = (safeIdx - 1 + slides.length) % slides.length;
          onChangeSlide(prev, slides[prev]);
        }}
        className="rounded-lg p-1 hover:bg-[var(--bg-hover)] disabled:opacity-35 cursor-pointer"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>

      <div className="min-w-[140px] max-w-[260px] text-center">
        <div className="truncate text-xs font-bold">{slideTitle}</div>
        <div className="text-[10px] tabular-nums" style={{ color: "var(--text-muted)" }}>
          {slides.length > 0
            ? `${safeIdx + 1} / ${slides.length}`
            : locale === "vi"
              ? "Chưa có slide"
              : "No slides"}
        </div>
      </div>

      <button
        type="button"
        disabled={slides.length <= 1}
        onClick={() => {
          const next = (safeIdx + 1) % slides.length;
          onChangeSlide(next, slides[next]);
        }}
        className="rounded-lg p-1 hover:bg-[var(--bg-hover)] disabled:opacity-35 cursor-pointer"
      >
        <ChevronRight className="h-4 w-4" />
      </button>

      <div className="h-4 w-px" style={{ backgroundColor: "var(--border-subtle)" }} />

      <button
        type="button"
        onClick={onExit}
        title="Exit (Esc)"
        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold hover:bg-[var(--bg-hover)] cursor-pointer"
      >
        <X className="h-3.5 w-3.5" />
        <span>{locale === "vi" ? "Thoát" : "Exit"}</span>
      </button>
    </div>
  );
}
