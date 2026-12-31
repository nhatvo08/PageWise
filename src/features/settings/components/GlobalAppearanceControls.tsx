"use client";

import React, { useEffect } from "react";
import { Check, Palette, RotateCcw } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import {
  DEFAULT_APP_APPEARANCE_SETTINGS,
  GLOBAL_ACCENT_PRESETS,
  isValidHexColor,
  type AppAppearanceSettings,
  type AppFontFamilyMode,
  type UiDensityMode,
} from "../appearance-keybindings-types";
import { applyUiThemeStudioToDom, resolveActiveStudioTheme } from "../theme-studio";
import { usePreferences } from "./SettingsRuntime";
import type { SaveIndicatorState } from "../types";
import { SaveStatusBadge } from "./SaveStatusBadge";

export interface GlobalAppearanceControlsProps {
  locale: "vi" | "en";
  settings: AppAppearanceSettings;
  saveStatus: SaveIndicatorState;
  onChange: (next: AppAppearanceSettings, immediate?: boolean) => void;
}

export function GlobalAppearanceControls({
  locale,
  settings,
  saveStatus,
  onChange,
}: GlobalAppearanceControlsProps) {
  const { theme, t } = useApp();
  const { uiThemeStudio } = usePreferences();
  const isVi = locale === "vi";

  useEffect(() => {
    const osDark =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    const activeStudio = resolveActiveStudioTheme(uiThemeStudio, {
      followSystemTheme: settings.followSystemTheme,
      osPrefersDark: osDark,
    });
    applyUiThemeStudioToDom(activeStudio, settings, activeStudio?.baseMode ?? theme);
  }, [settings, theme, uiThemeStudio]);

  const patch = (partial: Partial<AppAppearanceSettings>, immediate = true) => {
    onChange({ ...settings, ...partial }, immediate);
  };

  return (
    <section
      className="rounded-xl border p-5 sm:p-6 space-y-5"
      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <Palette className="h-5 w-5 mt-0.5 shrink-0" style={{ color: "var(--accent)" }} />
          <div>
            <h2 className="text-base font-semibold">
              {isVi ? "Màu nhấn, Mật độ & Chuyển động toàn app" : "Global Accent, Density & Motion"}
            </h2>
            <p className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
              {t("settingsAppearanceHelp")}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <SaveStatusBadge status={saveStatus} />
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_APP_APPEARANCE_SETTINGS }, true)}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] cursor-pointer hover:bg-[var(--bg-secondary)]"
            style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
          >
            <RotateCcw className="h-3 w-3" />
            <span>{isVi ? "Mặc định" : "Reset"}</span>
          </button>
        </div>
      </div>

      {/* Accent Swatches + Custom Hex */}
      <div className="space-y-2">
        <span className="text-xs font-semibold">
          {isVi ? "Màu nhấn toàn ứng dụng (Accent)" : "Global Accent Color"}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {GLOBAL_ACCENT_PRESETS.map((preset) => {
            const active = settings.accentMode === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => patch({ accentMode: preset.id })}
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "var(--bg-primary)",
                  borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                <span
                  className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full"
                  style={{ backgroundColor: preset.swatch }}
                >
                  {active && <Check className="h-2.5 w-2.5 text-white" />}
                </span>
                <span>{isVi ? preset.labelVi : preset.labelEn}</span>
              </button>
            );
          })}

          <label
            className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs cursor-pointer"
            style={{
              backgroundColor:
                settings.accentMode === "custom" ? "var(--accent-soft)" : "var(--bg-primary)",
              borderColor:
                settings.accentMode === "custom" ? "var(--accent)" : "var(--border-subtle)",
            }}
          >
            <input
              type="color"
              value={isValidHexColor(settings.customAccentHex) ? settings.customAccentHex : "#2563eb"}
              onChange={(e) => patch({ accentMode: "custom", customAccentHex: e.target.value })}
              className="h-4 w-4 rounded border-0 cursor-pointer bg-transparent p-0"
            />
            <span className="font-mono text-[11px]">{settings.customAccentHex}</span>
          </label>
        </div>
      </div>

      {/* Density & Font */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div className="space-y-1.5">
          <span className="font-semibold block">{isVi ? "Mật độ giao diện" : "UI Density"}</span>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: "comfortable", vi: "Thoải mái", en: "Comfortable" },
                { id: "compact", vi: "Gọn gàng", en: "Compact" },
              ] as Array<{ id: UiDensityMode; vi: string; en: string }>
            ).map((opt) => {
              const active = settings.uiDensity === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => patch({ uiDensity: opt.id })}
                  className="rounded-lg border px-3 py-2 font-medium cursor-pointer"
                  style={{
                    backgroundColor: active ? "var(--accent-soft)" : "var(--bg-primary)",
                    borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  {isVi ? opt.vi : opt.en}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="font-semibold block">{isVi ? "Font chữ giao diện" : "App Interface Font"}</span>
          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                { id: "system", label: "System" },
                { id: "inter", label: "Sans" },
                { id: "serif", label: "Serif" },
                { id: "mono", label: "Mono" },
              ] as Array<{ id: AppFontFamilyMode; label: string }>
            ).map((opt) => {
              const active = settings.appFontFamily === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => patch({ appFontFamily: opt.id })}
                  className="rounded-lg border px-2 py-2 font-medium cursor-pointer"
                  style={{
                    backgroundColor: active ? "var(--accent-soft)" : "var(--bg-primary)",
                    borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Motion & System Theme */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        <label
          className="rounded-lg border p-3 flex items-center gap-2 cursor-pointer"
          style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        >
          <input
            type="checkbox"
            checked={settings.reducedMotion}
            onChange={(e) => patch({ reducedMotion: e.target.checked })}
            className="accent-[var(--accent)]"
          />
          <span className="font-medium">
            {isVi ? "Giảm hiệu ứng chuyển động (Reduced Motion)" : "Reduce animations & motion"}
          </span>
        </label>
        <label
          className="rounded-lg border p-3 flex items-center gap-2 cursor-pointer"
          style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        >
          <input
            type="checkbox"
            checked={settings.followSystemTheme}
            onChange={(e) => patch({ followSystemTheme: e.target.checked })}
            className="accent-[var(--accent)]"
          />
          <span className="font-medium">
            {isVi ? "Theo chủ đề hệ điều hành (System Theme)" : "Follow OS color scheme"}
          </span>
        </label>
      </div>
    </section>
  );
}
