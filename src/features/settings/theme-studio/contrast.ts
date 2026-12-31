/**
 * WCAG 2.1 contrast calculation, color safety validation, and palette harmonization
 * for PageWise UI Theme Studio.
 */

import type { ThemeBaseMode, ThemePaletteTokens } from "./types";

const HEX6_RE = /^#[0-9a-fA-F]{6}$/;
const RGBA_SAFE_RE =
  /^rgba\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(0(?:\.\d+)?|1(?:\.0+)?|\.\d+)\s*\)$/;

export function isSafeHex6(raw: unknown): raw is string {
  return typeof raw === "string" && HEX6_RE.test(raw.trim());
}

export function normalizeHex6(raw: unknown, fallback: string): string {
  return isSafeHex6(raw) ? raw.trim().toLowerCase() : fallback;
}

export function isSafeHighlightColor(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (HEX6_RE.test(trimmed)) return true;
  const match = RGBA_SAFE_RE.exec(trimmed);
  if (!match) return false;
  const r = Number(match[1]);
  const g = Number(match[2]);
  const b = Number(match[3]);
  const a = Number(match[4]);
  return r <= 255 && g <= 255 && b <= 255 && a >= 0 && a <= 1;
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, "0"))
      .join("")
  );
}

export function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  const clamped = Math.max(0, Math.min(1, Number(alpha.toFixed(2))));
  return `rgba(${r}, ${g}, ${b}, ${clamped})`;
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weightB));
  return rgbToHex(
    r1 + (r2 - r1) * w,
    g1 + (g2 - g1) * w,
    b1 + (b2 - b1) * w
  );
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export type ContrastLevel = "AAA" | "AA" | "AA-Large" | "Fail";

export interface ContrastCheckItem {
  id: "textOnPrimary" | "textOnElevated" | "secondaryOnPrimary" | "accentButton";
  ratio: number;
  level: ContrastLevel;
  passed: boolean;
}

export function classifyContrast(ratio: number): ContrastLevel {
  if (ratio >= 7) return "AAA";
  if (ratio >= 4.5) return "AA";
  if (ratio >= 3) return "AA-Large";
  return "Fail";
}

export function evaluatePaletteContrast(
  palette: ThemePaletteTokens
): ContrastCheckItem[] {
  const items: Array<{
    id: ContrastCheckItem["id"];
    fg: string;
    bg: string;
  }> = [
    { id: "textOnPrimary", fg: palette.textPrimary, bg: palette.bgPrimary },
    { id: "textOnElevated", fg: palette.textPrimary, bg: palette.bgElevated },
    { id: "secondaryOnPrimary", fg: palette.textSecondary, bg: palette.bgPrimary },
    { id: "accentButton", fg: palette.accentForeground, bg: palette.accent },
  ];
  return items.map(({ id, fg, bg }) => {
    const ratio = Number(contrastRatio(fg, bg).toFixed(2));
    return {
      id,
      ratio,
      level: classifyContrast(ratio),
      passed: ratio >= 4.5,
    };
  });
}

export function pickAccessibleForeground(bgHex: string): string {
  const whiteRatio = contrastRatio("#ffffff", bgHex);
  const darkRatio = contrastRatio("#0b0d11", bgHex);
  return darkRatio >= whiteRatio ? "#0b0d11" : "#ffffff";
}

export function deriveAccentHover(accentHex: string, baseMode: ThemeBaseMode): string {
  return baseMode === "dark"
    ? mixHex(accentHex, "#ffffff", 0.16)
    : mixHex(accentHex, "#000000", 0.14);
}

export function deriveAccentSoft(accentHex: string, baseMode: ThemeBaseMode): string {
  return hexToRgba(accentHex, baseMode === "dark" ? 0.16 : 0.12);
}

export function deriveDefaultHighlights(baseMode: ThemeBaseMode): Pick<
  ThemePaletteTokens,
  "hlYellow" | "hlGreen" | "hlBlue" | "hlPink" | "hlPurple"
