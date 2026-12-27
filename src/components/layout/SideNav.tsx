"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookMarked,
  Languages,
  PanelLeftClose,
  PanelLeftOpen,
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
} from "./nav-config";
import { ThemeMenu } from "./ThemeMenu";

const SIDEBAR_STORAGE_KEY = "pw_sidebar_collapsed";

interface SideNavProps {
  paletteShortcut?: string;
  onOpenPalette: () => void;
}

type AppContextValue = ReturnType<typeof useApp>;

function SideNavItemLink({
  item,
  pathname,
  collapsed,
  label,
}: {
  item: typeof SETTINGS_NAV_ITEM;
  pathname: string;
  collapsed: boolean;
  label: string;
}) {
  const active = isNavItemActive(pathname, item);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      title={collapsed ? label : undefined}
      className={cn(
        "flex items-center rounded-lg text-[13.5px] font-medium transition-colors duration-150",
        collapsed ? "h-9 w-full justify-center px-0" : "h-9 gap-2.5 px-2.5",
        active
          ? "bg-nav-active text-text-primary"
          : "text-text-secondary hover:bg-bg-hover/65 hover:text-text-primary"
      )}
    >
      <Icon
        className={cn(
          "h-4 w-4 shrink-0",
          active ? "text-text-primary" : "text-text-muted"
        )}
      />
      {!collapsed && <span className="truncate">{label}</span>}
    </Link>
  );
}

