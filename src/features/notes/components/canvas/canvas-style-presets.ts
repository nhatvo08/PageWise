import type { CanvasNodeStyle } from "@/contracts";

export interface CanvasStylePreset {
  id: string;
  labelVi: string;
  labelEn: string;
  style: CanvasNodeStyle;
}

/**
 * Draw.io-inspired 1-click theme/style presets.
 * Always specifies explicit `textColor` when overriding `fill` so shapes remain
 * 100% readable in both Light Mode and Dark Mode.
 */
export const CANVAS_STYLE_PRESETS: CanvasStylePreset[] = [
  {
    id: "clean_white",
    labelVi: "Trắng tối giản",
    labelEn: "Clean White",
    style: {
      fill: "#ffffff",
      stroke: "#64748b",
      strokeWidth: 1.5,
      textColor: "#0f172a",
      shadow: false,
    },
  },
  {
    id: "sky_blue",
    labelVi: "Xanh dương",
    labelEn: "Sky Blue",
    style: {
      fill: "#dbeafe",
      fillGradient: "#eff6ff",
      stroke: "#2563eb",
      strokeWidth: 1.8,
      textColor: "#1e3a8a",
      shadow: false,
    },
  },
  {
    id: "emerald",
    labelVi: "Xanh ngọc",
    labelEn: "Emerald",
    style: {
      fill: "#dcfce7",
      fillGradient: "#f0fdf4",
      stroke: "#16a34a",
      strokeWidth: 1.8,
      textColor: "#14532d",
      shadow: false,
    },
  },
  {
    id: "amber",
    labelVi: "Vàng hổ phách",
    labelEn: "Amber",
    style: {
      fill: "#fef3c7",
      fillGradient: "#fffbeb",
      stroke: "#d97706",
      strokeWidth: 1.8,
      textColor: "#78350f",
      shadow: false,
    },
  },
  {
    id: "rose",
    labelVi: "Đỏ hồng",
    labelEn: "Rose",
    style: {
      fill: "#fee2e2",
      fillGradient: "#fef2f2",
      stroke: "#dc2626",
      strokeWidth: 1.8,
      textColor: "#7f1d1d",
      shadow: false,
    },
  },
  {
    id: "violet",
    labelVi: "Tím nhạt",
    labelEn: "Violet",
    style: {
      fill: "#f3e8ff",
      fillGradient: "#faf5ff",
      stroke: "#7c3aed",
      strokeWidth: 1.8,
      textColor: "#4c1d95",
      shadow: false,
    },
  },
  {
    id: "slate_dark",
    labelVi: "Tối chuyên sâu",
    labelEn: "Slate Dark",
    style: {
      fill: "#1e293b",
      fillGradient: "#334155",
      stroke: "#64748b",
      strokeWidth: 1.8,
      textColor: "#f8fafc",
      shadow: true,
    },
  },
  {
    id: "glass_ocean",
    labelVi: "Kính đại dương",
    labelEn: "Glass Ocean",
    style: {
      fill: "#0ea5e9",
      fillGradient: "#38bdf8",
      stroke: "#0284c7",
      strokeWidth: 1.8,
      textColor: "#ffffff",
      glass: true,
      shadow: true,
    },
  },
  {
    id: "sketch_paper",
    labelVi: "Phác thảo tay",
    labelEn: "Hand Sketch",
    style: {
      fill: "#fffdf7",
      stroke: "#334155",
      strokeWidth: 2,
      textColor: "#1e293b",
      fontFamily: "hand",
      sketch: true,
    },
  },
  {
    id: "blueprint",
    labelVi: "Bản vẽ kỹ thuật",
    labelEn: "Blueprint",
    style: {
      fill: "#1d4ed8",
      stroke: "#93c5fd",
      strokeWidth: 1.6,
      textColor: "#eff6ff",
      fontFamily: "mono",
    },
  },
];

/**
 * Determine a high-contrast default text color when a custom hex fill is set
 * without an explicit `textColor` (prevents unreadable light-on-light in dark mode).
 */
export function getReadableTextColorForFill(
  fill?: string,
  explicitTextColor?: string
): string | undefined {
  if (explicitTextColor) return explicitTextColor;
  if (!fill || fill === "transparent" || !fill.startsWith("#")) return undefined;
  const hex = fill.slice(1);
  const full =
    hex.length === 3
      ? hex
          .split("")
          .map((c) => c + c)
          .join("")
      : hex;
  if (full.length !== 6) return undefined;
  const r = Number.parseInt(full.slice(0, 2), 16);
  const g = Number.parseInt(full.slice(2, 4), 16);
  const b = Number.parseInt(full.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return undefined;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? "#0f172a" : "#f8fafc";
}

export function getFontFamilyCss(
  family?: CanvasNodeStyle["fontFamily"]
): string | undefined {
  switch (family) {
    case "serif":
      return "Georgia, Cambria, 'Times New Roman', serif";
    case "mono":
      return "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
    case "hand":
      return "'Comic Sans MS', 'Segoe Print', 'Bradley Hand', cursive";
    case "sans":
    default:
      return undefined;
  }
}
