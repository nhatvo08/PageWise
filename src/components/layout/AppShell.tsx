"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookMarked, Menu, Search } from "lucide-react";
import { getEffectiveKeybindings, matchesShortcut, usePreferences } from "@/features/settings";
import { useApp } from "@/components/providers/AppProvider";
import { cn } from "@/lib/utils";
import { isFullBleedWorkspacePath } from "./nav-config";
import { SideNav } from "./SideNav";
import { CommandPalette } from "./CommandPalette";
import { MobileNavDrawer } from "./MobileNavDrawer";

// Mount navigation above route loading boundaries so it survives page changes.
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/";
  if (!/^\/(?:library|notes|courses|flashcards|chat|settings)(?:\/|$)/.test(pathname) && pathname !== "/") {
    return children;
  }
  return <WorkspaceFrame pathname={pathname}>{children}</WorkspaceFrame>;
}

function WorkspaceFrame({ pathname, children }: { pathname: string; children: ReactNode }) {
  const fullBleed = isFullBleedWorkspacePath(pathname);
  const { t } = useApp();
  const bindings = getEffectiveKeybindings(usePreferences().keybindingsMap);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
    setPaletteOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (desktop.matches) setMobileOpen(false); };
    closeOnDesktop();
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [mobileOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest(".cm-editor") || document.activeElement?.closest?.(".cm-editor")) {
        return;
      }
      if (matchesShortcut(e, bindings.toggleSidebar)) {
        e.preventDefault();
        if (window.matchMedia("(min-width: 1024px)").matches) window.dispatchEvent(new Event("pw:toggle-sidebar"));
        else setMobileOpen(prev => !prev);
      } else if (matchesShortcut(e, bindings.openCommandPalette)) {
        e.preventDefault();
        setMobileOpen(false);
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [bindings.toggleSidebar, bindings.openCommandPalette]);

  return (
    <>
      <div
        className={cn(
          "flex flex-col lg:flex-row bg-bg-primary text-text-primary",
          fullBleed ? "h-dvh overflow-hidden" : "min-h-screen"
        )}
      >
        {/* Desktop Collapsible Left Sidebar */}
        <SideNav paletteShortcut={bindings.openCommandPalette} onOpenPalette={() => setPaletteOpen(true)} />

        {/* Mobile/Tablet Compact Header */}
        <header className="sticky top-0 z-30 flex lg:hidden h-13 shrink-0 items-center justify-between border-b border-border-subtle bg-sidebar-bg/95 backdrop-blur-md px-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-accent-foreground">
              <BookMarked className="h-3.5 w-3.5" />
            </div>
            <span className="font-sans text-[15px] font-semibold tracking-tight text-text-primary">
              {t("appName")}
            </span>
          </Link>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label={t("navSearchTrigger")}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle bg-bg-elevated text-text-secondary hover:text-text-primary cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label={t("navMenuOpen")}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle bg-bg-elevated text-text-primary cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Main Content Canvas */}
        <div
          className={cn(
            "flex-1 min-w-0 flex flex-col",
            fullBleed && "min-h-0 overflow-hidden"
          )}
        >
          {children}
        </div>
      </div>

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
