"use client";

import { Maximize2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { CanvasNodeStyle, JsonCanvasNode } from "@/contracts";

const QUICK_BADGES = ["", "⭐", "⚡", "🔒", "🧠", "📌", "✅", "⚠️", "🚀", "💡", "🛠️", "📦"];

interface InspectorAdvancedStyleSectionProps {
  node: JsonCanvasNode;
  onUpdateNodeStyle: (patch: Partial<CanvasNodeStyle>) => void;
  onUpdateNode?: (patch: Partial<JsonCanvasNode>) => void;
  onAutosize?: () => void;
}

export function InspectorAdvancedStyleSection({
  node,
  onUpdateNodeStyle,
  onUpdateNode,
  onAutosize,
}: InspectorAdvancedStyleSectionProps) {
  const { t, locale } = useApp();
  const style = node.pwStyle ?? {};

  return (
    <div className="space-y-2.5 border-t pt-2.5" style={{ borderColor: "var(--border-subtle)" }}>
      {/* Double border + Autosize */}
      <div className="flex items-center justify-between gap-1.5">
        <label
          className="flex flex-1 items-center gap-1.5 rounded-lg border px-2 py-1 text-[10px] cursor-pointer"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <input
            type="checkbox"
            checked={Boolean(style.doubleBorder)}
            onChange={(e) => onUpdateNodeStyle({ doubleBorder: e.target.checked })}
          />
          <span>{t("canvasDoubleBorder")}</span>
        </label>
        {onAutosize && (
          <button
            type="button"
            onClick={onAutosize}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <Maximize2 className="h-3 w-3" />
            <span>{t("canvasAutosize")}</span>
          </button>
        )}
      </div>

      {/* Custom Shadow Controls */}
      {style.shadow && (
        <div
          className="rounded-lg border p-2 space-y-1.5"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-primary)",
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[9.5px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
              {t("canvasCustomShadow")}
            </span>
            <input
              type="color"
              value={style.shadowColor?.startsWith("#") ? style.shadowColor : "#000000"}
              onChange={(e) => onUpdateNodeStyle({ shadowColor: e.target.value })}
              className="h-5 w-7 cursor-pointer rounded border"
            />
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-[9.5px]">
            <label className="space-y-0.5">
              <span style={{ color: "var(--text-muted)" }}>Blur {style.shadowBlur ?? 14}</span>
              <input
                type="range"
                min={0}
                max={40}
                value={style.shadowBlur ?? 14}
                onChange={(e) => onUpdateNodeStyle({ shadowBlur: Number(e.target.value) })}
                className="w-full"
              />
            </label>
            <label className="space-y-0.5">
              <span style={{ color: "var(--text-muted)" }}>X {style.shadowOffsetX ?? 0}</span>
              <input
                type="range"
                min={-20}
                max={20}
                value={style.shadowOffsetX ?? 0}
                onChange={(e) => onUpdateNodeStyle({ shadowOffsetX: Number(e.target.value) })}
                className="w-full"
              />
            </label>
            <label className="space-y-0.5">
              <span style={{ color: "var(--text-muted)" }}>Y {style.shadowOffsetY ?? 6}</span>
              <input
                type="range"
                min={-20}
                max={20}
                value={style.shadowOffsetY ?? 6}
                onChange={(e) => onUpdateNodeStyle({ shadowOffsetY: Number(e.target.value) })}
                className="w-full"
              />
            </label>
          </div>
        </div>
      )}

      {/* Star Point Count (Parametric extra) */}
      {node.pwShape === "star" && onUpdateNode && (
        <div className="space-y-0.5">
          <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
            {locale === "vi" ? "Số cánh sao" : "Star points"}: {node.pwShapeParams?.points ?? 5}
          </label>
          <input
            type="range"
            min={3}
            max={12}
            value={node.pwShapeParams?.points ?? 5}
            onChange={(e) =>
              onUpdateNode({
                pwShapeParams: {
                  ...node.pwShapeParams,
                  points: Number(e.target.value),
                },
              })
            }
            className="w-full"
          />
        </div>
      )}

      {/* Icon / Emoji Badge */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
            {t("canvasIconBadge")}
          </label>
          <select
            value={style.iconPosition ?? "top-left"}
            onChange={(e) =>
              onUpdateNodeStyle({
                iconPosition: e.target.value as CanvasNodeStyle["iconPosition"],
              })
            }
            className="rounded border px-1 py-0.5 text-[9.5px]"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <option value="top-left">Top-Left</option>
            <option value="top-right">Top-Right</option>
            <option value="above">Above</option>
            <option value="inline">Inline</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-1">
          {QUICK_BADGES.map((b, i) => (
            <button
              key={i}
              type="button"
              onClick={() => onUpdateNodeStyle({ iconBadge: b || undefined })}
              className="flex h-6 w-6 items-center justify-center rounded border text-xs cursor-pointer hover:bg-[var(--bg-hover)]"
              style={{
                borderColor:
                  (style.iconBadge ?? "") === b
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                backgroundColor:
                  (style.iconBadge ?? "") === b
                    ? "var(--accent-soft)"
                    : "var(--bg-primary)",
              }}
            >
              {b || "×"}
            </button>
          ))}
        </div>
      </div>

      {/* Label Position */}
      {(node.pwShape || node.pwCustomStencil) && (
        <div className="space-y-1">
          <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
            {locale === "vi" ? "Vị trí nhãn" : "Label position"}
          </label>
          <div className="grid grid-cols-5 gap-1">
            {(["inside", "top", "bottom", "left", "right"] as const).map((pos) => (
              <button
                key={pos}
                type="button"
                onClick={() => onUpdateNodeStyle({ labelPosition: pos })}
                className="rounded border py-1 text-[9px] capitalize cursor-pointer"
                style={{
                  borderColor:
                    (style.labelPosition ?? "inside") === pos
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  backgroundColor:
                    (style.labelPosition ?? "inside") === pos
                      ? "var(--accent-soft)"
                      : "transparent",
                }}
              >
                {pos}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
