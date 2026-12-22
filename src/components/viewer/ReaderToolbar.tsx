"use client";

import React from "react";
import { ArrowLeft, ArrowRight, List, Search, Type } from "lucide-react";
import { useApp, type ReaderFont } from "@/components/providers/AppProvider";
import { UnitPicker } from "./UnitPicker";
import { BookmarkButton } from "./BookmarkButton";
import type { NavigationHistoryEntry } from "./useNavigationHistory";
import type { UnitOption } from "@/lib/learning/units";
import type { BookmarkItem, DocumentDetail } from "./types";
import type { ReaderTypography } from "@/components/providers/AppProvider";

interface ReaderToolbarProps {
  handleToggleDrawer: () => void;
  t: ReturnType<typeof useApp>["t"];
  drawerOpen: boolean;
  canGoBack: boolean;
  onGoBack: () => void;
  formatUnitTooltip: (entry: NavigationHistoryEntry | null) => string;
  backTarget: NavigationHistoryEntry | null;
  canGoForward: boolean;
  onGoForward: () => void;
  forwardTarget: NavigationHistoryEntry | null;
  setFindOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setFindFocusNonce: React.Dispatch<React.SetStateAction<number>>;
  findOpen: boolean;
  units: UnitOption[];
  currentUnit: number;
  onNavigate: (unitIndex: number, snippet?: string, opts?: { highlightId?: string; matchOccurrenceIndex?: number; recordHistory?: boolean; }) => void;
  noteCounts: Map<number, number> | undefined;
  highlightCounts: Map<number, number>;
  bookmarkedUnits: Set<number>;
  currentUnitOption: UnitOption | null;
  doc: DocumentDetail;
  locale: "vi" | "en";
  activeBookmark: BookmarkItem | null;
  bookmarkShortcutNonce: number;
  onCreateBookmark: (payload: { unitIndex: number; unitLabel: string; title: string; note?: string; }) => Promise<BookmarkItem | null>;
  onUpdateBookmark: (id: string, patch: { title?: string; note?: string; }) => Promise<BookmarkItem | null>;
  onDeleteBookmark: (id: string) => Promise<void>;
  setShowTypo: React.Dispatch<React.SetStateAction<boolean>>;
  showTypo: boolean;
  typography: ReaderTypography;
  setTypography: (patch: Partial<ReaderTypography>) => void;
}

