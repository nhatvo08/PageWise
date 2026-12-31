/**
 * Strict parser, serializer, import/export validator, and theme resolver
 * for PageWise UI Theme Studio. Zero raw CSS allowed.
 */

import {
  deriveAccentHover,
  deriveDefaultHighlights,
  isSafeHighlightColor,
  normalizeHex6,
  pickAccessibleForeground,
} from "./contrast";
import { CLASSIC_THEME_PALETTES, CURATED_UI_THEMES } from "./presets";
import {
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
  type UiThemeDefinition,
  type UiThemeStudioSettings,
} from "./types";

const SAFE_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

function pickEnum<T extends string>(
  raw: unknown,
  allowed: readonly T[],
  fallback: T
): T {
  return typeof raw === "string" && (allowed as readonly string[]).includes(raw)
    ? (raw as T)
    : fallback;
}

function sanitizePalette(
  raw: unknown,
  baseMode: ThemeBaseMode
): ThemePaletteTokens {
  const base = CLASSIC_THEME_PALETTES[baseMode];
  const hl = deriveDefaultHighlights(baseMode);
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  const accent = normalizeHex6(obj.accent, base.accent);
  const accentHover = normalizeHex6(
    obj.accentHover,
    deriveAccentHover(accent, baseMode)
  );
  const accentForeground = normalizeHex6(
    obj.accentForeground,
    pickAccessibleForeground(accent)
  );

  const pickHl = (val: unknown, fallback: string) =>
    isSafeHighlightColor(val) ? val.trim() : fallback;

  return {
    bgPrimary: normalizeHex6(obj.bgPrimary, base.bgPrimary),
    bgSecondary: normalizeHex6(obj.bgSecondary, base.bgSecondary),
    bgElevated: normalizeHex6(obj.bgElevated, base.bgElevated),
    bgHover: normalizeHex6(obj.bgHover, base.bgHover),
    sidebarBg: normalizeHex6(obj.sidebarBg, base.sidebarBg),
    navActiveBg: normalizeHex6(obj.navActiveBg, base.navActiveBg),
    textPrimary: normalizeHex6(obj.textPrimary, base.textPrimary),
    textSecondary: normalizeHex6(obj.textSecondary, base.textSecondary),
    textMuted: normalizeHex6(obj.textMuted, base.textMuted),
    borderSubtle: normalizeHex6(obj.borderSubtle, base.borderSubtle),
    borderStrong: normalizeHex6(obj.borderStrong, base.borderStrong),
    accent,
    accentHover,
    accentForeground,
    hlYellow: pickHl(obj.hlYellow, hl.hlYellow),
    hlGreen: pickHl(obj.hlGreen, hl.hlGreen),
    hlBlue: pickHl(obj.hlBlue, hl.hlBlue),
    hlPink: pickHl(obj.hlPink, hl.hlPink),
    hlPurple: pickHl(obj.hlPurple, hl.hlPurple),
  };
}

function sanitizeStyle(raw: unknown) {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  return {
    surfaceStyle: pickEnum<ThemeSurfaceStyle>(
      obj.surfaceStyle,
      ["flat", "elevated", "glass", "soft"],
      DEFAULT_THEME_UI_STYLE.surfaceStyle
    ),
    atmosphere: pickEnum<ThemeAtmosphere>(
      obj.atmosphere,
      ["none", "aurora", "dots", "grid"],
      DEFAULT_THEME_UI_STYLE.atmosphere
    ),
    atmosphereIntensity: pickEnum<ThemeAtmosphereIntensity>(
      obj.atmosphereIntensity,
      ["subtle", "medium", "vivid"],
      DEFAULT_THEME_UI_STYLE.atmosphereIntensity
    ),
    radiusScale: pickEnum<ThemeRadiusScale>(
      obj.radiusScale,
      ["sharp", "balanced", "rounded", "pill"],
      DEFAULT_THEME_UI_STYLE.radiusScale
    ),
    borderContrast: pickEnum<ThemeBorderContrast>(
      obj.borderContrast,
      ["subtle", "standard", "crisp"],
      DEFAULT_THEME_UI_STYLE.borderContrast
    ),
    headingFont: pickEnum<ThemeFontChoice>(
      obj.headingFont,
      ["inherit", "sans", "serif", "mono"],
      DEFAULT_THEME_UI_STYLE.headingFont
    ),
    bodyFont: pickEnum<ThemeFontChoice>(
      obj.bodyFont,
      ["inherit", "sans", "serif", "mono"],
      DEFAULT_THEME_UI_STYLE.bodyFont
    ),
    scrollbarStyle: pickEnum<ThemeScrollbarStyle>(
      obj.scrollbarStyle,
      ["minimal", "accent", "thin"],
      DEFAULT_THEME_UI_STYLE.scrollbarStyle
    ),
    auroraColorA: normalizeHex6(
      obj.auroraColorA,
      DEFAULT_THEME_UI_STYLE.auroraColorA
    ),
    auroraColorB: normalizeHex6(
      obj.auroraColorB,
      DEFAULT_THEME_UI_STYLE.auroraColorB
    ),
  };
}

