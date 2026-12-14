"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Layers,
  Settings,
  Sun,
  Moon,
  BookMarked,
  Languages,
  StickyNote,
} from "lucide-react";
import { useApp, type ThemeMode } from "@/components/providers/AppProvider";
import { cn } from "@/lib/utils";

export function TopNav() {
  const pathname = usePathname();
  const { theme, setTheme, locale, setLocale, t } = useApp();

  const navItems = [
    { href: "/", label: t("navLibrary"), icon: BookOpen },
    { href: "/notes", label: t("navNotes"), icon: StickyNote },
    { href: "/flashcards", label: t("navFlashcards"), icon: Layers },
    { href: "/settings", label: t("navSettings"), icon: Settings },
  ];

  const cycleTheme = () => {
    const order: ThemeMode[] = ["light", "sepia", "dark"];
    const next = order[(order.indexOf(theme) + 1) % order.length];
    setTheme(next);
  };

  return (
    <header
      className="sticky top-0 z-30 border-b backdrop-blur-md"
      style={{
        backgroundColor: "color-mix(in srgb, var(--bg-primary) 88%, transparent)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg shadow-xs transition-transform group-hover:scale-105"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              <BookMarked className="h-4 w-4" />
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-semibold tracking-tight leading-none">
                {t("appName")}
              </span>
              <span
                className="text-[11px] leading-tight hidden sm:inline"
                style={{ color: "var(--text-muted)" }}
              >
                {t("tagline")}
              </span>
            </div>
          </Link>

          <nav className="flex items-center gap-1">
            {navItems.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors"
                  )}
                  style={{
                    backgroundColor: active ? "var(--accent-soft)" : "transparent",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLocale(locale === "vi" ? "en" : "vi")}
            className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors hover:opacity-80 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title={t("languageLabel")}
          >
            <Languages className="h-3.5 w-3.5" />
            <span>{locale.toUpperCase()}</span>
          </button>

          <button
            type="button"
            onClick={cycleTheme}
            className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors hover:opacity-80 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title={`Theme: ${theme}`}
          >
            {theme === "dark" ? (
              <Moon className="h-3.5 w-3.5" />
            ) : theme === "sepia" ? (
              <BookOpen className="h-3.5 w-3.5" />
            ) : (
              <Sun className="h-3.5 w-3.5" />
            )}
            <span className="capitalize hidden sm:inline">{theme}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