> {
  if (baseMode === "dark") {
    return {
      hlYellow: "rgba(202, 138, 4, 0.36)",
      hlGreen: "rgba(22, 163, 74, 0.34)",
      hlBlue: "rgba(59, 130, 246, 0.36)",
      hlPink: "rgba(219, 39, 119, 0.34)",
      hlPurple: "rgba(124, 58, 237, 0.36)",
    };
  }
  if (baseMode === "sepia") {
    return {
      hlYellow: "rgba(245, 208, 97, 0.55)",
      hlGreen: "rgba(149, 213, 168, 0.5)",
      hlBlue: "rgba(153, 196, 232, 0.5)",
      hlPink: "rgba(235, 175, 204, 0.5)",
      hlPurple: "rgba(196, 178, 235, 0.5)",
    };
  }
  return {
    hlYellow: "rgba(254, 240, 138, 0.72)",
    hlGreen: "rgba(187, 247, 208, 0.72)",
    hlBlue: "rgba(191, 219, 254, 0.72)",
    hlPink: "rgba(251, 207, 232, 0.72)",
    hlPurple: "rgba(221, 214, 254, 0.72)",
  };
}

function adjustColorTowardTarget(
  fg: string,
  bgA: string,
  bgB: string,
  targetHex: string,
  minRatio: number
): string {
  if (contrastRatio(fg, bgA) >= minRatio && contrastRatio(fg, bgB) >= minRatio) {
    return fg;
  }
  for (let step = 1; step <= 20; step++) {
    const candidate = mixHex(fg, targetHex, step / 20);
    if (
      contrastRatio(candidate, bgA) >= minRatio &&
      contrastRatio(candidate, bgB) >= minRatio
    ) {
      return candidate;
    }
  }
  return targetHex;
}

/**
 * Harmonizes foreground/secondary/accentForeground tokens so all WCAG AA checks pass.
 */
export function autoFixPaletteContrast(
  palette: ThemePaletteTokens,
  baseMode: ThemeBaseMode
): ThemePaletteTokens {
  const darkSurface = relativeLuminance(palette.bgPrimary) < 0.25;
  const targetText = darkSurface ? "#f8fafc" : "#0f172a";

  const textPrimary = adjustColorTowardTarget(
    palette.textPrimary,
    palette.bgPrimary,
    palette.bgElevated,
    targetText,
    7.0
  );
  const textSecondary = adjustColorTowardTarget(
    palette.textSecondary,
    palette.bgPrimary,
    palette.bgElevated,
    targetText,
    4.6
  );
  const textMuted = adjustColorTowardTarget(
    palette.textMuted,
    palette.bgPrimary,
    palette.bgElevated,
    targetText,
    4.5
  );
  const accentForeground = pickAccessibleForeground(palette.accent);
  const accentHover = deriveAccentHover(palette.accent, baseMode);

  return {
    ...palette,
    textPrimary,
    textSecondary,
    textMuted,
    accentForeground,
    accentHover,
  };
}

/**
 * Generates coherent derived surface/border/hover shades from primary bg + accent.
 */
export function harmonizeSurfacesFromBase(
  bgPrimary: string,
  accent: string,
  baseMode: ThemeBaseMode
): ThemePaletteTokens {
  const isDark = baseMode === "dark" || relativeLuminance(bgPrimary) < 0.25;
  const liftTarget = isDark ? "#ffffff" : "#000000";
  const bgSecondary = isDark
    ? mixHex(bgPrimary, "#ffffff", 0.045)
    : mixHex(bgPrimary, "#000000", 0.035);
  const bgElevated = isDark
    ? mixHex(bgPrimary, "#ffffff", 0.075)
    : mixHex(bgPrimary, "#ffffff", 0.85);
  const bgHover = isDark
    ? mixHex(bgPrimary, "#ffffff", 0.11)
    : mixHex(bgPrimary, "#000000", 0.07);
  const sidebarBg = isDark
    ? mixHex(bgPrimary, "#ffffff", 0.025)
    : mixHex(bgPrimary, "#000000", 0.02);
  const navActiveBg = mixHex(bgSecondary, accent, isDark ? 0.18 : 0.12);
  const borderSubtle = mixHex(bgPrimary, liftTarget, isDark ? 0.12 : 0.1);
  const borderStrong = mixHex(bgPrimary, liftTarget, isDark ? 0.22 : 0.2);

  const raw: ThemePaletteTokens = {
    bgPrimary,
    bgSecondary,
    bgElevated,
    bgHover,
    sidebarBg,
    navActiveBg,
    textPrimary: isDark ? "#f1f5f9" : "#111827",
    textSecondary: isDark ? "#a7b4c9" : "#475569",
    textMuted: isDark ? "#8896ad" : "#5c6b80",
    borderSubtle,
    borderStrong,
    accent,
    accentHover: deriveAccentHover(accent, baseMode),
    accentForeground: pickAccessibleForeground(accent),
    ...deriveDefaultHighlights(baseMode),
  };

  return autoFixPaletteContrast(raw, baseMode);
}