export function sanitizeCustomTheme(
  raw: unknown,
  fallbackIndex = 0
): UiThemeDefinition | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const name =
    typeof obj.name === "string" && obj.name.trim()
      ? obj.name.trim().slice(0, 48)
      : `Custom Theme ${fallbackIndex + 1}`;
  const rawId = typeof obj.id === "string" ? obj.id.trim() : "";
  const id = SAFE_ID_RE.test(rawId)
    ? rawId
    : `custom-${Date.now().toString(36)}-${fallbackIndex}`;

  const baseMode = pickEnum<ThemeBaseMode>(
    obj.baseMode,
    ["dark", "light", "sepia"],
    "dark"
  );
  const defaultCat: ThemeCategory =
    baseMode === "sepia" ? "paper" : baseMode === "light" ? "light" : "dark";
  const category = pickEnum<ThemeCategory>(
    obj.category,
    ["dark", "light", "paper", "artistic"],
    defaultCat
  );

  const description =
    typeof obj.description === "string"
      ? obj.description.trim().slice(0, 140)
      : undefined;

  return {
    id,
    name,
    description,
    category,
    baseMode,
    builtin: false,
    palette: sanitizePalette(obj.palette, baseMode),
    style: sanitizeStyle(obj.style),
  };
}

function isKnownThemeId(
  id: string,
  customThemes: readonly UiThemeDefinition[]
): boolean {
  if (id === CLASSIC_THEME_ID) return true;
  if (CURATED_UI_THEMES.some((t) => t.id === id)) return true;
  return customThemes.some((t) => t.id === id);
}

export function parseUiThemeStudioSettings(
  raw: string | undefined
): UiThemeStudioSettings {
  if (!raw || !raw.trim()) {
    return {
      ...DEFAULT_UI_THEME_STUDIO_SETTINGS,
      customThemes: [],
    };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<UiThemeStudioSettings>;
    const seenIds = new Set<string>([
      CLASSIC_THEME_ID,
      ...CURATED_UI_THEMES.map((t) => t.id),
    ]);
    const customThemes: UiThemeDefinition[] = [];
    if (Array.isArray(parsed.customThemes)) {
      for (let i = 0; i < parsed.customThemes.length && customThemes.length < MAX_CUSTOM_THEMES; i++) {
        const clean = sanitizeCustomTheme(parsed.customThemes[i], i);
        if (!clean || seenIds.has(clean.id)) continue;
        seenIds.add(clean.id);
        customThemes.push(clean);
      }
    }

    const pickId = (val: unknown) =>
      typeof val === "string" && isKnownThemeId(val, customThemes)
        ? val
        : CLASSIC_THEME_ID;

    return {
      activeThemeId: pickId(parsed.activeThemeId),
      systemLightThemeId: pickId(parsed.systemLightThemeId),
      systemDarkThemeId: pickId(parsed.systemDarkThemeId),
      customThemes,
    };
  } catch {
    return {
      ...DEFAULT_UI_THEME_STUDIO_SETTINGS,
      customThemes: [],
    };
  }
}

export function getAllStudioThemes(
  studio: UiThemeStudioSettings
): UiThemeDefinition[] {
  return [...CURATED_UI_THEMES, ...studio.customThemes];
}

