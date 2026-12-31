import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetDbForTests } from "@/db";
import { settingsRegistry, settingsSectionRegistry } from "@/core";
import {
  CLASSIC_THEME_ID,
  CURATED_UI_THEMES,
  MAX_CUSTOM_THEMES,
  autoFixPaletteContrast,
  buildStudioCssVars,
  buildStudioDataAttrs,
  createCustomThemeFromSource,
  evaluatePaletteContrast,
  harmonizeSurfacesFromBase,
  parseImportedThemePayload,
  parseUiThemeStudioSettings,
  resolveActiveStudioTheme,
  serializeThemeExport,
} from "@/features/settings";
import {
  applySettingsJson,
  getRawGlobalSettingsMap,
  saveAppSettings,
} from "@/features/settings/server";

describe("UI Theme Studio — Presets, Contrast Engine, Validation & Persistence", () => {
  let tmpDir: string;
  const origDataDir = process.env.PAGEWISE_DATA_DIR;

  beforeEach(() => {
    resetDbForTests();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-theme-studio-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
  });

  afterEach(() => {
    resetDbForTests();
    if (origDataDir === undefined) {
      delete process.env.PAGEWISE_DATA_DIR;
    } else {
      process.env.PAGEWISE_DATA_DIR = origDataDir;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("registers the dedicated theme-studio section and uiThemeStudio key", () => {
    expect(settingsSectionRegistry.has("theme-studio")).toBe(true);
    const section = settingsSectionRegistry.get("theme-studio");
    expect(section?.category).toBe("appearance");
    expect(settingsRegistry.has("uiThemeStudio")).toBe(true);
  });

  it("ships 12 unique curated themes that all pass WCAG AA contrast checks", () => {
    expect(CURATED_UI_THEMES).toHaveLength(12);
    const ids = new Set(CURATED_UI_THEMES.map((t) => t.id));
    expect(ids.size).toBe(12);

    for (const preset of CURATED_UI_THEMES) {
      const checks = evaluatePaletteContrast(preset.palette);
      for (const check of checks) {
        expect(
          check.passed,
          `Preset "${preset.id}" failed WCAG AA on ${check.id} (${check.ratio}:1)`
        ).toBe(true);
      }
      const vars = buildStudioCssVars(preset);
      expect(vars["--bg-primary"]).toBe(preset.palette.bgPrimary);
      expect(vars["--accent"]).toBe(preset.palette.accent);
      const attrs = buildStudioDataAttrs(preset);
      expect(attrs["data-ui-theme"]).toBe(preset.id);
      expect(attrs["data-ui-surface"]).toBe(preset.style.surfaceStyle);
      expect(attrs["data-ui-atmosphere"]).toBe(preset.style.atmosphere);
    }
  });

  it("auto-fixes failing contrast and harmonizes surfaces from primary bg + accent", () => {
    const broken = {
      ...CURATED_UI_THEMES[0].palette,
      bgPrimary: "#111827",
      bgElevated: "#1f2937",
      textPrimary: "#202736",
      textSecondary: "#1c2230",
      accent: "#facc15",
      accentForeground: "#ffffff",
    };
    const before = evaluatePaletteContrast(broken);
    expect(before.some((c) => !c.passed)).toBe(true);

    const fixed = autoFixPaletteContrast(broken, "dark");
    const after = evaluatePaletteContrast(fixed);
    expect(after.every((c) => c.passed)).toBe(true);

    const harmonized = harmonizeSurfacesFromBase("#16202a", "#2dd4bf", "dark");
    expect(evaluatePaletteContrast(harmonized).every((c) => c.passed)).toBe(true);
  });

  it("sanitizes malicious CSS injection attempts and enforces custom theme limits", () => {
    const maliciousRaw = JSON.stringify({
      activeThemeId: "custom-evil",
      customThemes: [
        {
          id: "custom-evil",
          name: "Evil Theme",
          baseMode: "dark",
          category: "artistic",
          palette: {
            bgPrimary: "#000; background-image: url(https://evil.example/x)",
            accent: "expression(alert(1))",
            hlYellow: "javascript:alert(1)",
          },
          style: {
            surfaceStyle: "not-valid-surface",
            atmosphere: "evil-script",
            auroraColorA: "red; --hack: 1",
          },
        },
      ],
    });

    const parsed = parseUiThemeStudioSettings(maliciousRaw);
    expect(parsed.customThemes).toHaveLength(1);
    const clean = parsed.customThemes[0];
    expect(clean.palette.bgPrimary).toMatch(/^#[0-9a-f]{6}$/);
    expect(clean.palette.accent).toMatch(/^#[0-9a-f]{6}$/);
    expect(clean.palette.hlYellow).toContain("rgba(");
    expect(clean.style.surfaceStyle).toBe("flat");
    expect(clean.style.atmosphere).toBe("none");
    expect(clean.style.auroraColorA).toMatch(/^#[0-9a-f]{6}$/);

    // Enforce max 24 custom themes
    const tooMany = Array.from({ length: MAX_CUSTOM_THEMES + 10 }, (_, i) =>
      createCustomThemeFromSource("dark", `Theme ${i + 1}`, [])
    ).map((t, i) => ({ ...t, id: `custom-batch-${i}` }));
    const capped = parseUiThemeStudioSettings(JSON.stringify({ customThemes: tooMany }));
    expect(capped.customThemes).toHaveLength(MAX_CUSTOM_THEMES);
  });

  it("resolves OS light/dark theme pairing cleanly", () => {
    const studio = parseUiThemeStudioSettings(
      JSON.stringify({
        activeThemeId: "tokyo-night",
        systemLightThemeId: "matcha-paper",
        systemDarkThemeId: "midnight-aurora",
        customThemes: [],
      })
    );

    expect(
      resolveActiveStudioTheme(studio, { followSystemTheme: false, osPrefersDark: false })?.id
    ).toBe("tokyo-night");
    expect(
      resolveActiveStudioTheme(studio, { followSystemTheme: true, osPrefersDark: false })?.id
    ).toBe("matcha-paper");
    expect(
      resolveActiveStudioTheme(studio, { followSystemTheme: true, osPrefersDark: true })?.id
    ).toBe("midnight-aurora");

    const classicStudio = parseUiThemeStudioSettings(
      JSON.stringify({ activeThemeId: CLASSIC_THEME_ID })
    );
    expect(
      resolveActiveStudioTheme(classicStudio, { followSystemTheme: false, osPrefersDark: true })
    ).toBeNull();
  });

  it("round-trips theme JSON export & import and persists cleanly in SQLite app_settings", () => {
    const remixed = createCustomThemeFromSource(CURATED_UI_THEMES[0], "My Aurora", []);
    const exported = serializeThemeExport([remixed]);
    const imported = parseImportedThemePayload(exported, [remixed.id]);
    expect(imported.ok).toBe(true);
    if (!imported.ok) return;
    expect(imported.themes).toHaveLength(1);
    expect(imported.themes[0].id).not.toBe(remixed.id);
    expect(imported.themes[0].palette.bgPrimary).toBe(remixed.palette.bgPrimary);

    const payload = JSON.stringify({
      activeThemeId: remixed.id,
      systemLightThemeId: "nord-frost",
      systemDarkThemeId: remixed.id,
      customThemes: [remixed],
    });
    saveAppSettings({ uiThemeStudio: payload });
    const raw = getRawGlobalSettingsMap();
    const restored = parseUiThemeStudioSettings(raw.uiThemeStudio);
    expect(restored.activeThemeId).toBe(remixed.id);
    expect(restored.systemLightThemeId).toBe("nord-frost");
    expect(restored.customThemes).toHaveLength(1);

    const jsonApply = applySettingsJson({ uiThemeStudio: payload }, "merge");
    expect(jsonApply.skippedKeys).toEqual([]);
  });
});
