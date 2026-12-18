"use client";

import { useId } from "react";
import { LayoutGrid, Network, Columns3, Plus, Sparkles } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { CanvasCamera, SnapGuideLine, WorldRect } from "./canvas-geometry";
import { CANVAS_GRID_SIZE } from "./canvas-geometry";
import type { CanvasTemplateId } from "./canvas-layout";

interface CanvasGridBackgroundProps {
  cam: CanvasCamera;
}

export function CanvasGridBackground({ cam }: CanvasGridBackgroundProps) {
  const patternId = useId().replace(/:/g, "");
  const gap = CANVAS_GRID_SIZE * cam.zoom;
  // Adaptive step so dots never become a dense blur when zoomed way out
  const effectiveGap = gap < 10 ? gap * 2 : gap;
  const dotRadius = Math.max(0.85, Math.min(1.6, 1.1 * Math.sqrt(cam.zoom)));
  const offsetX = ((cam.x % effectiveGap) + effectiveGap) % effectiveGap;
  const offsetY = ((cam.y % effectiveGap) + effectiveGap) % effectiveGap;

  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      <defs>
        <pattern
          id={`pw-grid-${patternId}`}
          x={offsetX}
          y={offsetY}
          width={effectiveGap}
          height={effectiveGap}
          patternUnits="userSpaceOnUse"
        >
          <circle
            cx={dotRadius}
            cy={dotRadius}
            r={dotRadius}
            fill="var(--border-strong)"
            opacity={cam.zoom < 0.35 ? 0.35 : 0.65}
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#pw-grid-${patternId})`} />
    </svg>
  );
}

interface CanvasGuidesWorldLayerProps {
  guides: SnapGuideLine[];
  marquee: WorldRect | null;
  zoom: number;
}

export function CanvasGuidesWorldLayer({
  guides,
  marquee,
  zoom,
}: CanvasGuidesWorldLayerProps) {
  if (guides.length === 0 && !marquee) return null;
  const invStroke = 1.25 / Math.max(0.2, zoom);
  const dash = `${5 / Math.max(0.2, zoom)} ${4 / Math.max(0.2, zoom)}`;

  return (
    <svg
      className="pointer-events-none absolute inset-0 overflow-visible"
      style={{ width: 1, height: 1, zIndex: 45 }}
    >
      {guides.map((g, idx) =>
        g.orientation === "vertical" ? (
          <line
            key={`v-${idx}`}
            x1={g.pos}
            y1={g.from}
            x2={g.pos}
            y2={g.to}
            stroke="var(--accent)"
            strokeWidth={invStroke}
            strokeDasharray={dash}
            opacity={0.85}
          />
        ) : (
          <line
            key={`h-${idx}`}
            x1={g.from}
            y1={g.pos}
            x2={g.to}
            y2={g.pos}
            stroke="var(--accent)"
            strokeWidth={invStroke}
            strokeDasharray={dash}
            opacity={0.85}
          />
        )
      )}

      {marquee && (
        <rect
          x={marquee.x}
          y={marquee.y}
          width={marquee.width}
          height={marquee.height}
          rx={4 / Math.max(0.2, zoom)}
          fill="color-mix(in srgb, var(--accent) 12%, transparent)"
          stroke="var(--accent)"
          strokeWidth={invStroke}
        />
      )}
    </svg>
  );
}

interface CanvasEmptyStateProps {
  onAddText: () => void;
  onApplyTemplate: (templateId: CanvasTemplateId) => void;
}

export function CanvasEmptyState({
  onAddText,
  onApplyTemplate,
}: CanvasEmptyStateProps) {
  const { t } = useApp();

  const templates: Array<{
    id: CanvasTemplateId;
    label: string;
    icon: typeof Network;
  }> = [
    { id: "concept_map", label: t("canvasTplConceptMap"), icon: Network },
    { id: "comparison", label: t("canvasTplComparison"), icon: Columns3 },
    { id: "cornell", label: t("canvasTplCornell"), icon: LayoutGrid },
  ];

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-6"
    >
      <div
        className="pointer-events-auto max-w-md rounded-2xl border p-6 text-center shadow-lg space-y-4"
        style={{
          backgroundColor:
            "color-mix(in srgb, var(--bg-elevated) 92%, transparent)",
          borderColor: "var(--border-subtle)",
          backdropFilter: "blur(10px)",
        }}
      >
        <div
          className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl"
          style={{
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent)",
          }}
        >
          <Sparkles className="h-5 w-5" />
        </div>

        <div className="space-y-1.5">
          <h3 className="text-sm font-bold">{t("canvasEmptyTitle")}</h3>
          <p
            className="text-xs leading-relaxed"
            style={{ color: "var(--text-secondary)" }}
          >
            {t("canvasEmptyDesc")}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={onAddText}
            className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-contrast, #ffffff)",
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t("canvasAddText")}</span>
          </button>
        </div>

        <div className="pt-2 border-t" style={{ borderColor: "var(--border-subtle)" }}>
          <p
            className="mb-2 text-[10px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            {t("canvasTemplates")}
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {templates.map((tpl) => {
              const Icon = tpl.icon;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onApplyTemplate(tpl.id)}
                  className="flex flex-col items-center gap-1.5 rounded-xl border p-2.5 text-[11px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <Icon
                    className="h-4 w-4"
                    style={{ color: "var(--accent)" }}
                  />
                  <span className="leading-tight">{tpl.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
