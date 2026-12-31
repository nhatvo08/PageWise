"use client";

import { Sparkles } from "lucide-react";
import {
  deriveAccentHover,
  harmonizeSurfacesFromBase,
  isSafeHex6,
  pickAccessibleForeground,
  type ThemeBaseMode,
  type ThemePaletteTokens,
} from "../../theme-studio";

interface ColorFieldSpec {
  key: keyof ThemePaletteTokens;
  labelVi: string;
  labelEn: string;
}

const SURFACE_FIELDS: readonly ColorFieldSpec[] = [
  { key: "bgPrimary", labelVi: "Nền chính", labelEn: "Primary background" },
  { key: "bgSecondary", labelVi: "Nền phụ", labelEn: "Secondary background" },
  { key: "bgElevated", labelVi: "Nền thẻ nổi", labelEn: "Elevated card" },
  { key: "bgHover", labelVi: "Nền khi di chuột", labelEn: "Hover surface" },
  { key: "sidebarBg", labelVi: "Nền thanh bên", labelEn: "Sidebar background" },
  { key: "navActiveBg", labelVi: "Mục menu đang chọn", labelEn: "Active nav item" },
];

const TEXT_BORDER_FIELDS: readonly ColorFieldSpec[] = [
  { key: "textPrimary", labelVi: "Chữ chính", labelEn: "Primary text" },
  { key: "textSecondary", labelVi: "Chữ phụ", labelEn: "Secondary text" },
  { key: "textMuted", labelVi: "Chữ mờ / chú thích", labelEn: "Muted text" },
  { key: "borderSubtle", labelVi: "Viền mảnh", labelEn: "Subtle border" },
  { key: "borderStrong", labelVi: "Viền đậm", labelEn: "Strong border" },
];

const ACCENT_FIELDS: readonly ColorFieldSpec[] = [
  { key: "accent", labelVi: "Màu nhấn chính", labelEn: "Accent color" },
  { key: "accentHover", labelVi: "Màu nhấn Hover", labelEn: "Accent hover" },
  { key: "accentForeground", labelVi: "Chữ trên nút nhấn", labelEn: "Accent foreground" },
];

function ColorSwatchInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
}) {
  const safeVal = isSafeHex6(value) ? value : "#3b82f6";
  return (
    <label
      className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs min-w-0"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <span className="truncate font-medium" style={{ color: "var(--text-primary)" }}>
        {label}
      </span>
      <span className="flex items-center gap-1.5 shrink-0">
        <input
          type="color"
          aria-label={label}
          value={safeVal}
          onChange={(e) => onChange(e.target.value)}
          className="h-5 w-6 rounded border-0 bg-transparent p-0 cursor-pointer"
        />
        <span
          className="font-mono text-[11px] uppercase w-[60px] text-right"
          style={{ color: "var(--text-muted)" }}
        >
          {safeVal}
        </span>
      </span>
    </label>
  );
}

export interface ThemePaletteEditorProps {
  palette: ThemePaletteTokens;
  baseMode: ThemeBaseMode;
  locale: "vi" | "en";
  onChange: (next: ThemePaletteTokens) => void;
}

export function ThemePaletteEditor({
  palette,
  baseMode,
  locale,
  onChange,
}: ThemePaletteEditorProps) {
  const isVi = locale === "vi";

  const updateField = (key: keyof ThemePaletteTokens, value: string) => {
    if (key === "accent" && isSafeHex6(value)) {
      onChange({
        ...palette,
        accent: value,
        accentHover: deriveAccentHover(value, baseMode),
        accentForeground: pickAccessibleForeground(value),
      });
      return;
    }
    onChange({ ...palette, [key]: value });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
          {isVi
            ? "Chỉnh từng màu chi tiết hoặc nhấn Phối màu tự động từ Nền chính & Màu nhấn."
            : "Fine-tune every semantic token or auto-harmonize from Primary Bg & Accent."}
        </p>
        <button
          type="button"
          onClick={() =>
            onChange(harmonizeSurfacesFromBase(palette.bgPrimary, palette.accent, baseMode))
          }
          className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:opacity-85"
          style={{
            backgroundColor: "var(--accent-soft)",
            borderColor: "var(--accent)",
            color: "var(--accent)",
          }}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>{isVi ? "Phối màu hài hòa tự động" : "Auto-harmonize surfaces"}</span>
        </button>
      </div>

      {/* Surfaces */}
      <div className="space-y-2">
        <h4 className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
          {isVi ? "Bề mặt & Bố cục" : "Surfaces & Layout"}
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {SURFACE_FIELDS.map((field) => (
            <ColorSwatchInput
              key={field.key}
              label={isVi ? field.labelVi : field.labelEn}
              value={palette[field.key]}
              onChange={(val) => updateField(field.key, val)}
            />
          ))}
        </div>
      </div>

      {/* Typography & Borders */}
      <div className="space-y-2">
        <h4 className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
          {isVi ? "Chữ & Đường viền" : "Typography & Borders"}
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {TEXT_BORDER_FIELDS.map((field) => (
            <ColorSwatchInput
              key={field.key}
              label={isVi ? field.labelVi : field.labelEn}
              value={palette[field.key]}
              onChange={(val) => updateField(field.key, val)}
            />
          ))}
        </div>
      </div>

      {/* Accent */}
      <div className="space-y-2">
        <h4 className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
          {isVi ? "Màu nhấn & Tương tác" : "Accent & Interactive"}
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {ACCENT_FIELDS.map((field) => (
            <ColorSwatchInput
              key={field.key}
              label={isVi ? field.labelVi : field.labelEn}
              value={palette[field.key]}
              onChange={(val) => updateField(field.key, val)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
