/**
 * Client-safe data model for PageWise UI Theme Studio.
 * Zero raw CSS injection — every token is a strictly validated design value.
 */

export type ThemeBaseMode = "dark" | "light" | "sepia";

export type ThemeCategory = "dark" | "light" | "paper" | "artistic";

export type ThemeSurfaceStyle = "flat" | "elevated" | "glass" | "soft";

export type ThemeAtmosphere = "none" | "aurora" | "dots" | "grid";

export type ThemeAtmosphereIntensity = "subtle" | "medium" | "vivid";

export type ThemeRadiusScale = "sharp" | "balanced" | "rounded" | "pill";

export type ThemeBorderContrast = "subtle" | "standard" | "crisp";

export type ThemeFontChoice = "inherit" | "sans" | "serif" | "mono";

export type ThemeScrollbarStyle = "minimal" | "accent" | "thin";

export interface ThemePaletteTokens {
  bgPrimary: string;
  bgSecondary: string;
  bgElevated: string;
  bgHover: string;
  sidebarBg: string;
  navActiveBg: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  borderSubtle: string;
  borderStrong: string;
  accent: string;
  accentHover: string;
  accentForeground: string;
  hlYellow: string;
  hlGreen: string;
  hlBlue: string;
  hlPink: string;
  hlPurple: string;
}

export interface ThemeUiStyleTokens {
  surfaceStyle: ThemeSurfaceStyle;
  atmosphere: ThemeAtmosphere;
  atmosphereIntensity: ThemeAtmosphereIntensity;
  radiusScale: ThemeRadiusScale;
  borderContrast: ThemeBorderContrast;
  headingFont: ThemeFontChoice;
  bodyFont: ThemeFontChoice;
  scrollbarStyle: ThemeScrollbarStyle;
  auroraColorA: string;
  auroraColorB: string;
}

export interface UiThemeDefinition {
  id: string;
  name: string;
  nameVi?: string;
  description?: string;
  descriptionVi?: string;
  category: ThemeCategory;
  baseMode: ThemeBaseMode;
  builtin?: boolean;
  palette: ThemePaletteTokens;
  style: ThemeUiStyleTokens;
}

export interface UiThemeStudioSettings {
  /** `"classic"` defers to standard Light/Dark/Sepia; otherwise a curated or custom theme ID. */
  activeThemeId: string;
  /** Preferred theme ID when `followSystemTheme` is active and OS is light. */
  systemLightThemeId: string;
  /** Preferred theme ID when `followSystemTheme` is active and OS is dark. */
  systemDarkThemeId: string;
  /** User-created or remixed custom themes (max 24). */
  customThemes: UiThemeDefinition[];
}

export const CLASSIC_THEME_ID = "classic";
export const MAX_CUSTOM_THEMES = 24;

export const DEFAULT_THEME_UI_STYLE: ThemeUiStyleTokens = {
  surfaceStyle: "flat",
  atmosphere: "none",
  atmosphereIntensity: "subtle",
  radiusScale: "balanced",
  borderContrast: "standard",
  headingFont: "inherit",
  bodyFont: "inherit",
  scrollbarStyle: "minimal",
  auroraColorA: "#38bdf8",
  auroraColorB: "#818cf8",
};

export const DEFAULT_UI_THEME_STUDIO_SETTINGS: UiThemeStudioSettings = {
  activeThemeId: CLASSIC_THEME_ID,
  systemLightThemeId: CLASSIC_THEME_ID,
  systemDarkThemeId: CLASSIC_THEME_ID,
  customThemes: [],
};
