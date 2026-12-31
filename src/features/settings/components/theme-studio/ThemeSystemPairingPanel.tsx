"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import {
  CLASSIC_THEME_ID,
  getAllStudioThemes,
  type UiThemeStudioSettings,
} from "../../theme-studio";

export interface ThemeSystemPairingPanelProps {
  locale: "vi" | "en";
  followSystemTheme: boolean;
  studio: UiThemeStudioSettings;
  onToggleFollowSystem: (next: boolean) => void;
  onChangePairing: (patch: {
    systemLightThemeId?: string;
    systemDarkThemeId?: string;
  }) => void;
}

export function ThemeSystemPairingPanel({
  locale,
  followSystemTheme,
  studio,
  onToggleFollowSystem,
  onChangePairing,
}: ThemeSystemPairingPanelProps) {
  const isVi = locale === "vi";
  const allThemes = getAllStudioThemes(studio);
  const lightChoices = allThemes.filter((t) => t.baseMode !== "dark");
  const darkChoices = allThemes.filter((t) => t.baseMode === "dark");

  const labelOf = (t: (typeof allThemes)[number]) =>
    isVi && t.nameVi ? `${t.nameVi} (${t.name})` : t.name;

  return (
    <section
      className="rounded-xl border p-4 sm:p-5 space-y-4"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <Monitor className="h-5 w-5 mt-0.5 shrink-0" style={{ color: "var(--accent)" }} />
          <div className="min-w-0">
            <h3 className="text-sm font-semibold">
              {isVi
                ? "Ghép cặp Theme Sáng / Tối theo hệ điều hành"
                : "OS Light / Dark Theme Pairing"}
            </h3>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
              {isVi
                ? "Tự động chuyển đổi giữa hai bộ giao diện ưa thích của bạn khi Windows/macOS đổi chế độ Sáng hoặc Tối."
                : "Automatically switch between your preferred Light and Dark Studio themes when your OS appearance changes."}
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={followSystemTheme}
          onClick={() => onToggleFollowSystem(!followSystemTheme)}
          className="inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer shrink-0"
          style={{
            backgroundColor: followSystemTheme ? "var(--accent-soft)" : "var(--bg-primary)",
            borderColor: followSystemTheme ? "var(--accent)" : "var(--border-subtle)",
            color: followSystemTheme ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          <span>
            {followSystemTheme
              ? isVi
                ? "Đang theo hệ điều hành"
                : "Following OS"
              : isVi
                ? "Tắt (Chọn thủ công)"
                : "Manual"}
          </span>
          <span
            className="inline-flex h-4 w-7 rounded-full p-0.5 transition-colors"
            style={{
              backgroundColor: followSystemTheme ? "var(--accent)" : "var(--border-strong)",
              justifyContent: followSystemTheme ? "flex-end" : "flex-start",
            }}
          >
            <span className="h-3 w-3 rounded-full bg-white" />
          </span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <label
          className="rounded-xl border p-3.5 space-y-2 block"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <span className="flex items-center gap-1.5 font-semibold">
            <Sun className="h-4 w-4" style={{ color: "var(--warning)" }} />
            <span>{isVi ? "Theme khi hệ thống ở chế độ Sáng" : "Preferred Light Mode Theme"}</span>
          </span>
          <select
            value={studio.systemLightThemeId}
            onChange={(e) => onChangePairing({ systemLightThemeId: e.target.value })}
            className="w-full rounded-lg border px-2.5 py-2 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            <option value={CLASSIC_THEME_ID}>
              {isVi ? "Sáng cổ điển (Classic Light)" : "Classic Light"}
            </option>
            {lightChoices.map((t) => (
              <option key={t.id} value={t.id}>
                {labelOf(t)}
              </option>
            ))}
          </select>
        </label>

        <label
          className="rounded-xl border p-3.5 space-y-2 block"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <span className="flex items-center gap-1.5 font-semibold">
            <Moon className="h-4 w-4" style={{ color: "var(--accent)" }} />
            <span>{isVi ? "Theme khi hệ thống ở chế độ Tối" : "Preferred Dark Mode Theme"}</span>
          </span>
          <select
            value={studio.systemDarkThemeId}
            onChange={(e) => onChangePairing({ systemDarkThemeId: e.target.value })}
            className="w-full rounded-lg border px-2.5 py-2 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            <option value={CLASSIC_THEME_ID}>
              {isVi ? "Tối cổ điển (Classic Dark)" : "Classic Dark"}
            </option>
            {darkChoices.map((t) => (
              <option key={t.id} value={t.id}>
                {labelOf(t)}
              </option>
            ))}
          </select>
        </label>
      </div>
    </section>
  );
}
