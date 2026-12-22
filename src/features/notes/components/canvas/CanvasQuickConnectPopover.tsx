"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Copy, Search, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { CanvasShapeType, JsonCanvasNode, JsonCanvasSide } from "@/contracts";
import {
  CANVAS_SHAPE_CATALOG,
  CanvasShapeSvg,
  getShapeMeta,
} from "./canvas-shapes";

export interface QuickConnectState {
  sourceNode: JsonCanvasNode;
  side: JsonCanvasSide;
  screenX: number;
  screenY: number;
}

interface CanvasQuickConnectPopoverProps {
  state: QuickConnectState | null;
  boardSize: { width: number; height: number };
  onClose: () => void;
  onPickShape: (sourceNode: JsonCanvasNode, side: JsonCanvasSide, shape: CanvasShapeType) => void;
  onCloneSame: (sourceNode: JsonCanvasNode, side: JsonCanvasSide) => void;
}

export function CanvasQuickConnectPopover({
  state,
  boardSize,
  onClose,
  onPickShape,
  onCloneSame,
}: CanvasQuickConnectPopoverProps) {
  const { t, locale } = useApp();
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (state) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [state]);

  const items = useMemo(() => {
    if (!state) return [];
    const q = query.trim().toLowerCase();
    if (q) {
      return CANVAS_SHAPE_CATALOG.filter(
        (s) =>
          s.labelVi.toLowerCase().includes(q) ||
          s.labelEn.toLowerCase().includes(q) ||
          s.type.includes(q)
      ).slice(0, 12);
    }
    const srcMeta = getShapeMeta(state.sourceNode.pwShape);
    const sameCat = srcMeta
      ? CANVAS_SHAPE_CATALOG.filter((s) => s.category === srcMeta.category)
      : [];
    const defaults: CanvasShapeType[] = [
      "rounded",
      "rect",
      "diamond",
      "ellipse",
      "parallelogram",
      "cylinder",
      "terminator",
      "document",
      "sticky",
    ];
    const seen = new Set<CanvasShapeType>();
    const out = [];
    for (const s of sameCat) {
      if (out.length >= 10) break;
      seen.add(s.type);
      out.push(s);
    }
    for (const dt of defaults) {
      if (out.length >= 10) break;
      if (seen.has(dt)) continue;
      const meta = getShapeMeta(dt);
      if (meta) {
        seen.add(dt);
        out.push(meta);
      }
    }
    return out;
  }, [state, query]);

  if (!state) return null;

  const popW = 228;
  const popH = 220;
  const left = Math.max(8, Math.min(boardSize.width - popW - 8, state.screenX));
  const top = Math.max(8, Math.min(boardSize.height - popH - 8, state.screenY));

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute z-50 rounded-xl border p-2 shadow-2xl space-y-2"
      style={{
        left,
        top,
        width: popW,
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
      }}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="text-[10px] font-bold uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
          {t("canvasQuickConnectTitle")}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-0.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          aria-label="Close"
        >
          <X className="h-3 w-3" />
        </button>
      </div>

      <div
        className="flex items-center gap-1.5 rounded-lg border px-2 py-1"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-primary)",
        }}
      >
        <Search className="h-3 w-3 shrink-0 opacity-60" />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("canvasSearchShapes")}
          className="w-full bg-transparent text-[11px] outline-none"
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Escape") onClose();
            if (e.key === "Enter" && items[0]) {
              onPickShape(state.sourceNode, state.side, items[0].type);
              onClose();
            }
          }}
        />
      </div>

      <button
        type="button"
        onClick={() => {
          onCloneSame(state.sourceNode, state.side);
          onClose();
        }}
        className="flex w-full items-center justify-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium hover:bg-[var(--accent-soft)] cursor-pointer"
        style={{
          borderColor: "var(--accent)",
          color: "var(--accent)",
        }}
      >
        <Copy className="h-3 w-3" />
        <span>{t("canvasCloneSameShape")}</span>
      </button>

      <div className="grid grid-cols-5 gap-1">
        {items.map((meta) => (
          <button
            key={meta.type}
            type="button"
            title={locale === "vi" ? meta.labelVi : meta.labelEn}
            onClick={() => {
              onPickShape(state.sourceNode, state.side, meta.type);
              onClose();
            }}
            className="flex h-9 items-center justify-center rounded-lg border p-1 hover:bg-[var(--bg-hover)] hover:border-[var(--accent)] cursor-pointer"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-primary)",
            }}
          >
            <div className="relative h-6 w-7">
              <CanvasShapeSvg
                shape={meta.type}
                width={28}
                height={24}
                fill="transparent"
                stroke="var(--text-secondary)"
                strokeWidth={1.6}
                borderRadius={4}
              />
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
