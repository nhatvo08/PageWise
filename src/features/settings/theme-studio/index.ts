export {
  CLASSIC_THEME_ID,
  DEFAULT_THEME_UI_STYLE,
  DEFAULT_UI_THEME_STUDIO_SETTINGS,
  MAX_CUSTOM_THEMES,
  type ThemeAtmosphere,
  type ThemeAtmosphereIntensity,
  type ThemeBaseMode,
  type ThemeBorderContrast,
  type ThemeCategory,
  type ThemeFontChoice,
  type ThemePaletteTokens,
  type ThemeRadiusScale,
  type ThemeScrollbarStyle,
  type ThemeSurfaceStyle,
  type ThemeUiStyleTokens,
  type UiThemeDefinition,
  type UiThemeStudioSettings,
} from "./types";

export {
  autoFixPaletteContrast,
  classifyContrast,
  contrastRatio,
  deriveAccentHover,
  deriveAccentSoft,
  deriveDefaultHighlights,
  evaluatePaletteContrast,
  harmonizeSurfacesFromBase,
  hexToRgb,
  hexToRgba,
  isSafeHex6,
  isSafeHighlightColor,
  mixHex,
  normalizeHex6,
  pickAccessibleForeground,
  relativeLuminance,
  rgbToHex,
  type ContrastCheckItem,
  type ContrastLevel,
} from "./contrast";

export {
  CLASSIC_THEME_PALETTES,
  CURATED_UI_THEMES,
  findCuratedThemeById,
} from "./presets";

export {
  createCustomThemeFromSource,
  findStudioThemeById,
  getAllStudioThemes,
  parseImportedThemePayload,
  parseUiThemeStudioSettings,
  resolveActiveStudioTheme,
  sanitizeCustomTheme,
  serializeThemeExport,
  type ThemeExportBundle,
} from "./parser";

export {
  THEME_STUDIO_CACHE_KEY,
  applyUiThemeStudioToDom,
  buildStudioCssVars,
  buildStudioDataAttrs,
  cacheStudioThemeSnapshot,
  clearStudioDomTokens,
} from "./apply";
