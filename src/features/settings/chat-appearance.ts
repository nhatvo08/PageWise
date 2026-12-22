export type ChatMessageStyle = "bubble" | "flat" | "card";
export type ChatAccentPreset =
  | "default"
  | "emerald"
  | "blue"
  | "indigo"
  | "amber"
  | "rose"
  | "mono";
export type ChatFontFamily = "sans" | "serif" | "mono";
export type ChatContentWidth = "narrow" | "standard" | "wide" | "full";

export interface ChatAppearanceSettings {
  messageStyle: ChatMessageStyle;
  accentPreset: ChatAccentPreset;
  fontFamily: ChatFontFamily;
  fontSize: number; // 13..18
  lineHeight: number; // 1.4..1.9
  contentWidth: ChatContentWidth;
  showAvatars: boolean;
  showModelBadge: boolean;
  showTokenUsage: boolean;
  expandThinkingByDefault: boolean;
}

export const DEFAULT_CHAT_APPEARANCE: ChatAppearanceSettings = {
  messageStyle: "bubble",
  accentPreset: "default",
  fontFamily: "sans",
  fontSize: 14.5,
  lineHeight: 1.65,
  contentWidth: "standard",
  showAvatars: true,
  showModelBadge: true,
  showTokenUsage: true,
  expandThinkingByDefault: false,
};

export interface ChatAccentPaletteItem {
  id: ChatAccentPreset;
  labelVi: string;
  labelEn: string;
  swatch: string;
  light: { accent: string; soft: string; foreground: string };
  dark: { accent: string; soft: string; foreground: string };
}

export const CHAT_ACCENT_PRESETS: readonly ChatAccentPaletteItem[] = [
  {
    id: "default",
    labelVi: "Theo Theme",
    labelEn: "Theme Default",
    swatch: "var(--accent)",
    light: { accent: "", soft: "", foreground: "" },
    dark: { accent: "", soft: "", foreground: "" },
  },
  {
    id: "emerald",
    labelVi: "Lục bảo",
    labelEn: "Emerald",
    swatch: "#10b981",
    light: {
      accent: "#059669",
      soft: "rgba(5, 150, 105, 0.12)",
      foreground: "#ffffff",
    },
    dark: {
      accent: "#34d399",
      soft: "rgba(52, 211, 153, 0.16)",
      foreground: "#052e16",
    },
  },
  {
    id: "blue",
    labelVi: "Xanh dương",
    labelEn: "Ocean Blue",
    swatch: "#2563eb",
    light: {
      accent: "#2563eb",
      soft: "rgba(37, 99, 235, 0.12)",
      foreground: "#ffffff",
    },
    dark: {
      accent: "#60a5fa",
      soft: "rgba(96, 165, 250, 0.16)",
      foreground: "#0f172a",
    },
  },
  {
    id: "indigo",
    labelVi: "Tím Indigo",
    labelEn: "Indigo",
    swatch: "#6366f1",
    light: {
      accent: "#4f46e5",
      soft: "rgba(79, 70, 229, 0.12)",
      foreground: "#ffffff",
    },
    dark: {
      accent: "#818cf8",
      soft: "rgba(129, 140, 248, 0.17)",
      foreground: "#1e1b4b",
    },
  },
  {
    id: "amber",
    labelVi: "Hổ phách",
    labelEn: "Amber",
    swatch: "#d97706",
    light: {
      accent: "#b45309",
      soft: "rgba(180, 83, 9, 0.12)",
      foreground: "#ffffff",
    },
    dark: {
      accent: "#fbbf24",
      soft: "rgba(251, 191, 36, 0.16)",
      foreground: "#451a03",
    },
  },
  {
    id: "rose",
    labelVi: "San hô",
    labelEn: "Rose",
    swatch: "#e11d48",
    light: {
      accent: "#be123c",
      soft: "rgba(190, 18, 60, 0.11)",
      foreground: "#ffffff",
    },
    dark: {
      accent: "#fb7185",
      soft: "rgba(251, 113, 133, 0.16)",
      foreground: "#4c0519",
    },
  },
  {
    id: "mono",
    labelVi: "Đơn sắc",
    labelEn: "Monochrome",
    swatch: "#52525b",
    light: {
      accent: "#27272a",
      soft: "rgba(39, 39, 42, 0.10)",
      foreground: "#fafafa",
    },
    dark: {
      accent: "#e4e4e7",
      soft: "rgba(228, 228, 231, 0.14)",
      foreground: "#18181b",
    },
  },
];

export function getChatAccentCssVars(
  preset: ChatAccentPreset,
  themeMode: "light" | "dark" | "sepia"
): Record<string, string> | undefined {
  if (preset === "default") return undefined;
  const found = CHAT_ACCENT_PRESETS.find((p) => p.id === preset);
  if (!found) return undefined;
  const tokens = themeMode === "dark" ? found.dark : found.light;
  if (!tokens.accent) return undefined;
  return {
    "--accent": tokens.accent,
    "--accent-soft": tokens.soft,
    "--accent-foreground": tokens.foreground,
  };
}

export function getChatFontCssFamily(font: ChatFontFamily): string {
  if (font === "serif") return "Georgia, Cambria, 'Times New Roman', serif";
  if (font === "mono") {
    return "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
  }
  return "inherit";
}

export function getChatWidthClass(width: ChatContentWidth): string {
  if (width === "narrow") return "max-w-2xl";
  if (width === "wide") return "max-w-4xl";
  if (width === "full") return "max-w-6xl";
  return "max-w-3xl";
}

export function parseChatAppearance(
  raw: string | undefined
): ChatAppearanceSettings {
  if (!raw) return { ...DEFAULT_CHAT_APPEARANCE };
  try {
    const p = JSON.parse(raw) as Partial<ChatAppearanceSettings>;
    const messageStyle: ChatMessageStyle =
      p.messageStyle === "flat" || p.messageStyle === "card"
        ? p.messageStyle
        : "bubble";
    const accentPreset: ChatAccentPreset =
      p.accentPreset === "emerald" ||
      p.accentPreset === "blue" ||
      p.accentPreset === "indigo" ||
      p.accentPreset === "amber" ||
      p.accentPreset === "rose" ||
      p.accentPreset === "mono"
        ? p.accentPreset
        : "default";
    const fontFamily: ChatFontFamily =
      p.fontFamily === "serif" || p.fontFamily === "mono"
        ? p.fontFamily
        : "sans";
    const contentWidth: ChatContentWidth =
      p.contentWidth === "narrow" ||
      p.contentWidth === "wide" ||
      p.contentWidth === "full"
        ? p.contentWidth
        : "standard";
    const rawSize = Number(p.fontSize);
    const fontSize = Number.isFinite(rawSize)
      ? Math.min(18, Math.max(13, Math.round(rawSize * 2) / 2))
      : DEFAULT_CHAT_APPEARANCE.fontSize;
    const rawLh = Number(p.lineHeight);
    const lineHeight = Number.isFinite(rawLh)
      ? Math.min(1.9, Math.max(1.4, Math.round(rawLh * 20) / 20))
      : DEFAULT_CHAT_APPEARANCE.lineHeight;

    return {
      messageStyle,
      accentPreset,
      fontFamily,
      fontSize,
      lineHeight,
      contentWidth,
      showAvatars: p.showAvatars !== false,
      showModelBadge: p.showModelBadge !== false,
      showTokenUsage: p.showTokenUsage !== false,
      expandThinkingByDefault: p.expandThinkingByDefault === true,
    };
  } catch {
    return { ...DEFAULT_CHAT_APPEARANCE };
  }
}
