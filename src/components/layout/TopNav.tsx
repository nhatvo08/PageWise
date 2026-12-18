"use client";

import { useEffect, useRef, useState } from "react";
import { AccountMenu } from "@/features/auth";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookMarked,
  ChevronDown,
  Languages,
  Menu,
  Plus,
  Search,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { cn } from "@/lib/utils";
import {
  PRIMARY_NAV_ITEMS,
  MORE_NAV_ITEMS,
  SETTINGS_NAV_ITEM,
  QUICK_CREATE_ACTIONS,
  isNavItemActive,
  isFullBleedWorkspacePath,
} from "./nav-config";
import { ThemeMenu } from "./ThemeMenu";
import { CommandPalette } from "./CommandPalette";
import { MobileNavDrawer } from "./MobileNavDrawer";

export function TopNav() {
  const pathname = usePathname() || "/";
  const { locale, setLocale, t } = useApp();

  const [moreOpen, setMoreOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const moreRef = useRef<HTMLDivElement | null>(null);
  const createRef = useRef<HTMLDivElement | null>(null);

  const isFullBleed = isFullBleedWorkspacePath(pathname);
  const isMoreActive = MORE_NAV_ITEMS.some((item) =>
    isNavItemActive(pathname, item)
  );
  const isSettingsActive = isNavItemActive(pathname, SETTINGS_NAV_ITEM);
  const SettingsIcon = SETTINGS_NAV_ITEM.icon;

  // Close menus on route transition
  useEffect(() => {
    setMoreOpen(false);
    setCreateOpen(false);
    setMobileOpen(false);
  }, [pathname]);

  // Global Ctrl+K / Cmd+K shortcut for Command Palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Click-outside & Escape handling for desktop popovers
  useEffect(() => {
    if (!moreOpen && !createOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (moreOpen && moreRef.current && !moreRef.current.contains(target)) {
        setMoreOpen(false);
      }
      if (
        createOpen &&
        createRef.current &&
        !createRef.current.contains(target)
      ) {
        setCreateOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMoreOpen(false);
        setCreateOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [moreOpen, createOpen]);

  return (
    <>
      <header
        className="sticky top-0 z-30 shrink-0 border-b backdrop-blur-md transition-colors"
        style={{
          backgroundColor:
            "color-mix(in srgb, var(--bg-primary) 86%, transparent)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div
          className={cn(
            "flex h-14 items-center justify-between gap-3",
            isFullBleed
              ? "w-full px-4 sm:px-5"
              : "mx-auto w-full max-w-7xl px-4 sm:px-6"
          )}
        >
          {/* Left: Editorial Brand Wordmark */}
          <div className="flex items-center gap-5 min-w-0">
            <Link
              href="/"
              className="group flex shrink-0 items-center gap-2.5 focus:outline-none"
            >
              <div
                className="flex h-8 w-8 items-center justify-center rounded-xl shadow-xs transition-transform duration-150 group-hover:scale-[1.04]"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
              >
                <BookMarked className="h-4 w-4" />
              </div>
              <span
                className="font-serif text-[18px] font-semibold tracking-tight leading-none"
                style={{ color: "var(--text-primary)" }}
              >
                {t("appName")}
              </span>
            </Link>

            {/* Center-left: Segmented Pill Navigation Rail (Desktop) */}
            <nav
              aria-label="Primary"
              className="hidden lg:flex items-center gap-0.5 rounded-full border p-1"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {PRIMARY_NAV_ITEMS.map((item) => {
                const active = isNavItemActive(pathname, item);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium transition-all duration-150 whitespace-nowrap",
                      !active && "hover:opacity-85"
                    )}
                    style={{
                      backgroundColor: active
                        ? "var(--bg-elevated)"
                        : "transparent",
                      color: active ? "var(--accent)" : "var(--text-secondary)",
                      boxShadow: active
                        ? "0 1px 2px rgba(0, 0, 0, 0.06), 0 0 0 1px var(--border-subtle)"
                        : "none",
                    }}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{t(item.labelKey)}</span>
                  </Link>
                );
              })}

              {/* Extensible "More" Dropdown */}
              {MORE_NAV_ITEMS.length > 0 && (
                <div ref={moreRef} className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setMoreOpen((prev) => !prev);
                      setCreateOpen(false);
                    }}
                    aria-expanded={moreOpen}
                    aria-haspopup="menu"
                    className={cn(
                      "flex items-center gap-1 rounded-full px-3 py-1.5 text-[13px] font-medium transition-all duration-150 whitespace-nowrap cursor-pointer",
                      !isMoreActive && !moreOpen && "hover:opacity-85"
                    )}
                    style={{
                      backgroundColor:
                        isMoreActive || moreOpen
                          ? "var(--bg-elevated)"
                          : "transparent",
                      color: isMoreActive
                        ? "var(--accent)"
                        : moreOpen
                          ? "var(--text-primary)"
                          : "var(--text-secondary)",
                      boxShadow:
                        isMoreActive || moreOpen
                          ? "0 1px 2px rgba(0, 0, 0, 0.06), 0 0 0 1px var(--border-subtle)"
                          : "none",
                    }}
                  >
                    <span>{t("navMore")}</span>
                    <ChevronDown
                      className={cn(
                        "h-3.5 w-3.5 transition-transform duration-150",
                        moreOpen && "rotate-180"
                      )}
                    />
                  </button>

                  {moreOpen && (
                    <div
                      role="menu"
                      className="absolute left-0 mt-2.5 w-72 rounded-2xl border p-2 shadow-xl z-50"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div
                        className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {t("navMoreHeading")}
                      </div>
                      <div className="space-y-1">
                        {MORE_NAV_ITEMS.map((item) => {
                          const active = isNavItemActive(pathname, item);
                          const Icon = item.icon;
                          return (
                            <Link
                              key={item.id}
                              href={item.href}
                              role="menuitem"
                              onClick={() => setMoreOpen(false)}
                              className="flex items-start gap-3 rounded-xl p-2.5 transition-colors"
                              style={{
                                backgroundColor: active
                                  ? "var(--accent-soft)"
                                  : "transparent",
                                color: active
                                  ? "var(--accent)"
                                  : "var(--text-primary)",
                              }}
                            >
                              <div
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border"
                                style={{
                                  backgroundColor: active
                                    ? "var(--bg-elevated)"
                                    : "var(--bg-secondary)",
                                  borderColor: "var(--border-subtle)",
                                  color: active
                                    ? "var(--accent)"
                                    : "var(--text-secondary)",
                                }}
                              >
                                <Icon className="h-4 w-4" />
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-medium leading-tight">
                                  {t(item.labelKey)}
                                </div>
                                {item.descriptionKey && (
                                  <div
                                    className="mt-0.5 text-xs leading-snug"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    {t(item.descriptionKey)}
                                  </div>
                                )}
                              </div>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </nav>
          </div>

          {/* Right: Utilities Cluster */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Command Palette Trigger */}
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label={t("navSearchTrigger")}
              title={`${t("navSearchTrigger")} (Ctrl+K)`}
              className="flex h-8 items-center gap-2 rounded-full border px-2.5 text-xs font-medium transition-colors hover:opacity-90 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden xl:inline pr-1 text-[12px]">
                {t("navSearchTrigger")}
              </span>
              <kbd
                className="hidden sm:inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-[10px] leading-none"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                }}
              >
                Ctrl K
              </kbd>
            </button>

            {/* Quick Create (+) Dropdown */}
            <div ref={createRef} className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => {
                  setCreateOpen((prev) => !prev);
                  setMoreOpen(false);
                }}
                aria-expanded={createOpen}
                aria-haspopup="menu"
                aria-label={t("navQuickCreate")}
                title={t("navQuickCreate")}
                className="flex h-8 items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition-colors cursor-pointer"
                style={{
                  backgroundColor: createOpen
                    ? "var(--accent)"
                    : "var(--accent-soft)",
                  borderColor: "color-mix(in srgb, var(--accent) 25%, transparent)",
                  color: createOpen
                    ? "var(--accent-foreground)"
                    : "var(--accent)",
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden 2xl:inline">{t("navQuickCreate")}</span>
              </button>

              {createOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-72 rounded-2xl border p-2 shadow-xl z-50"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div
                    className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {t("navQuickCreate")}
                  </div>
                  <div className="space-y-0.5">
                    {QUICK_CREATE_ACTIONS.map((action) => {
                      const Icon = action.icon;
                      return (
                        <Link
                          key={action.id}
                          href={action.href}
                          role="menuitem"
                          onClick={() => setCreateOpen(false)}
                          className="flex items-start gap-3 rounded-xl p-2.5 transition-colors hover:opacity-90"
                          style={{ color: "var(--text-primary)" }}
                        >
                          <div
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                            style={{
                              backgroundColor: "var(--accent-soft)",
                              color: "var(--accent)",
                            }}
                          >
                            <Icon className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-medium leading-tight">
                              {t(action.labelKey)}
                            </div>
                            <div
                              className="mt-0.5 text-xs leading-snug"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {t(action.descriptionKey)}
                            </div>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div
              className="hidden sm:block h-4 w-px mx-0.5"
              style={{ backgroundColor: "var(--border-subtle)" }}
            />

            {/* Language Switcher */}
            <button
              type="button"
              onClick={() => setLocale(locale === "vi" ? "en" : "vi")}
              className="hidden sm:inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition-colors hover:opacity-85 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              title={t("languageLabel")}
              aria-label={t("navSwitchLanguage")}
            >
              <Languages className="h-3.5 w-3.5" />
              <span>{locale.toUpperCase()}</span>
            </button>

            {/* Direct Theme Popover (Light / Sepia / Dark) */}
            <div className="hidden sm:block">
              <ThemeMenu />
            </div>

            {/* Settings Icon Link */}
            <Link
              href={SETTINGS_NAV_ITEM.href}
              aria-current={isSettingsActive ? "page" : undefined}
              aria-label={t("navSettings")}
              title={t("navSettings")}
              className="hidden lg:inline-flex h-8 w-8 items-center justify-center rounded-full border transition-colors hover:opacity-90"
              style={{
                backgroundColor: isSettingsActive
                  ? "var(--accent-soft)"
                  : "var(--bg-elevated)",
                borderColor: isSettingsActive
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                color: isSettingsActive
                  ? "var(--accent)"
                  : "var(--text-secondary)",
              }}
            >
              <SettingsIcon className="h-3.5 w-3.5" />
            </Link>

            <AccountMenu />

            {/* Mobile/Tablet Menu Trigger */}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label={t("navMenuOpen")}
              className="flex lg:hidden h-8 w-8 items-center justify-center rounded-full border transition-colors cursor-pointer"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
      />

      <MobileNavDrawer
        open={mobileOpen}
        pathname={pathname}
        onClose={() => setMobileOpen(false)}
      />
    </>
  );
}
