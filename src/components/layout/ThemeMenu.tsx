"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Sun, Moon, BookOpen, Check, Sparkles, SlidersHorizontal } from "lucide-react";
import { useApp, type ThemeMode } from "@/components/providers/AppProvider";
import {
  CLASSIC_THEME_ID,
  CURATED_UI_THEMES,
  emitAiSettingsUpdated,
  findStudioThemeById,
  updateAppSettingsApi,
  usePreferences,
  type UiThemeDefinition,
} from "@/features/settings";
import type { TranslationKey } from "@/lib/i18n/translations";

interface ThemeOption {
  id: ThemeMode;
  labelKey: TranslationKey;
  icon: typeof Sun;
  bgSwatch: string;
  accentSwatch: string;
  borderSwatch: string;
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: "dark",
    labelKey: "navThemeDark",
    icon: Moon,
    bgSwatch: "#0b0d11",
    accentSwatch: "#8db4ff",
    borderSwatch: "#2b3447",
  },
  {
    id: "light",
    labelKey: "navThemeLight",
    icon: Sun,
    bgSwatch: "#fbfcfd",
    accentSwatch: "#1d4ed8",
    borderSwatch: "#cbd3e1",
  },
  {
    id: "sepia",
    labelKey: "navThemeSepia",
    icon: BookOpen,
    bgSwatch: "#f5eedf",
    accentSwatch: "#7a4b2a",
    borderSwatch: "#c8b698",
  },
];

function ThemeMenuDropdown({
  isSidebar,
  isVi,
  theme,
  t,
  activeStudioTheme,
  customThemes,
  onSelectClassic,
  onSelectStudio,
  onClose,
}: {
  isSidebar: boolean;
  isVi: boolean;
  theme: ThemeMode;
  t: (key: TranslationKey) => string;
  activeStudioTheme: UiThemeDefinition | null;
  customThemes: UiThemeDefinition[];
  onSelectClassic: (mode: ThemeMode) => void;
  onSelectStudio: (item: UiThemeDefinition) => void;
  onClose: () => void;
}) {
  const renderStudioItem = (item: UiThemeDefinition) => {
    const active = activeStudioTheme?.id === item.id;
    const itemName = isVi && item.nameVi ? item.nameVi : item.name;
    return (
      <button
        key={item.id}
        type="button"
        role="menuitemradio"
        aria-checked={active}
        onClick={() => onSelectStudio(item)}
        className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer"
        style={{
          backgroundColor: active ? "var(--accent-soft)" : "transparent",
          color: active ? "var(--accent)" : "var(--text-primary)",
        }}
      >
        <span className="flex items-center gap-2 min-w-0">
          <span
            className="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border shadow-2xs"
            style={{
              backgroundColor: item.palette.bgPrimary,
              borderColor: item.palette.borderStrong,
            }}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: item.palette.accent }}
            />
          </span>
          <span className="truncate">{itemName}</span>
        </span>
        {active && <Check className="h-3.5 w-3.5 shrink-0" />}
      </button>
    );
  };

  return (
    <div
      role="menu"
      className={
        isSidebar
          ? "absolute left-0 bottom-full mb-1.5 w-60 rounded-xl border p-1.5 shadow-xl z-50"
          : "absolute right-0 mt-2 w-60 rounded-xl border p-1.5 shadow-xl z-50"
      }
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
      }}
    >
      <div
        className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider"
        style={{ color: "var(--text-muted)" }}
      >
        {isVi ? "Cơ bản (Classic)" : "Classic"}
      </div>
      <div className="grid grid-cols-3 gap-1 pb-1.5">
        {THEME_OPTIONS.map((opt) => {
          const active = !activeStudioTheme && theme === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="menuitemradio"
              aria-checked={active}
              onClick={() => onSelectClassic(opt.id)}
              className="flex flex-col items-center gap-1 rounded-lg border px-1.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer"
              style={{
                backgroundColor: active ? "var(--accent-soft)" : "var(--bg-primary)",
                borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                color: active ? "var(--accent)" : "var(--text-primary)",
              }}
            >
              <span
                className="flex h-4 w-4 items-center justify-center rounded-full border"
                style={{
                  backgroundColor: opt.bgSwatch,
                  borderColor: opt.borderSwatch,
                }}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: opt.accentSwatch }}
                />
              </span>
              <span className="truncate">{t(opt.labelKey)}</span>
            </button>
          );
        })}
      </div>

      {customThemes.length > 0 && (
        <div className="border-t pt-1.5 pb-1" style={{ borderColor: "var(--border-subtle)" }}>
          <div
            className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            {isVi ? "Theme của bạn" : "My Custom Themes"}
          </div>
          <div className="max-h-28 overflow-y-auto space-y-0.5">
            {customThemes.map(renderStudioItem)}
          </div>
        </div>
      )}

      <div className="border-t pt-1.5" style={{ borderColor: "var(--border-subtle)" }}>
        <div
          className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {isVi ? "Studio Giao diện" : "Theme Studio"}
        </div>
        <div className="max-h-48 overflow-y-auto space-y-0.5 pr-0.5">
          {CURATED_UI_THEMES.map(renderStudioItem)}
        </div>
      </div>

      <div className="mt-1.5 border-t pt-1.5" style={{ borderColor: "var(--border-subtle)" }}>
        <Link
          href="/settings?tab=theme-studio"
          onClick={onClose}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors"
          style={{
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent)",
          }}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>{isVi ? "Mở Studio Giao diện" : "Open Theme Studio"}</span>
        </Link>
      </div>
    </div>
  );
}