function QuickCreatePopover({
  collapsed,
  createOpen,
  setCreateOpen,
  createRef,
  t,
}: {
  collapsed: boolean;
  createOpen: boolean;
  setCreateOpen: React.Dispatch<React.SetStateAction<boolean>>;
  createRef: React.RefObject<HTMLDivElement | null>;
  t: AppContextValue["t"];
}) {
  return (
    <div ref={createRef} className="relative">
      <button
        type="button"
        onClick={() => setCreateOpen((prev) => !prev)}
        aria-expanded={createOpen}
        aria-haspopup="menu"
        aria-label={t("navQuickCreate")}
        title={t("navQuickCreate")}
        className={cn(
          "flex h-9 w-full items-center rounded-lg text-[13px] font-medium transition-colors cursor-pointer",
          collapsed ? "justify-center" : "gap-2.5 px-2.5",
          createOpen
            ? "bg-bg-hover text-text-primary"
            : "text-text-secondary hover:bg-bg-hover/70 hover:text-text-primary"
        )}
      >
        <Plus className="h-4 w-4 shrink-0 text-accent" />
        {!collapsed && <span className="truncate">{t("navQuickCreate")}</span>}
      </button>

      {createOpen && (
        <div
          role="menu"
          className="absolute left-0 bottom-full mb-1.5 w-64 rounded-xl border border-border-strong bg-bg-elevated p-1.5 shadow-xl z-50"
        >
          <div className="px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-text-muted">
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
                  className="flex items-start gap-2.5 rounded-lg p-2 text-text-primary transition-colors hover:bg-bg-hover"
                >
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent">
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium leading-tight">
                      {t(action.labelKey)}
                    </div>
                    <div className="mt-0.5 text-[11px] leading-snug text-text-muted">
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
  );
}

function SideNavUtilityCluster({
  collapsed,
  paletteShortcut,
  onOpenPalette,
  createOpen,
  setCreateOpen,
  createRef,
  locale,
  setLocale,
  t,
}: {
  collapsed: boolean;
  paletteShortcut: string;
  onOpenPalette: () => void;
  createOpen: boolean;
  setCreateOpen: React.Dispatch<React.SetStateAction<boolean>>;
  createRef: React.RefObject<HTMLDivElement | null>;
  locale: AppContextValue["locale"];
  setLocale: AppContextValue["setLocale"];
  t: AppContextValue["t"];
}) {
  return (
    <div className="shrink-0 px-2 pb-2.5 pt-2 space-y-0.5 border-t border-border-subtle/70">
      <button
        type="button"
        onClick={onOpenPalette}
        aria-label={collapsed ? t("navSearchTrigger") : undefined}
        aria-keyshortcuts="Control+K"
        title={`${t("navSearchTrigger")} (${paletteShortcut})`}
        className={cn(
          "flex h-9 w-full items-center rounded-lg text-[13px] font-medium text-text-secondary hover:bg-bg-hover/70 hover:text-text-primary transition-colors cursor-pointer",
          collapsed ? "justify-center" : "justify-between px-2.5"
        )}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Search className="h-4 w-4 shrink-0 text-text-muted" />
          {!collapsed && <span className="truncate">{t("navSearchTrigger")}</span>}
        </span>
        {!collapsed && (
          <kbd className="rounded border border-border-subtle bg-bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-text-muted">
            {paletteShortcut.replaceAll("+", " ")}
          </kbd>
        )}
      </button>

      <QuickCreatePopover
        collapsed={collapsed}
        createOpen={createOpen}
        setCreateOpen={setCreateOpen}
        createRef={createRef}
        t={t}
      />

      <button
        type="button"
        onClick={() => setLocale(locale === "vi" ? "en" : "vi")}
        aria-label={collapsed ? t("navSwitchLanguage") : undefined}
        title={t("navSwitchLanguage")}
        className={cn(
          "flex h-9 w-full items-center rounded-lg text-[13px] font-medium text-text-secondary hover:bg-bg-hover/70 hover:text-text-primary transition-colors cursor-pointer",
          collapsed ? "justify-center" : "justify-between px-2.5"
        )}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Languages className="h-4 w-4 shrink-0 text-text-muted" />
          {!collapsed && <span className="truncate">{t("languageLabel")}</span>}
        </span>
        {!collapsed && (
          <span className="text-[11px] font-mono text-text-muted">
            {" "}
            {locale.toUpperCase()}
          </span>
        )}
        {!collapsed && (
          <span className="sr-only"> — {t("navSwitchLanguage")}</span>
        )}
      </button>

      <ThemeMenu variant="sidebar" collapsed={collapsed} />
    </div>
  );
}

export function SideNav({ onOpenPalette, paletteShortcut = "Ctrl+K" }: SideNavProps) {
  const pathname = usePathname() || "/";
  const { locale, setLocale, t } = useApp();

  const [collapsed, setCollapsed] = useState(false);
  const [resizing, setResizing] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const createRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    try {
      if (localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1") {
        setCollapsed(true);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    setCreateOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!createOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (createRef.current && !createRef.current.contains(e.target as Node)) {
        setCreateOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCreateOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [createOpen]);

  const handleToggleCollapse = useCallback(() => {
    setResizing(true);
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // The preference still survives client-side navigation in memory.
      }
      return next;
    });
  }, []);

  useEffect(() => {
    window.addEventListener("pw:toggle-sidebar", handleToggleCollapse);
    return () => window.removeEventListener("pw:toggle-sidebar", handleToggleCollapse);
  }, [handleToggleCollapse]);

  const navItems = [...PRIMARY_NAV_ITEMS, ...MORE_NAV_ITEMS];
  const isHome = pathname === "/";

  return (
    <aside
      aria-label="Primary"
      className={cn(
        "hidden lg:flex h-screen sticky top-0 shrink-0 flex-col border-r border-border-subtle bg-sidebar-bg select-none z-30",
        resizing && "motion-safe:transition-[width] motion-safe:duration-150",
        collapsed ? "w-[58px]" : "w-[238px]"
      )}
    >
      <div
        className={cn(
          "flex h-14 shrink-0 items-center",
          collapsed ? "justify-center px-2" : "justify-between px-3 gap-1.5"
        )}
      >
        {!collapsed && (
          <Link
            href="/"
            aria-current={isHome ? "page" : undefined}
            className={cn(
              "flex flex-1 items-center gap-2.5 min-w-0 rounded-lg px-1.5 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent group",
              isHome
                ? "bg-nav-active/80 text-text-primary"
                : "hover:bg-bg-hover/55 text-text-primary"
            )}
          >
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground transition-transform duration-150 group-hover:scale-[1.03]">
              <BookMarked className="h-3.5 w-3.5" />
            </div>
            <span className="truncate font-sans text-[15.5px] font-semibold tracking-tight">
              {t("appName")}
            </span>
          </Link>
        )}

        <button
          type="button"
          onClick={handleToggleCollapse}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-text-muted hover:bg-bg-hover hover:text-text-primary transition-colors cursor-pointer"
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-1.5 space-y-0.5">
        {navItems.map((item) => (
          <SideNavItemLink
            key={item.id}
            item={item}
            pathname={pathname}
            collapsed={collapsed}
            label={t(item.labelKey)}
          />
        ))}
      </nav>

      <div className="shrink-0 px-2 py-2">
        <SideNavItemLink
          item={SETTINGS_NAV_ITEM}
          pathname={pathname}
          collapsed={collapsed}
          label={t(SETTINGS_NAV_ITEM.labelKey)}
        />
      </div>

      <SideNavUtilityCluster
        collapsed={collapsed}
        paletteShortcut={paletteShortcut}
        onOpenPalette={onOpenPalette}
        createOpen={createOpen}
        setCreateOpen={setCreateOpen}
        createRef={createRef}
        locale={locale}
        setLocale={setLocale}
        t={t}
      />
    </aside>
  );
}