export function ReaderToolbar({
  handleToggleDrawer, t, drawerOpen, canGoBack, onGoBack, formatUnitTooltip, backTarget,
  canGoForward, onGoForward, forwardTarget, setFindOpen, setFindFocusNonce, findOpen, units,
  currentUnit, onNavigate, noteCounts, highlightCounts, bookmarkedUnits, currentUnitOption,
  doc, locale, activeBookmark, bookmarkShortcutNonce, onCreateBookmark, onUpdateBookmark,
  onDeleteBookmark, setShowTypo, showTypo, typography, setTypography,
}: ReaderToolbarProps) {
  return (
    <div
      className="flex items-center justify-between gap-2 border-b px-3 py-1.5 shrink-0 @max-[22.5rem]/videoReader:flex-wrap @max-[28rem]/videoReader:px-1.5"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={handleToggleDrawer}
          aria-label={t("toc")}
          className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors"
          style={{
            backgroundColor: drawerOpen
              ? "var(--accent-soft)"
              : "var(--bg-primary)",
            borderColor: drawerOpen ? "var(--accent)" : "var(--border-subtle)",
            color: drawerOpen ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          <List className="h-3.5 w-3.5" />
          <span className="@max-[32rem]/videoReader:hidden">{t("toc")}</span>
        </button>

        {/* Back / Forward Navigation History */}
        <div
          className="inline-flex items-center rounded-lg border overflow-hidden"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            disabled={!canGoBack}
            onClick={onGoBack}
            className="p-1 cursor-pointer disabled:opacity-30 hover:bg-[var(--bg-hover)] transition-colors"
            style={{ color: "var(--text-secondary)" }}
            title={
              canGoBack
                ? `${t("navHistoryBack")} (${formatUnitTooltip(backTarget)}) · Alt+←`
                : `${t("navHistoryBack")} (Alt+←)`
            }
            aria-label={t("navHistoryBack")}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>
          <span
            className="h-3.5 w-px"
            style={{ backgroundColor: "var(--border-subtle)" }}
          />
          <button
            type="button"
            disabled={!canGoForward}
            onClick={onGoForward}
            className="p-1 cursor-pointer disabled:opacity-30 hover:bg-[var(--bg-hover)] transition-colors"
            style={{ color: "var(--text-secondary)" }}
            title={
              canGoForward
                ? `${t("navHistoryForward")} (${formatUnitTooltip(forwardTarget)}) · Alt+→`
                : `${t("navHistoryForward")} (Alt+→)`
            }
            aria-label={t("navHistoryForward")}
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Unified Ctrl+F Find Bar Toggle */}
        <button
          type="button"
          onClick={() => {
            setFindOpen((prev) => {
              if (!prev) setFindFocusNonce((n) => n + 1);
              return !prev;
            });
          }}
          className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors"
          style={{
            backgroundColor: findOpen
              ? "var(--accent-soft)"
              : "var(--bg-primary)",
            borderColor: findOpen ? "var(--accent)" : "var(--border-subtle)",
            color: findOpen ? "var(--accent)" : "var(--text-secondary)",
          }}
          title={`${t("findInDoc")} (Ctrl+F)`}
        >
          <Search className="h-3.5 w-3.5" />
          <span className="hidden sm:inline @max-[32rem]/videoReader:hidden">{t("findInDoc")}</span>
        </button>
      </div>

      <div className="flex items-center gap-1.5 min-w-0 @max-[22.5rem]/videoReader:ml-auto @max-[22.5rem]/videoReader:max-w-full">
        <UnitPicker
          units={units}
          value={currentUnit}
          currentUnit={currentUnit}
          onChange={(u) => {
            if (u !== null) onNavigate(u);
          }}
          showSteppers
          showCountBadge
          noteCounts={noteCounts}
          highlightCounts={highlightCounts}
          bookmarkedUnits={bookmarkedUnits}
          align="right"
        />

        <BookmarkButton
          currentUnit={currentUnit}
          currentUnitLabel={
            currentUnitOption?.shortLabel ||
            (doc.fileType === "pdf"
              ? locale === "vi"
                ? `Trang ${currentUnit}`
                : `Page ${currentUnit}`
              : locale === "vi"
                ? `Mục ${currentUnit}`
                : `Section ${currentUnit}`)
          }
          currentUnitHeading={currentUnitOption?.heading || ""}
          activeBookmark={activeBookmark}
          shortcutTriggerNonce={bookmarkShortcutNonce}
          onCreate={onCreateBookmark}
          onUpdate={onUpdateBookmark}
          onDelete={onDeleteBookmark}
        />

        {doc.fileType !== "pdf" && doc.fileType !== "pptx" && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowTypo((s) => !s)}
              className="flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: showTypo
                  ? "var(--accent-soft)"
                  : "var(--bg-primary)",
                borderColor: showTypo ? "var(--accent)" : "var(--border-subtle)",
              }}
              title={t("typography")}
            >
              <Type className="h-3.5 w-3.5" />
            </button>

            {showTypo && (
              <div
                className="absolute right-0 top-9 z-40 w-60 rounded-xl border p-3.5 shadow-lg space-y-3"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-strong)",
                }}
              >
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span>Font Size</span>
                    <span className="font-mono">{typography.fontSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={14}
                    max={24}
                    value={typography.fontSize}
                    onChange={(e) =>
                      setTypography({ fontSize: Number(e.target.value) })
                    }
                    className="w-full accent-[var(--accent)]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span>Line Height</span>
                    <span className="font-mono">{typography.lineHeight}</span>
                  </div>
                  <input
                    type="range"
                    min={1.4}
                    max={2.1}
                    step={0.05}
                    value={typography.lineHeight}
                    onChange={(e) =>
                      setTypography({ lineHeight: Number(e.target.value) })
                    }
                    className="w-full accent-[var(--accent)]"
                  />
                </div>
                <div className="flex gap-1.5">
                  {(["serif", "sans", "mono"] as ReaderFont[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setTypography({ fontFamily: f })}
                      className="flex-1 rounded-md border py-1 text-xs capitalize cursor-pointer"
                      style={{
                        backgroundColor:
                          typography.fontFamily === f
                            ? "var(--accent-soft)"
                            : "var(--bg-primary)",
                        borderColor:
                          typography.fontFamily === f
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                      }}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
