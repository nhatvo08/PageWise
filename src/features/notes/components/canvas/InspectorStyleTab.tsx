"use client";

import { useEffect, useState } from "react";
import { shapeRegistry } from "@/core/shapes";
import { useApp } from "@/components/providers/AppProvider";
import type {
  CanvasEdgeLineStyle,
  CanvasNodeStyle,
  CanvasShapeType,
  JsonCanvasEdge,
  JsonCanvasNode,
} from "@/contracts";
import { CANVAS_SHAPE_CATALOG } from "./canvas-shapes";
import {
  ensureCustomPacksHydrated,
  subscribeShapeLibraryChanges,
} from "./shapes";
import { CANVAS_STYLE_PRESETS } from "./canvas-style-presets";
import { InspectorAdvancedStyleSection } from "./InspectorAdvancedStyleSection";
import { InspectorEdgeStyleSection } from "./InspectorEdgeStyleSection";

const COLOR_SWATCHES = [
  "transparent",
  "#ffffff",
  "#fef3c7",
  "#dcfce7",
  "#dbeafe",
  "#f3e8ff",
  "#fee2e2",
  "#e0f2fe",
  "#1e293b",
  "#2563eb",
  "#16a34a",
  "#d97706",
  "#dc2626",
  "#7c3aed",
];

interface InspectorStyleTabProps {
  selectedNodes: JsonCanvasNode[];
  selectedEdge: JsonCanvasEdge | null;
  onUpdateNodeStyle: (patch: Partial<CanvasNodeStyle>) => void;
  onUpdateNodeShape: (shape: CanvasShapeType) => void;
  onUpdateNode?: (patch: Partial<JsonCanvasNode>) => void;
  onAutosize?: () => void;
  onUpdateEdge: (patch: Partial<JsonCanvasEdge>) => void;
}

