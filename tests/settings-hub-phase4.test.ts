import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetDbForTests } from "@/db";
import { settingsRegistry, settingsSectionRegistry } from "@/core";
import {
  BUILTIN_PROFILE_PRESETS,
  DEFAULT_APP_APPEARANCE_SETTINGS,
  buildGlobalAccentVars,
  findKeybindingConflicts,
  getEffectiveKeybindings,
  isValidHexColor,
  normalizeShortcutLabel,
  parseAppAppearanceSettings,
  parseKeybindingsMap,
} from "@/features/settings";
import { applySettingsJson, getRawGlobalSettingsMap } from "@/features/settings/server";

describe("Settings Hub Phase 4 — Appearance Tokens, Keybindings & Built-in Presets", () => {
  let tmpDir: string;
  const origDataDir = process.env.PAGEWISE_DATA_DIR;

  beforeEach(() => {
    resetDbForTests();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-settings-p4-"));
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

  it("validates hex colors and builds safe design-token CSS vars", () => {
    expect(isValidHexColor("#2563eb")).toBe(true);
    expect(isValidHexColor("#123; background:url(evil)")).toBe(false);

    const parsed = parseAppAppearanceSettings(
      JSON.stringify({
        accentMode: "custom",
        customAccentHex: "not-a-color",
        uiDensity: "compact",
        appFontFamily: "serif",
        reducedMotion: true,
        followSystemTheme: true,
      })
    );
    expect(parsed.customAccentHex).toBe("#2563eb");
    expect(parsed.uiDensity).toBe("compact");
    expect(parsed.appFontFamily).toBe("serif");
    expect(parsed.reducedMotion).toBe(true);
    expect(parsed.followSystemTheme).toBe(true);

    expect(buildGlobalAccentVars(DEFAULT_APP_APPEARANCE_SETTINGS, "dark")).toBeNull();
    const vars = buildGlobalAccentVars(
      { ...DEFAULT_APP_APPEARANCE_SETTINGS, accentMode: "custom", customAccentHex: "#fef08a" },
      "light"
    );
    expect(vars?.["--accent"]).toBe("#fef08a");
    expect(vars?.["--accent-foreground"]).toBe("#0f172a"); // dark text on light yellow
    expect(vars?.["--accent-soft"]).toContain("rgba(");
  });

  it("normalizes shortcuts and detects keybinding conflicts", () => {
    expect(normalizeShortcutLabel("control + shift + p")).toBe("Ctrl+Shift+P");
    const map = parseKeybindingsMap(
      JSON.stringify({
        newNote: "alt+k",
        newChat: "Alt+K",
        unknownAction: "Ctrl+Z",
      })
    );
    expect(Object.keys(map)).toEqual(["newNote", "newChat"]);
    const effective = getEffectiveKeybindings(map);
    expect(effective.openCommandPalette).toBe("Ctrl+K");
    const conflicts = findKeybindingConflicts(map);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].actionIds).toEqual(["newNote", "newChat"]);
  });

  it("applies every built-in profile preset cleanly with zero skipped keys", () => {
    expect(BUILTIN_PROFILE_PRESETS).toHaveLength(3);
    for (const preset of BUILTIN_PROFILE_PRESETS) {
      const res = applySettingsJson(preset.settings, "merge");
      expect(res.skippedKeys).toEqual([]);
      expect(res.appliedCount).toBe(Object.keys(preset.settings).length);
    }
    const raw = getRawGlobalSettingsMap();
    expect(raw.explanationStyle).toBe("concise");
  });

  it("registers all sections and keys across all 4 phases", () => {
    expect(settingsSectionRegistry.has("keybindings")).toBe(true);
    expect(settingsSectionRegistry.has("scope-overrides")).toBe(true);
    expect(settingsRegistry.has("appAppearanceSettings")).toBe(true);
    expect(settingsRegistry.has("keybindingsMap")).toBe(true);
    expect(settingsRegistry.size()).toBeGreaterThanOrEqual(40);
  });
});
