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

export function ThemeMenu({
  variant = "button",
  collapsed = false,
}: {
  variant?: "button" | "sidebar";
  collapsed?: boolean;
}) {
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
            : `${t("navThemeTitle")}: ${t(current.labelKey)}`
        }
        title={`${t("navThemeTitle")}: ${t(current.labelKey)}`}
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
              <span className="text-[11px] text-text-muted">
                {t(current.labelKey)}
              </span>
            )}
          </>
        ) : (
          <>
            <CurrentIcon className="h-3.5 w-3.5" />
            <span
              className="h-2.5 w-2.5 rounded-full border"
              style={{
                backgroundColor: current.bgSwatch,
                borderColor: current.accentSwatch,
              }}
            />
          </>
        )}
      </button>

      {open && (
        <div
          role="menu"
          className={
            isSidebar
              ? "absolute left-0 bottom-full mb-1.5 w-48 rounded-xl border p-1.5 shadow-xl z-50"
              : "absolute right-0 mt-2 w-48 rounded-xl border p-1.5 shadow-xl z-50"
          }
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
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