export function InspectorStyleTab({
  selectedNodes,
  selectedEdge,
  onUpdateNodeStyle,
  onUpdateNodeShape,
  onUpdateNode,
  onAutosize,
  onUpdateEdge,
}: InspectorStyleTabProps) {
  const { t, locale } = useApp();
  const [, setShapeVer] = useState(0);

  useEffect(() => {
    ensureCustomPacksHydrated();
    return subscribeShapeLibraryChanges(() => setShapeVer((v) => v + 1));
  }, []);

  const firstNode = selectedNodes[0] ?? null;
  const style = firstNode?.pwStyle ?? {};

  if (selectedEdge) {
    return (
      <InspectorEdgeStyleSection
        selectedEdge={selectedEdge}
        onUpdateEdge={onUpdateEdge}
      />
    );
  }

  if (!firstNode) {
    return (
      <div className="py-8 text-center text-[11px]" style={{ color: "var(--text-muted)" }}>
        {t("canvasNoSelectionHint")}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
          {locale === "vi" ? "Mẫu màu nhanh (Presets)" : "Style Presets"}
        </label>
        <div className="grid grid-cols-5 gap-1">
          {CANVAS_STYLE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onUpdateNodeStyle(preset.style)}
              title={locale === "vi" ? preset.labelVi : preset.labelEn}
              className="h-6 rounded-md border text-[9px] font-bold cursor-pointer transition-transform hover:scale-105"
              style={{
                background: preset.style.fillGradient
                  ? `linear-gradient(180deg, ${preset.style.fill}, ${preset.style.fillGradient})`
                  : preset.style.fill,
                borderColor: preset.style.stroke,
                borderWidth: 1.5,
                color: preset.style.textColor,
              }}
            >
              Aa
            </button>
          ))}
        </div>
      </div>

      {firstNode.type === "text" && firstNode.pwKind !== "freehand" && firstNode.pwKind !== "line" && (
        <div className="space-y-1">
          <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
            {t("canvasStyleShapeType")}
          </label>
          <select
            value={firstNode.pwShape || "rounded"}
            onChange={(e) => onUpdateNodeShape(e.target.value as CanvasShapeType)}
            className="w-full rounded-lg border px-2 py-1 text-[11px]"
            style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
          >
            {(() => {
              ensureCustomPacksHydrated();
              const registered = shapeRegistry.list();
              const options =
                registered.length > 0
                  ? registered.map((s) => ({
                      id: s.id,
                      label: locale === "vi" ? s.labelVi : s.labelEn,
                    }))
                  : CANVAS_SHAPE_CATALOG.map((s) => ({
                      id: s.type,
                      label: locale === "vi" ? s.labelVi : s.labelEn,
                    }));
              const hasCurrent =
                !firstNode.pwShape ||
                options.some((o) => o.id === firstNode.pwShape);
              return (
                <>
                  {!hasCurrent && firstNode.pwShape && (
                    <option value={firstNode.pwShape}>
                      {firstNode.pwCustomStencil?.name || firstNode.pwShape}
                    </option>
                  )}
                  {options.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </>
              );
            })()}
          </select>
        </div>
      )}

      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
            {t("canvasStyleFill")}
          </label>
          <label className="flex items-center gap-1 text-[10px] cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(style.fillGradient)}
              onChange={(e) =>
                onUpdateNodeStyle({ fillGradient: e.target.checked ? "#ffffff" : undefined })
              }
            />
            <span>Gradient</span>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {COLOR_SWATCHES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onUpdateNodeStyle({ fill: c })}
              title={c}
              className="h-5 w-5 rounded border cursor-pointer"
              style={{
                backgroundColor: c === "transparent" ? "var(--bg-primary)" : c,
                borderColor: style.fill === c ? "var(--accent)" : "var(--border-subtle)",
              }}
            />
          ))}
          <input
            type="color"
            value={style.fill?.startsWith("#") ? style.fill : "#dbeafe"}
            onChange={(e) => onUpdateNodeStyle({ fill: e.target.value })}
            title={locale === "vi" ? "Màu nền tùy chỉnh" : "Custom fill color"}
            className="h-5 w-6 cursor-pointer rounded border"
          />
        </div>
        {style.fillGradient && (
          <div className="flex items-center gap-1.5 pt-1">
            <input
              type="color"
              value={style.fillGradient.startsWith("#") ? style.fillGradient : "#ffffff"}
              onChange={(e) => onUpdateNodeStyle({ fillGradient: e.target.value })}
              className="h-6 w-8 cursor-pointer rounded border"
            />
            <select
              value={style.gradientDir ?? "vertical"}
              onChange={(e) =>
                onUpdateNodeStyle({ gradientDir: e.target.value as CanvasNodeStyle["gradientDir"] })
              }
              className="flex-1 rounded border px-1.5 py-0.5 text-[10px]"
              style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
            >
              <option value="vertical">Vertical</option>
              <option value="horizontal">Horizontal</option>
              <option value="diagonal">Diagonal</option>
            </select>
          </div>
        )}
      </div>

      <div className="space-y-1">
        <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
          {t("canvasStyleStroke")}
        </label>
        <div className="flex flex-wrap items-center gap-1">
          {COLOR_SWATCHES.filter((c) => c !== "transparent").map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onUpdateNodeStyle({ stroke: c })}
              className="h-5 w-5 rounded border cursor-pointer"
              style={{
                backgroundColor: c,
                borderColor: style.stroke === c ? "var(--accent)" : "var(--border-subtle)",
              }}
            />
          ))}
          <input
            type="color"
            value={style.stroke?.startsWith("#") ? style.stroke : "#2563eb"}
            onChange={(e) => onUpdateNodeStyle({ stroke: e.target.value })}
            title={locale === "vi" ? "Màu viền tùy chỉnh" : "Custom stroke color"}
            className="h-5 w-6 cursor-pointer rounded border"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
            {t("canvasStyleStrokeWidth")}: {style.strokeWidth ?? 1.5}
          </label>
          <input
            type="range"
            min={0}
            max={8}
            step={0.5}
            value={style.strokeWidth ?? 1.5}
            onChange={(e) => onUpdateNodeStyle({ strokeWidth: Number(e.target.value) })}
            className="w-full"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
            {t("canvasStyleOpacity")}: {Math.round((style.opacity ?? 1) * 100)}%
          </label>
          <input
            type="range"
            min={0.1}
            max={1}
            step={0.05}
            value={style.opacity ?? 1}
            onChange={(e) => onUpdateNodeStyle({ opacity: Number(e.target.value) })}
            className="w-full"
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1">
        {(["solid", "dashed", "dotted"] as CanvasEdgeLineStyle[]).map((ls) => (
          <button
            key={ls}
            type="button"
            onClick={() => onUpdateNodeStyle({ strokeDash: ls })}
            className="rounded-lg border px-1.5 py-1 text-[10px] capitalize cursor-pointer"
            style={{
              borderColor:
                (style.strokeDash || "solid") === ls
                  ? "var(--accent)"
                  : "var(--border-subtle)",
              backgroundColor:
                (style.strokeDash || "solid") === ls
                  ? "var(--accent-soft)"
                  : "transparent",
            }}
          >
            {ls}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-1 pt-0.5">
        <label className="flex items-center gap-1 rounded-lg border px-1.5 py-1 text-[10px] cursor-pointer" style={{ borderColor: "var(--border-subtle)" }}>
          <input
            type="checkbox"
            checked={Boolean(style.shadow)}
            onChange={(e) => onUpdateNodeStyle({ shadow: e.target.checked })}
          />
          <span>{t("canvasStyleShadow")}</span>
        </label>
        <label className="flex items-center gap-1 rounded-lg border px-1.5 py-1 text-[10px] cursor-pointer" style={{ borderColor: "var(--border-subtle)" }}>
          <input
            type="checkbox"
            checked={Boolean(style.glass)}
            onChange={(e) => onUpdateNodeStyle({ glass: e.target.checked })}
          />
          <span>Glass</span>
        </label>
        <label className="flex items-center gap-1 rounded-lg border px-1.5 py-1 text-[10px] cursor-pointer" style={{ borderColor: "var(--border-subtle)" }}>
          <input
            type="checkbox"
            checked={Boolean(style.sketch)}
            onChange={(e) => onUpdateNodeStyle({ sketch: e.target.checked })}
          />
          <span>Sketch</span>
        </label>
      </div>

      <InspectorAdvancedStyleSection
        node={firstNode}
        onUpdateNodeStyle={onUpdateNodeStyle}
        onUpdateNode={onUpdateNode}
        onAutosize={onAutosize}
      />
    </div>
  );
}
