"use client";

import { useLayoutEffect, useRef } from "react";
import Link from "next/link";
import { BookMarked, Languages, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import {
  STUDY_PRIMARY_NAV_ITEMS,
  PRIMARY_NAV_ITEMS,
  MORE_NAV_ITEMS,
  SETTINGS_NAV_ITEM,
  QUICK_CREATE_ACTIONS,
  isNavItemActive,
} from "./nav-config";
import { THEME_OPTIONS } from "./ThemeMenu";
import { WorkspaceModeSwitch } from "./WorkspaceModeSwitch";

interface MobileNavDrawerProps {
  open: boolean;
  pathname: string;
  onClose: () => void;
}

export function MobileNavDrawer({
  open,
  pathname,
  onClose,
}: MobileNavDrawerProps) {
  const {
    theme,
    setTheme,
    locale,
    setLocale,
    workspaceMode,
    t,
  } = useApp();
  const visiblePrimaryItems =
    workspaceMode === "study" ? STUDY_PRIMARY_NAV_ITEMS : PRIMARY_NAV_ITEMS;

  const dialogRef = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  if (!open) return null;

  const SettingsIcon = SETTINGS_NAV_ITEM.icon;
  const settingsActive = isNavItemActive(pathname, SETTINGS_NAV_ITEM);

  return (
    <dialog
      ref={dialogRef}
      onCancel={onClose}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none justify-end border-0 p-0 text-text-primary backdrop:bg-transparent open:flex"
      style={{
        backgroundColor: "rgba(0, 0, 0, 0.4)",
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-modal="true"
      aria-label={t("navMenuOpen")}
    >
      <div
        className="flex h-full w-full max-w-xs flex-col border-l shadow-2xl"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {/* Drawer header */}
        <div
          className="flex h-14 shrink-0 items-center justify-between border-b px-4"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <Link
            href="/"
            onClick={onClose}
            className="flex items-center gap-2.5"
          >
            <div
              className="flex h-7 w-7 items-center justify-center rounded-lg"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              <BookMarked className="h-3.5 w-3.5" />
            </div>
            <span className="font-sans text-[16px] font-semibold tracking-tight text-text-primary">
              {t("appName")}
            </span>
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("navMenuClose")}
            className="flex h-8 w-8 items-center justify-center rounded-lg border transition-colors cursor-pointer"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          <WorkspaceModeSwitch variant="drawer" />

          {/* Primary Workspace */}
          <div>
            <div
              className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              {t("navPrimarySection")}
            </div>
            <nav className="space-y-1">
              {visiblePrimaryItems.map((item) => {
                const active = isNavItemActive(pathname, item);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={onClose}
                    aria-current={active ? "page" : undefined}
                    className="flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors"
                    style={{
                      backgroundColor: active
                        ? "var(--nav-active-bg)"
                        : "transparent",
                      color: active ? "var(--text-primary)" : "var(--text-secondary)",
                    }}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{t(item.labelKey)}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* More / Extensions */}
          {MORE_NAV_ITEMS.length > 0 && (
            <div>
              <div
                className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                {t("navMoreHeading")}
              </div>
              <nav className="space-y-1">
                {MORE_NAV_ITEMS.map((item) => {
                  const active = isNavItemActive(pathname, item);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      onClick={onClose}
                      aria-current={active ? "page" : undefined}
                      className="flex items-start gap-3 rounded-xl px-3 py-2.5 transition-colors"
                      style={{
                        backgroundColor: active
                          ? "var(--accent-soft)"
                          : "transparent",
                        color: active ? "var(--accent)" : "var(--text-primary)",
                      }}
                    >
                      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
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
              </nav>
            </div>
          )}

          {/* Quick Create */}
          <div>
            <div
              className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              {t("navQuickCreate")}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {QUICK_CREATE_ACTIONS.map((action) => {
                const Icon = action.icon;
                return (
                  <Link
                    key={action.id}
                    href={action.href}
                    onClick={onClose}
                    className="flex flex-col gap-1.5 rounded-xl border p-2.5 text-left transition-colors"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <Icon
                      className="h-4 w-4"
                      style={{ color: "var(--accent)" }}
                    />
                    <span className="text-xs font-medium leading-tight">
                      {t(action.labelKey)}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        {/* Drawer footer: Appearance, Language, Settings */}
        <div
          className="shrink-0 space-y-3 border-t p-3"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-secondary)",
          }}
        >
          {/* 3-way segmented theme picker */}
          <div
            className="grid grid-cols-3 gap-1 rounded-xl border p-1"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {THEME_OPTIONS.map((opt) => {
              const active = theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTheme(opt.id)}
                  className="flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? "var(--bg-elevated)"
                      : "transparent",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                    boxShadow: active
                      ? "0 1px 2px rgba(0, 0, 0, 0.08)"
                      : "none",
                  }}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full border"
                    style={{
                      backgroundColor: opt.bgSwatch,
                      borderColor: opt.accentSwatch,
                    }}
                  />
                  <span>{t(opt.labelKey)}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLocale(locale === "vi" ? "en" : "vi")}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-medium transition-colors cursor-pointer"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <Languages className="h-3.5 w-3.5" />
              <span>{locale === "vi" ? "Tiếng Việt (VI)" : "English (EN)"}</span>
            </button>

            <Link
              href={SETTINGS_NAV_ITEM.href}
              onClick={onClose}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-medium transition-colors"
              style={{
                backgroundColor: settingsActive
                  ? "var(--accent-soft)"
                  : "var(--bg-elevated)",
                borderColor: settingsActive
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                color: settingsActive
                  ? "var(--accent)"
                  : "var(--text-primary)",
              }}
            >
              <SettingsIcon className="h-3.5 w-3.5" />
              <span>{t(SETTINGS_NAV_ITEM.labelKey)}</span>
            </Link>
          </div>
        </div>
      </div>
    </dialog>
  );
}
