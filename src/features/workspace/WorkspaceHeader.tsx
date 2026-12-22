"use client";

import Link from "next/link";
import {
  ArrowLeft,
  ArrowLeftRight,
  PanelRightClose,
  PanelRightOpen,
  Sun,
  Moon,
  BookOpen,
  Languages,
  Settings,
} from "lucide-react";
import { useApp, type ThemeMode } from "@/components/providers/AppProvider";
import { useWorkspaceLayout, useWorkspaceReading } from "./workspace-store";

export function WorkspaceHeader() {
  const { theme, setTheme, locale, setLocale, t } = useApp();
  const { docTitle, docFileType, totalUnits, currentUnit } =
    useWorkspaceReading();
  const {
    mobilePane,
    setMobilePane,
    toggleSwapped,
    studioCollapsed,
    handleToggleStudio,
  } = useWorkspaceLayout();

  const progressPct = Math.round(
    (currentUnit / Math.max(1, totalUnits)) * 100
  );

  const cycleTheme = () => {
    const order: ThemeMode[] = ["light", "sepia", "dark"];
    setTheme(order[(order.indexOf(theme) + 1) % order.length]);
  };

  return (
    <header
      className={`flex h-12 items-center justify-between gap-1.5 border-b px-2 sm:gap-3 sm:px-3 shrink-0 ${
        docFileType === "YouTube" ? "max-[360px]:h-auto max-[360px]:flex-col max-[360px]:py-1.5" : ""
      }`}
      style={{
        backgroundColor: "var(--sidebar-bg)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex max-w-full items-center gap-2.5 min-w-0">
        <Link
          href="/library"
          aria-label={t("backToLibrary")}
          className="flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium shrink-0 hover:opacity-80"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{t("backToLibrary")}</span>
        </Link>

        <div className="min-w-0">
          <h1 className="text-sm font-semibold truncate">{docTitle}</h1>
        </div>

        <span
          className="hidden md:inline-block rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase shrink-0"
          style={{
            backgroundColor: "var(--bg-secondary)",
            color: "var(--text-secondary)",
          }}
        >
          {docFileType}
        </span>
        <span
          className="hidden md:inline-block text-[11px] font-mono shrink-0"
          style={{ color: "var(--text-muted)" }}
        >
          {progressPct}%
        </span>
      </div>

      {/* Workspace Controls */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div
          className="flex md:hidden rounded-lg border p-0.5 text-xs"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <button
            type="button"
            onClick={() => setMobilePane("reader")}
            className="rounded-md px-2 py-0.5 font-medium"
            style={{
              backgroundColor:
                mobilePane === "reader" ? "var(--accent)" : "transparent",
              color:
                mobilePane === "reader"
                  ? "var(--accent-foreground)"
                  : "var(--text-secondary)",
            }}
          >
            {docFileType === "YouTube" ? "Video" : t("readerBook")}
          </button>
          <button
            type="button"
            onClick={() => setMobilePane("studio")}
            className="rounded-md px-2 py-0.5 font-medium"
            style={{
              backgroundColor:
                mobilePane === "studio" ? "var(--accent)" : "transparent",
              color:
                mobilePane === "studio"
                  ? "var(--accent-foreground)"
                  : "var(--text-secondary)",
            }}
          >
            {t("readerTools")}
          </button>
        </div>

        <button
          type="button"
          onClick={toggleSwapped}
          className="hidden md:flex items-center justify-center rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
          title={t("swapPanes")}
        >
          <ArrowLeftRight className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={handleToggleStudio}
          className="hidden md:flex items-center justify-center rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
          title={t("toggleStudio")}
        >
          {studioCollapsed ? (
            <PanelRightOpen className="h-3.5 w-3.5" />
          ) : (
            <PanelRightClose className="h-3.5 w-3.5" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setLocale(locale === "vi" ? "en" : "vi")}
          className="flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer hover:opacity-80"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          <Languages className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{locale.toUpperCase()}</span>
        </button>

        <button
          type="button"
          onClick={cycleTheme}
          className="flex items-center justify-center rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
          style={{
            backgroundColor: "var(--bg-primary)",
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
        </button>

        <Link
          href="/settings"
          className="flex items-center justify-center rounded-lg border p-1.5 hover:opacity-80"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
          title={t("navSettings")}
        >
          <Settings className="h-3.5 w-3.5" />
        </Link>
      </div>
    </header>
  );
}
