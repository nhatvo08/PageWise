"use client";

import {
  AlignCenter, AlignLeft, AlignRight, Bold, Italic, Plus, Strikethrough, Trash2, Underline,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { CanvasNodeStyle, JsonCanvasNode } from "@/contracts";
import { isStructuredTableShape } from "./canvas-shapes";

const TEXT_COLORS = [
  "#0f172a", "#475569", "#ffffff", "#dc2626", "#d97706", "#16a34a", "#2563eb", "#7c3aed",
];

const H_ALIGN_OPTIONS = [
  { k: "left", Icon: AlignLeft },
  { k: "center", Icon: AlignCenter },
  { k: "right", Icon: AlignRight },
] as const;

interface InspectorTextTabProps {
  selectedNodes: JsonCanvasNode[];
  onUpdateNodeStyle: (patch: Partial<CanvasNodeStyle>) => void;
  onUpdateTableRows: (nodeId: string, rows: string[]) => void;
}

function TextFormattingButtons({
  style, onUpdateNodeStyle,
}: {
  style: CanvasNodeStyle;
  onUpdateNodeStyle: (patch: Partial<CanvasNodeStyle>) => void;
}) {
  const buttons = [
    {
      title: "Bold",
      Icon: Bold,
      active: style.fontWeight === "bold",
      patch: { fontWeight: style.fontWeight === "bold" ? "normal" : "bold" } as const,
    },
    {
      title: "Italic",
      Icon: Italic,
      active: style.fontStyle === "italic",
      patch: { fontStyle: style.fontStyle === "italic" ? "normal" : "italic" } as const,
    },
    {
      title: "Underline",
      Icon: Underline,
      active: style.textDecoration === "underline",
      patch: { textDecoration: style.textDecoration === "underline" ? "none" : "underline" } as const,
    },
    {
      title: "Strikethrough",
      Icon: Strikethrough,
      active: style.textDecoration === "line-through",
      patch: { textDecoration: style.textDecoration === "line-through" ? "none" : "line-through" } as const,
    },
  ];

  return (
    <div className="grid grid-cols-4 gap-1">
      {buttons.map(({ title, Icon, active, patch }) => (
        <button
          key={title}
          type="button"
          onClick={() => onUpdateNodeStyle(patch)}
          className="flex items-center justify-center rounded-lg border py-1.5 cursor-pointer"
          style={{
            borderColor: active ? "var(--accent)" : "var(--border-subtle)",
            backgroundColor: active ? "var(--accent-soft)" : "transparent",
          }}
          title={title}
        >
          <Icon className="h-3.5 w-3.5" />
        </button>
      ))}
    </div>
  );
}

function TextAlignmentControls({
  style, locale, onUpdateNodeStyle,
}: {
  style: CanvasNodeStyle;
  locale: string;
  onUpdateNodeStyle: (patch: Partial<CanvasNodeStyle>) => void;
}) {
  const textAlign = style.textAlign ?? "left";
  const verticalAlign = style.verticalAlign ?? "middle";

  return (
    <div className="grid grid-cols-2 gap-2">
      <div className="space-y-1">
        <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
          {locale === "vi" ? "Căn ngang" : "H-Align"}
        </label>
        <div className="grid grid-cols-3 gap-1">
          {H_ALIGN_OPTIONS.map(({ k, Icon }) => (
            <button
              key={k}
              type="button"
              onClick={() => onUpdateNodeStyle({ textAlign: k })}
              className="flex items-center justify-center rounded border py-1 cursor-pointer"
              style={{
                borderColor: textAlign === k ? "var(--accent)" : "var(--border-subtle)",
                backgroundColor: textAlign === k ? "var(--accent-soft)" : "transparent",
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
                borderColor: verticalAlign === v ? "var(--accent)" : "var(--border-subtle)",
                backgroundColor: verticalAlign === v ? "var(--accent-soft)" : "transparent",
              }}
            >
              {v[0].toUpperCase()}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function TextColorAndLabelSection({
  style, locale, onUpdateNodeStyle,
}: {
  style: CanvasNodeStyle;
  locale: string;
  onUpdateNodeStyle: (patch: Partial<CanvasNodeStyle>) => void;
}) {
  return (
    <>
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
                borderColor: style.textColor === c ? "var(--accent)" : "var(--border-subtle)",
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

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
            {locale === "vi" ? "Vị trí nhãn" : "Label Pos"}
          </label>
          <select
            value={style.labelPosition ?? "inside"}
            onChange={(e) =>
              onUpdateNodeStyle({
                labelPosition: e.target.value as "inside" | "top" | "bottom" | "left" | "right",
              })
            }
            className="w-full rounded border px-1.5 py-1 text-[10px]"
            style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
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
    </>
  );
}

function TableRowsEditor({
  nodeId, rows, locale, onUpdateTableRows,
}: {
  nodeId: string;
  rows: string[];
  locale: string;
  onUpdateTableRows: (nodeId: string, rows: string[]) => void;
}) {
  return (
    <div className="space-y-1.5 border-t pt-2.5" style={{ borderColor: "var(--border-subtle)" }}>
      <div className="flex items-center justify-between">
        <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
          {locale === "vi" ? "Dòng bảng / Thuộc tính" : "Table / Class Rows"}
        </label>
        <button
          type="button"
          onClick={() => onUpdateTableRows(nodeId, [...rows, "    field: type"])}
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
              onChange={(e) =>
                onUpdateTableRows(nodeId, rows.map((r, i) => (i === idx ? e.target.value : r)))
              }
              className="flex-1 rounded border px-1.5 py-0.5 font-mono text-[10px] outline-none"
              style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
            />
            <button
              type="button"
              onClick={() => onUpdateTableRows(nodeId, rows.filter((_, i) => i !== idx))}
              className="rounded p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ color: "var(--danger)" }}
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function InspectorTextTab({
  selectedNodes, onUpdateNodeStyle, onUpdateTableRows,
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
      <div className="space-y-1">
        <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
          {locale === "vi" ? "Phông chữ" : "Font Family"}
        </label>
        <select
          value={style.fontFamily ?? "sans"}
          onChange={(e) =>
            onUpdateNodeStyle({ fontFamily: e.target.value as CanvasNodeStyle["fontFamily"] })
          }
          className="w-full rounded-lg border px-2 py-1 text-[11px]"
          style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        >
          <option value="sans">Sans-serif (Inter / System)</option>
          <option value="serif">Serif (Georgia)</option>
          <option value="mono">Monospace (Code)</option>
          <option value="hand">Handwritten (Sketch)</option>
        </select>
      </div>

      <TextFormattingButtons style={style} onUpdateNodeStyle={onUpdateNodeStyle} />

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

      <TextAlignmentControls style={style} locale={locale} onUpdateNodeStyle={onUpdateNodeStyle} />
      <TextColorAndLabelSection style={style} locale={locale} onUpdateNodeStyle={onUpdateNodeStyle} />

      {isTable && selectedNodes.length === 1 && (
        <TableRowsEditor
          nodeId={firstNode.id}
          rows={rows}
          locale={locale}
          onUpdateTableRows={onUpdateTableRows}
        />
      )}
    </div>
  );
}
