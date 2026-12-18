"use client";

import { useEffect, useRef, useState } from "react";
import { Sun, Moon, BookOpen, Check } from "lucide-react";
import { useApp, type ThemeMode } from "@/components/providers/AppProvider";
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
    id: "light",
    labelKey: "navThemeLight",
    icon: Sun,
    bgSwatch: "#fafaf8",
    accentSwatch: "#2c5f4b",
    borderSwatch: "#d0ccc0",
  },
  {
    id: "sepia",
    labelKey: "navThemeSepia",
    icon: BookOpen,
    bgSwatch: "#f5eedf",
    accentSwatch: "#7a4b2a",
    borderSwatch: "#c8b698",
  },
  {
    id: "dark",
    labelKey: "navThemeDark",
    icon: Moon,
    bgSwatch: "#141413",
    accentSwatch: "#5fa88a",
    borderSwatch: "#3e3c37",
  },
];

export function ThemeMenu() {
  const { theme, setTheme, t } = useApp();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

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

  const current =
    THEME_OPTIONS.find((opt) => opt.id === theme) ?? THEME_OPTIONS[0];
  const CurrentIcon = current.icon;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`${t("navThemeTitle")}: ${t(current.labelKey)}`}
        title={`${t("navThemeTitle")}: ${t(current.labelKey)}`}
        className="flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors cursor-pointer"
        style={{
          backgroundColor: open ? "var(--bg-hover)" : "var(--bg-elevated)",
          borderColor: open ? "var(--border-strong)" : "var(--border-subtle)",
          color: "var(--text-secondary)",
        }}
      >
        <CurrentIcon className="h-3.5 w-3.5" />
        <span
          className="h-2.5 w-2.5 rounded-full border"
          style={{
            backgroundColor: current.bgSwatch,
            borderColor: current.accentSwatch,
          }}
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-48 rounded-2xl border p-1.5 shadow-lg z-50"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div
            className="px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            {t("navThemeTitle")}
          </div>
          <div className="space-y-0.5">
            {THEME_OPTIONS.map((opt) => {
              const active = theme === opt.id;
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  onClick={() => {
                    setTheme(opt.id);
                    setOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "transparent",
                    color: active ? "var(--accent)" : "var(--text-primary)",
                  }}
                >
                  <span className="flex items-center gap-2.5">
                    <span
                      className="flex h-5 w-5 items-center justify-center rounded-full border shadow-2xs"
                      style={{
                        backgroundColor: opt.bgSwatch,
                        borderColor: opt.borderSwatch,
                      }}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: opt.accentSwatch }}
                      />
                    </span>
                    <Icon className="h-3.5 w-3.5 opacity-80" />
                    <span>{t(opt.labelKey)}</span>
                  </span>
                  {active && <Check className="h-3.5 w-3.5" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