export function findStudioThemeById(
  studio: UiThemeStudioSettings,
  id: string
): UiThemeDefinition | null {
  if (!id || id === CLASSIC_THEME_ID) return null;
  return (
    CURATED_UI_THEMES.find((t) => t.id === id) ??
    studio.customThemes.find((t) => t.id === id) ??
    null
  );
}

export function resolveActiveStudioTheme(
  studio: UiThemeStudioSettings,
  opts: { followSystemTheme: boolean; osPrefersDark: boolean }
): UiThemeDefinition | null {
  const targetId = opts.followSystemTheme
    ? opts.osPrefersDark
      ? studio.systemDarkThemeId
      : studio.systemLightThemeId
    : studio.activeThemeId;
  return findStudioThemeById(studio, targetId);
}

export function createCustomThemeFromSource(
  source: UiThemeDefinition | ThemeBaseMode,
  name: string,
  existingIds: readonly string[] = []
): UiThemeDefinition {
  const slug =
    name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 28) || "theme";
  let id = `custom-${slug}`;
  let suffix = 2;
  const taken = new Set([
    CLASSIC_THEME_ID,
    ...CURATED_UI_THEMES.map((t) => t.id),
    ...existingIds,
  ]);
  while (taken.has(id)) {
    id = `custom-${slug}-${suffix++}`;
  }

  if (typeof source === "string") {
    const palette = { ...CLASSIC_THEME_PALETTES[source] };
    return {
      id,
      name: name.trim().slice(0, 48) || "My Custom Theme",
      description: "",
      category: source === "sepia" ? "paper" : source,
      baseMode: source,
      builtin: false,
      palette,
      style: {
        ...DEFAULT_THEME_UI_STYLE,
        auroraColorA: palette.accent,
        auroraColorB: palette.accentHover,
      },
    };
  }

  return {
    id,
    name: name.trim().slice(0, 48) || `${source.name} Remix`,
    description: source.description ?? "",
    category: source.category,
    baseMode: source.baseMode,
    builtin: false,
    palette: { ...source.palette },
    style: { ...source.style },
  };
}

export interface ThemeExportBundle {
  schema: "pagewise-ui-theme-v1";
  exportedAt: string;
  themes: UiThemeDefinition[];
}

export function serializeThemeExport(themes: UiThemeDefinition[]): string {
  const bundle: ThemeExportBundle = {
    schema: "pagewise-ui-theme-v1",
    exportedAt: new Date().toISOString(),
    themes: themes.map((t) => ({
      ...t,
      builtin: false,
    })),
  };
  return JSON.stringify(bundle, null, 2);
}

export function parseImportedThemePayload(
  rawJson: string,
  existingIds: readonly string[] = []
): { ok: true; themes: UiThemeDefinition[] } | { ok: false; error: string } {
  if (!rawJson.trim()) {
    return { ok: false, error: "Empty JSON payload." };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: "Invalid JSON syntax." };
  }

  const rawList: unknown[] = Array.isArray(parsed)
    ? parsed
    : parsed &&
        typeof parsed === "object" &&
        Array.isArray((parsed as { themes?: unknown }).themes)
      ? ((parsed as { themes: unknown[] }).themes)
      : parsed && typeof parsed === "object"
        ? [parsed]
        : [];

  if (rawList.length === 0) {
    return { ok: false, error: "No valid theme objects found in JSON." };
  }

  const taken = new Set<string>([
    CLASSIC_THEME_ID,
    ...CURATED_UI_THEMES.map((t) => t.id),
    ...existingIds,
  ]);
  const imported: UiThemeDefinition[] = [];

  for (let i = 0; i < rawList.length && imported.length < MAX_CUSTOM_THEMES; i++) {
    const clean = sanitizeCustomTheme(rawList[i], i);
    if (!clean) continue;
    let id = clean.id.startsWith("custom-") ? clean.id : `custom-${clean.id}`;
    let n = 2;
    while (taken.has(id)) {
      id = `${clean.id.slice(0, 48)}-${n++}`;
    }
    taken.add(id);
    imported.push({ ...clean, id, builtin: false });
  }

  if (imported.length === 0) {
    return { ok: false, error: "No valid theme definitions could be parsed." };
  }

  return { ok: true, themes: imported };
}
