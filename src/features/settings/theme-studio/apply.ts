/**
 * Safe DOM CSS-variable & data-attribute engine + zero-flash localStorage cache
 * for PageWise UI Theme Studio.
 */

import type { ThemeMode } from "@/components/providers/AppProvider";
import {
  applyGlobalAppearanceTokens,
  type AppAppearanceSettings,
} from "../appearance-keybindings-types";
import { deriveAccentSoft, hexToRgba } from "./contrast";
import type { UiThemeDefinition } from "./types";

export const THEME_STUDIO_CACHE_KEY = "pw_theme_studio_v1";

const MANAGED_CSS_VARS = [
  "--bg-primary",
  "--bg-secondary",
  "--bg-elevated",
  "--bg-hover",
  "--sidebar-bg",
  "--nav-active-bg",
  "--text-primary",
  "--text-secondary",
  "--text-muted",
  "--border-subtle",
  "--border-strong",
  "--accent",
  "--accent-hover",
  "--accent-soft",
  "--accent-foreground",
  "--hl-yellow",
  "--hl-green",
  "--hl-blue",
  "--hl-pink",
  "--hl-purple",
  "--pw-aurora-a",
  "--pw-aurora-b",
  "--pw-glass-surface",
  "--pw-glass-sidebar",
] as const;

const MANAGED_DATA_ATTRS = [
  "data-ui-theme",
  "data-ui-surface",
  "data-ui-atmosphere",
  "data-ui-atmosphere-intensity",
  "data-ui-radius",
  "data-ui-border",
  "data-ui-heading-font",
  "data-ui-body-font",
  "data-ui-scrollbar",
] as const;

export function buildStudioCssVars(theme: UiThemeDefinition): Record<string, string> {
  const { palette, style, baseMode } = theme;
  return {
    "--bg-primary": palette.bgPrimary,
    "--bg-secondary": palette.bgSecondary,
    "--bg-elevated": palette.bgElevated,
    "--bg-hover": palette.bgHover,
    "--sidebar-bg": palette.sidebarBg,
    "--nav-active-bg": palette.navActiveBg,
    "--text-primary": palette.textPrimary,
    "--text-secondary": palette.textSecondary,
    "--text-muted": palette.textMuted,
    "--border-subtle": palette.borderSubtle,
    "--border-strong": palette.borderStrong,
    "--accent": palette.accent,
    "--accent-hover": palette.accentHover,
    "--accent-soft": deriveAccentSoft(palette.accent, baseMode),
    "--accent-foreground": palette.accentForeground,
    "--hl-yellow": palette.hlYellow,
    "--hl-green": palette.hlGreen,
    "--hl-blue": palette.hlBlue,
    "--hl-pink": palette.hlPink,
    "--hl-purple": palette.hlPurple,
    "--pw-aurora-a": style.auroraColorA,
    "--pw-aurora-b": style.auroraColorB,
    "--pw-glass-surface": hexToRgba(palette.bgElevated, baseMode === "dark" ? 0.72 : 0.78),
    "--pw-glass-sidebar": hexToRgba(palette.sidebarBg, baseMode === "dark" ? 0.78 : 0.82),
  };
}

export function buildStudioDataAttrs(theme: UiThemeDefinition): Record<string, string> {
  const { style } = theme;
  return {
    "data-ui-theme": theme.id,
    "data-ui-surface": style.surfaceStyle,
    "data-ui-atmosphere": style.atmosphere,
    "data-ui-atmosphere-intensity": style.atmosphereIntensity,
    "data-ui-radius": style.radiusScale,
    "data-ui-border": style.borderContrast,
    "data-ui-heading-font": style.headingFont,
    "data-ui-body-font": style.bodyFont,
    "data-ui-scrollbar": style.scrollbarStyle,
  };
}

export function clearStudioDomTokens(root: HTMLElement): void {
  for (const key of MANAGED_CSS_VARS) {
    root.style.removeProperty(key);
  }
  for (const attr of MANAGED_DATA_ATTRS) {
    root.removeAttribute(attr);
  }
}

export function cacheStudioThemeSnapshot(theme: UiThemeDefinition | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!theme) {
      localStorage.removeItem(THEME_STUDIO_CACHE_KEY);
      return;
    }
    const payload = {
      baseMode: theme.baseMode,
      vars: buildStudioCssVars(theme),
      attrs: buildStudioDataAttrs(theme),
    };
    localStorage.setItem(THEME_STUDIO_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private mode failures
  }
}

export function applyUiThemeStudioToDom(
  studioTheme: UiThemeDefinition | null,
  globalAppearance: AppAppearanceSettings,
  effectiveBaseTheme: ThemeMode
): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;

  clearStudioDomTokens(root);

  if (studioTheme) {
    const vars = buildStudioCssVars(studioTheme);
    const attrs = buildStudioDataAttrs(studioTheme);
    for (const [k, v] of Object.entries(vars)) {
      root.style.setProperty(k, v);
    }
    for (const [k, v] of Object.entries(attrs)) {
      root.setAttribute(k, v);
    }

    // Apply global density / motion / optional accent override without clobbering studio tokens
    if (globalAppearance.reducedMotion) {
      root.setAttribute("data-reduced-motion", "true");
    } else {
      root.removeAttribute("data-reduced-motion");
    }
    if (globalAppearance.uiDensity === "compact") {
      root.setAttribute("data-ui-density", "compact");
    } else {
      root.removeAttribute("data-ui-density");
    }
    if (studioTheme.style.bodyFont === "inherit" && globalAppearance.appFontFamily !== "inter") {
      root.setAttribute("data-app-font", globalAppearance.appFontFamily);
    } else {
      root.removeAttribute("data-app-font");
    }
    return;
  }

  // Classic mode: delegate cleanly to existing global appearance controls
  applyGlobalAppearanceTokens(globalAppearance, effectiveBaseTheme);
}