export function ThemeMenu({
  variant = "button",
  collapsed = false,
}: {
  variant?: "button" | "sidebar";
  collapsed?: boolean;
}) {
  const { theme, setTheme, locale, t } = useApp();
  const { uiThemeStudio, appAppearanceSettings } = usePreferences();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isVi = locale === "vi";

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const activeStudioTheme = useMemo(
    () => findStudioThemeById(uiThemeStudio, uiThemeStudio.activeThemeId),
    [uiThemeStudio]
  );

  const currentClassic =
    THEME_OPTIONS.find((opt) => opt.id === theme) ?? THEME_OPTIONS[0];
  const CurrentIcon = activeStudioTheme ? Sparkles : currentClassic.icon;
  const currentLabel = activeStudioTheme
    ? isVi && activeStudioTheme.nameVi
      ? activeStudioTheme.nameVi
      : activeStudioTheme.name
    : t(currentClassic.labelKey);

  const applyClassicTheme = (mode: ThemeMode) => {
    const patch: Record<string, unknown> = {};
    if (uiThemeStudio.activeThemeId !== CLASSIC_THEME_ID) {
      patch.uiThemeStudio = { ...uiThemeStudio, activeThemeId: CLASSIC_THEME_ID };
    }
    if (appAppearanceSettings.followSystemTheme) {
      patch.appAppearanceSettings = { ...appAppearanceSettings, followSystemTheme: false };
    }
    if (Object.keys(patch).length > 0) {
      emitAiSettingsUpdated(patch);
      void updateAppSettingsApi(patch).catch(() => {});
    }
    setTheme(mode);
    setOpen(false);
  };

  const applyStudioTheme = (item: UiThemeDefinition) => {
    const nextStudio = { ...uiThemeStudio, activeThemeId: item.id };
    const patch = appAppearanceSettings.followSystemTheme
      ? {
          uiThemeStudio: nextStudio,
          appAppearanceSettings: { ...appAppearanceSettings, followSystemTheme: false },
        }
      : { uiThemeStudio: nextStudio };
    emitAiSettingsUpdated(patch);
    void updateAppSettingsApi(patch).catch(() => {});
    setOpen(false);
  };

  const isSidebar = variant === "sidebar";

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={
          isSidebar && !collapsed
            ? undefined
            : `${t("navThemeTitle")}: ${currentLabel}`
        }
        title={`${t("navThemeTitle")}: ${currentLabel}`}
        className={
          isSidebar
            ? collapsed
              ? "flex h-9 w-full items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-bg-hover/70 hover:text-text-primary cursor-pointer"
              : "flex h-9 w-full items-center justify-between gap-2.5 rounded-lg px-2.5 text-[13px] font-medium text-text-secondary transition-colors hover:bg-bg-hover/70 hover:text-text-primary cursor-pointer"
            : "flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer"
        }
        style={
          isSidebar
            ? {
                backgroundColor: open ? "var(--bg-hover)" : "transparent",
                color: open ? "var(--text-primary)" : undefined,
              }
            : {
                backgroundColor: open ? "var(--bg-hover)" : "var(--bg-elevated)",
                borderColor: open ? "var(--border-strong)" : "var(--border-subtle)",
                color: "var(--text-secondary)",
              }
        }
      >
        {isSidebar ? (
          <>
            <span className="flex items-center gap-2.5 min-w-0">
              <CurrentIcon className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">{t("navThemeTitle")}</span>}
            </span>
            {!collapsed && (
              <span className="text-[11px] text-text-muted truncate max-w-[92px]">
                {currentLabel}
              </span>
            )}
          </>
        ) : (
          <>
            <CurrentIcon className="h-3.5 w-3.5" />
            <span
              className="h-2.5 w-2.5 rounded-full border"
              style={{
                backgroundColor: activeStudioTheme?.palette.bgPrimary ?? currentClassic.bgSwatch,
                borderColor: activeStudioTheme?.palette.accent ?? currentClassic.accentSwatch,
              }}
            />
          </>
        )}
      </button>

      {open && (
        <ThemeMenuDropdown
          isSidebar={isSidebar}
          isVi={isVi}
          theme={theme}
          t={t}
          activeStudioTheme={activeStudioTheme}
          customThemes={uiThemeStudio.customThemes}
          onSelectClassic={applyClassicTheme}
          onSelectStudio={applyStudioTheme}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}
