"use client";

import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  Plus,
  Strikethrough,
  Trash2,
  Underline,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { CanvasNodeStyle, JsonCanvasNode } from "@/contracts";
import { isStructuredTableShape } from "./canvas-shapes";

const TEXT_COLORS = [
  "#0f172a",
  "#475569",
  "#ffffff",
  "#dc2626",
  "#d97706",
  "#16a34a",
  "#2563eb",
  "#7c3aed",
];

interface InspectorTextTabProps {
  selectedNodes: JsonCanvasNode[];
  onUpdateNodeStyle: (patch: Partial<CanvasNodeStyle>) => void;
  onUpdateTableRows: (nodeId: string, rows: string[]) => void;
}

export function InspectorTextTab({
  selectedNodes,
  onUpdateNodeStyle,
  onUpdateTableRows,
}: InspectorTextTabProps) {
  const { t, locale } = useApp();
  const firstNode = selectedNodes[0] ?? null;

  if (!firstNode) {
    return (
      <div className="py-8 text-center text-[11px]" style={{ color: "var(--text-muted)" }}>
        {t("canvasNoSelectionHint")}
      </div>
    );
  }

  const style = firstNode.pwStyle ?? {};
  const isTable = isStructuredTableShape(firstNode.pwShape);
  const rows = firstNode.pwTableRows ?? [];

  return (
    <div className="space-y-3">
      {/* Font Family */}
      <div className="space-y-1">
        <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
          {locale === "vi" ? "Phông chữ" : "Font Family"}
        </label>
        <select
          value={style.fontFamily ?? "sans"}
          onChange={(e) =>
            onUpdateNodeStyle({
              fontFamily: e.target.value as CanvasNodeStyle["fontFamily"],
            })
          }
          className="w-full rounded-lg border px-2 py-1 text-[11px]"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <option value="sans">Sans-serif (Inter / System)</option>
          <option value="serif">Serif (Georgia)</option>
          <option value="mono">Monospace (Code)</option>
          <option value="hand">Handwritten (Sketch)</option>
        </select>
      </div>

      {/* Formatting Buttons */}
      <div className="grid grid-cols-4 gap-1">
        <button
          type="button"
          onClick={() =>
            onUpdateNodeStyle({
              fontWeight: style.fontWeight === "bold" ? "normal" : "bold",
            })
          }
          className="flex items-center justify-center rounded-lg border py-1.5 cursor-pointer"
          style={{
            borderColor:
              style.fontWeight === "bold" ? "var(--accent)" : "var(--border-subtle)",
            backgroundColor:
              style.fontWeight === "bold" ? "var(--accent-soft)" : "transparent",
          }}
          title="Bold"
        >
          <Bold className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() =>
            onUpdateNodeStyle({
              fontStyle: style.fontStyle === "italic" ? "normal" : "italic",
            })
          }
          className="flex items-center justify-center rounded-lg border py-1.5 cursor-pointer"
          style={{
            borderColor:
              style.fontStyle === "italic" ? "var(--accent)" : "var(--border-subtle)",
            backgroundColor:
              style.fontStyle === "italic" ? "var(--accent-soft)" : "transparent",
          }}
          title="Italic"
        >
          <Italic className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() =>
            onUpdateNodeStyle({
              textDecoration:
                style.textDecoration === "underline" ? "none" : "underline",
            })
          }
          className="flex items-center justify-center rounded-lg border py-1.5 cursor-pointer"
          style={{
            borderColor:
              style.textDecoration === "underline"
                ? "var(--accent)"
                : "var(--border-subtle)",
            backgroundColor:
              style.textDecoration === "underline"
                ? "var(--accent-soft)"
                : "transparent",
          }}
          title="Underline"
        >
          <Underline className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() =>
            onUpdateNodeStyle({
              textDecoration:
                style.textDecoration === "line-through" ? "none" : "line-through",
            })
          }
          className="flex items-center justify-center rounded-lg border py-1.5 cursor-pointer"
          style={{
            borderColor:
              style.textDecoration === "line-through"
                ? "var(--accent)"
                : "var(--border-subtle)",
            backgroundColor:
              style.textDecoration === "line-through"
                ? "var(--accent-soft)"
                : "transparent",
          }}
          title="Strikethrough"
        >
          <Strikethrough className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Font Size & Line Height */}
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
            {locale === "vi" ? "Cỡ chữ" : "Size"}: {style.fontSize ?? 13}px
          </label>
          <input
            type="range"
            min={9}
            max={44}
            step={1}
            value={style.fontSize ?? 13}
            onChange={(e) => onUpdateNodeStyle({ fontSize: Number(e.target.value) })}
            className="w-full"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
            {locale === "vi" ? "Giãn dòng" : "Line H"}: {(style.lineHeight ?? 1.4).toFixed(1)}
          </label>
          <input
            type="range"
            min={1}
            max={2.4}
            step={0.1}
            value={style.lineHeight ?? 1.4}
            onChange={(e) => onUpdateNodeStyle({ lineHeight: Number(e.target.value) })}
            className="w-full"
          />
        </div>
      </div>

      {/* Horizontal & Vertical Align */}
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
            {locale === "vi" ? "Căn ngang" : "H-Align"}
          </label>
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                { k: "left", Icon: AlignLeft },
                { k: "center", Icon: AlignCenter },
                { k: "right", Icon: AlignRight },
              ] as const
            ).map(({ k, Icon }) => (
              <button
                key={k}
                type="button"
                onClick={() => onUpdateNodeStyle({ textAlign: k })}
                className="flex items-center justify-center rounded border py-1 cursor-pointer"
                style={{
                  borderColor:
                    (style.textAlign ?? "left") === k
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  backgroundColor:
                    (style.textAlign ?? "left") === k
                      ? "var(--accent-soft)"
                      : "transparent",
                }}
              >
                <Icon className="h-3 w-3" />
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-1">
          <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
            {locale === "vi" ? "Căn dọc" : "V-Align"}
          </label>
          <div className="grid grid-cols-3 gap-1">
            {(["top", "middle", "bottom"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => onUpdateNodeStyle({ verticalAlign: v })}
                className="rounded border py-1 text-[9px] capitalize cursor-pointer"
                style={{
                  borderColor:
                    (style.verticalAlign ?? "middle") === v
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  backgroundColor:
                    (style.verticalAlign ?? "middle") === v
                      ? "var(--accent-soft)"
                      : "transparent",
                }}
              >
                {v[0].toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Text Color */}
      <div className="space-y-1">
        <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
          {locale === "vi" ? "Màu chữ" : "Text Color"}
        </label>
        <div className="flex flex-wrap items-center gap-1">
          {TEXT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onUpdateNodeStyle({ textColor: c })}
              className="h-5 w-5 rounded border cursor-pointer"
              style={{
                backgroundColor: c,
                borderColor:
                  style.textColor === c ? "var(--accent)" : "var(--border-subtle)",
              }}
            />
          ))}
          <input
            type="color"
            value={style.textColor?.startsWith("#") ? style.textColor : "#0f172a"}
            onChange={(e) => onUpdateNodeStyle({ textColor: e.target.value })}
            title={locale === "vi" ? "Màu chữ tùy chỉnh" : "Custom text color"}
            className="h-5 w-6 cursor-pointer rounded border"
          />
          <button
            type="button"
            onClick={() => onUpdateNodeStyle({ textColor: undefined })}
            className="rounded border px-1.5 py-0.5 text-[9px] cursor-pointer"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            Auto
          </button>
        </div>
      </div>

      {/* Label Position & Text Highlight Background */}
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
            {locale === "vi" ? "Vị trí nhãn" : "Label Pos"}
          </label>
          <select
            value={style.labelPosition ?? "inside"}
            onChange={(e) =>
              onUpdateNodeStyle({
                labelPosition: e.target.value as
                  | "inside"
                  | "top"
                  | "bottom"
                  | "left"
                  | "right",
              })
            }
            className="w-full rounded border px-1.5 py-1 text-[10px]"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <option value="inside">Inside</option>
            <option value="top">Top</option>
            <option value="bottom">Bottom</option>
            <option value="left">Left</option>
            <option value="right">Right</option>
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
            {locale === "vi" ? "Nền chữ" : "Text Bg"}
          </label>
          <div className="flex items-center gap-1">
            <input
              type="color"
              value={style.textBg?.startsWith("#") ? style.textBg : "#fef08a"}
              onChange={(e) => onUpdateNodeStyle({ textBg: e.target.value })}
              className="h-6 w-8 cursor-pointer rounded border"
            />
            <button
              type="button"
              onClick={() => onUpdateNodeStyle({ textBg: undefined })}
              className="rounded border px-1.5 py-0.5 text-[9px] cursor-pointer"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              Clear
            </button>
          </div>
        </div>
      </div>

      {/* Structured UML Class / ERD Table Rows Editor */}
      {isTable && selectedNodes.length === 1 && (
        <div
          className="space-y-1.5 border-t pt-2.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center justify-between">
            <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
              {locale === "vi" ? "Dòng bảng / Thuộc tính" : "Table / Class Rows"}
            </label>
            <button
              type="button"
              onClick={() =>
                onUpdateTableRows(firstNode.id, [...rows, "    field: type"])
              }
              className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer"
              style={{ color: "var(--accent)" }}
            >
              <Plus className="h-3 w-3" />
              <span>{locale === "vi" ? "Thêm" : "Add"}</span>
            </button>
          </div>
          <div className="space-y-1">
            {rows.map((row, idx) => (
              <div key={idx} className="flex items-center gap-1">
                <input
                  value={row}
                  onChange={(e) => {
                    const next = rows.map((r, i) =>
                      i === idx ? e.target.value : r
                    );
                    onUpdateTableRows(firstNode.id, next);
                  }}
                  className="flex-1 rounded border px-1.5 py-0.5 font-mono text-[10px] outline-none"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
                <button
                  type="button"
                  onClick={() =>
                    onUpdateTableRows(
                      firstNode.id,
                      rows.filter((_, i) => i !== idx)
                    )
                  }
                  className="rounded p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
                  style={{ color: "var(--danger)" }}
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
