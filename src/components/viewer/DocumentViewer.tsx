"use client";

import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  ArrowRight,
  List,
  Search,
  Type,
  Loader2,
} from "lucide-react";
import { useApp, type ReaderFont } from "@/components/providers/AppProvider";
import {
  loadReaderPreferences,
  saveReaderPreferences,
} from "@/shared/reader-prefs";
import type { VisionCaptureRequest } from "@/features/vision";
import { SelectionPopover } from "./SelectionPopover";
import { useQuickAiSettings } from "./useQuickAiSettings";
import { UnitPicker } from "./UnitPicker";
import { BookmarkButton } from "./BookmarkButton";
import {
  ReaderLeftDrawer,
  type LeftDrawerTab,
} from "./ReaderLeftDrawer";
import {
  DocumentFindBar,
  type ActiveExactMatch,
  type FindMode,
} from "./DocumentFindBar";
import type { HighlightAnchorRect } from "./HighlightPopover";
import type { NavigationHistoryEntry } from "./useNavigationHistory";
import { captureSelectionLocator } from "./highlight-locator";
import { studyVideoId } from "@/lib/adapters/youtube-url";
import type { TocItem } from "@/lib/adapters/types";
import type { UnitOption } from "@/lib/learning/units";
import type {
  BookmarkItem,
  DocumentDetail,
  HighlightColor,
  HighlightItem,
  NavigationRequest,
  QuickAiAction,
  TextSelectionInfo,
} from "./types";

const ViewerLoading = () => (
  <div className="flex h-64 items-center justify-center">
    <Loader2
      className="h-5 w-5 animate-spin"
      style={{ color: "var(--accent)" }}
    />
  </div>
);

// Dynamic code-splitting: only load the exact renderer needed for the opened document format!
const PdfViewer = dynamic(
  () => import("./PdfViewer").then((m) => m.PdfViewer),
  { ssr: false, loading: ViewerLoading }
);
const MarkdownViewer = dynamic(
  () => import("./MarkdownViewer").then((m) => m.MarkdownViewer),
  { ssr: false, loading: ViewerLoading }
);
const YouTubeViewer = dynamic(
  () => import("./VideoStudyViewer").then(m => m.YouTubeViewer),
  { ssr: false, loading: ViewerLoading }
);
const HtmlSectionViewer = dynamic(
  () => import("./HtmlSectionViewer").then((m) => m.HtmlSectionViewer),
  { ssr: false, loading: ViewerLoading }
);
const PptxViewer = dynamic(
  () => import("./PptxViewer").then((m) => m.PptxViewer),
  { ssr: false, loading: ViewerLoading }
);

interface DocumentViewerProps {
  document: DocumentDetail;
  units: UnitOption[];
  currentUnit: number;
  highlights: HighlightItem[];
  bookmarks: BookmarkItem[];
  noteCounts?: Map<number, number>;
  unitMasteryMap?: Map<
    number,
    { status: "weak" | "developing" | "strong" | "untested"; masteryScore: number | null }
  >;
  navigationRequest: NavigationRequest | null;
  activeHighlightId?: string | null;
  canGoBack: boolean;
  canGoForward: boolean;
  backTarget: NavigationHistoryEntry | null;
  forwardTarget: NavigationHistoryEntry | null;
  onGoBack: () => void;
  onGoForward: () => void;
  onUnitChange: (unitIndex: number) => void;
  onTocChange?: (nextToc: TocItem[]) => void;
  onNavigate: (
    unitIndex: number,
    snippet?: string,
    opts?: {
      highlightId?: string;
      matchOccurrenceIndex?: number;
      recordHistory?: boolean;
    }
  ) => void;
  onCreateHighlight: (
    selection: TextSelectionInfo,
    color: HighlightColor,
    openNote: boolean
  ) => void;
  onInspectHighlight?: (item: HighlightItem, rect: HighlightAnchorRect) => void;
  onCreateBookmark: (payload: {
    unitIndex: number;
    unitLabel: string;
    title: string;
    note?: string;
  }) => Promise<BookmarkItem | null>;
  onUpdateBookmark: (
    id: string,
    patch: { title?: string; note?: string }
  ) => Promise<BookmarkItem | null>;
  onDeleteBookmark: (id: string) => Promise<void>;
  onQuickAiAction: (selection: TextSelectionInfo, action: QuickAiAction) => void;
  onRegisterPageCapture?: (fn: (() => Promise<string | null>) | null) => void;
  onQuickNoteForUnit?: (unitIndex: number) => void;
  onQuizUnit?: (unitIndex: number) => void;
  onAnalyzeImage?: (capture: VisionCaptureRequest) => void;
  onAskTutor?: (
    prompt: string,
    unitIndex: number,
    overrideScope?: "unit" | "book"
  ) => void;
  onCreateFlashcardFromText?: (
    front: string,
    back: string,
    unitIndex: number
  ) => void;
}

function isEditableElement(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName?.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return true;
  if (el.isContentEditable) return true;
  if (el.closest(".cm-editor")) return true;
  return false;
}

// Isolated selection listener so setting selection NEVER re-renders the heavy document viewer
function SelectionController({
  containerRef,
  currentUnitRef,
  fileType,
  units,
  locale,
  onCreateHighlight,
  onQuickAiAction,
}: {
  containerRef: React.RefObject<HTMLDivElement | null>;
  currentUnitRef: React.RefObject<number>;
  fileType: DocumentDetail["fileType"];
  units: UnitOption[];
  locale: "vi" | "en";
  onCreateHighlight: DocumentViewerProps["onCreateHighlight"];
  onQuickAiAction: DocumentViewerProps["onQuickAiAction"];
}) {
  const [selection, setSelection] = useState<TextSelectionInfo | null>(null);
  const quickAiSettings = useQuickAiSettings();

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleMouseUp = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        setSelection((prev) => (prev ? null : prev));
        return;
      }
      const text = sel.toString().trim();
      if (text.length < 2) {
        setSelection((prev) => (prev ? null : prev));
        return;
      }

      const anchorNode = sel.anchorNode;
      if (!anchorNode || !container.contains(anchorNode)) return;

      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;

      let el: HTMLElement | null =
        anchorNode.nodeType === Node.ELEMENT_NODE
          ? (anchorNode as HTMLElement)
          : anchorNode.parentElement;
      let unitIndex = currentUnitRef.current;
      let unitLabel =
        fileType === "pdf"
          ? locale === "vi"
            ? `Trang ${unitIndex}`
            : `Page ${unitIndex}`
          : fileType === "pptx"
            ? `Slide ${unitIndex}`
            : locale === "vi"
              ? `Mục ${unitIndex}`
              : `Section ${unitIndex}`;

      let unitEl: HTMLElement | null = null;
      while (el && el !== container) {
        if (el.dataset.unitIndex) {
          unitEl = el;
          unitIndex = Number(el.dataset.unitIndex) || unitIndex;
          unitLabel = el.dataset.unitLabel || unitLabel;
          break;
        }
        el = el.parentElement;
      }

      const matchedUnit = units.find((u) => u.unitIndex === unitIndex);
      if (matchedUnit?.displayLabel) {
        unitLabel = matchedUnit.displayLabel;
      }

      const locator = captureSelectionLocator(range, unitEl, text);

      setSelection({
        text: text.slice(0, quickAiSettings.maxSelectedChars),
        unitIndex,
        unitLabel,
        rect: {
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
        },
        locator,
      });
    };

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-selection-popover="true"]')) return;
      setSelection((prev) => (prev ? null : prev));
    };

    container.addEventListener("mouseup", handleMouseUp);
    window.addEventListener("mousedown", handleMouseDown);
    return () => {
      container.removeEventListener("mouseup", handleMouseUp);
      window.removeEventListener("mousedown", handleMouseDown);
    };
  }, [
    containerRef,
    currentUnitRef,
    fileType,
    units,
    locale,
    quickAiSettings.maxSelectedChars,
  ]);

  return (
    <SelectionPopover
      selection={selection}
      visibleActions={quickAiSettings.visibleActions}
      onHighlight={(color, openNote) => {
        if (!selection) return;
        onCreateHighlight(selection, color, openNote);
        setSelection(null);
        window.getSelection()?.removeAllRanges();
      }}
      onQuickAi={(action) => {
        if (!selection) return;
        onQuickAiAction(selection, action);
        setSelection(null);
        window.getSelection()?.removeAllRanges();
      }}
    />
  );
}

export const DocumentViewer = React.memo(function DocumentViewer({
  document: doc,
  units,
  currentUnit,
  highlights,
  bookmarks,
  noteCounts,
  unitMasteryMap,
  navigationRequest,
  activeHighlightId,
  canGoBack,
  canGoForward,
  backTarget,
  forwardTarget,
  onGoBack,
  onGoForward,
  onUnitChange,
  onTocChange,
  onNavigate,
  onCreateHighlight,
  onInspectHighlight,
  onCreateBookmark,
  onUpdateBookmark,
  onDeleteBookmark,
  onQuickAiAction,
  onRegisterPageCapture,
  onQuickNoteForUnit,
  onQuizUnit,
  onAnalyzeImage,
  onAskTutor,
  onCreateFlashcardFromText,
}: DocumentViewerProps) {
  const { t, locale, typography, setTypography } = useApp();
  const videoId = studyVideoId(doc);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const contentPaneRef = useRef<HTMLDivElement | null>(null);
  const currentUnitRef = useRef<number>(currentUnit);
  currentUnitRef.current = currentUnit;

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<LeftDrawerTab>("toc");
  const userChangedDrawerOpenRef = useRef(false);
  const userChangedDrawerTabRef = useRef(false);

  useEffect(() => {
    const prefs = loadReaderPreferences();
    if (!userChangedDrawerOpenRef.current && prefs.drawerOpen) {
      setDrawerOpen(true);
    }
    if (!userChangedDrawerTabRef.current && prefs.drawerTab !== "toc") {
      setDrawerTab(prefs.drawerTab);
    }
  }, []);

  const handleToggleDrawer = useCallback(() => {
    userChangedDrawerOpenRef.current = true;
    setDrawerOpen((prev) => {
      const next = !prev;
      saveReaderPreferences({ drawerOpen: next });
      return next;
    });
  }, []);

  const handleCloseDrawer = useCallback(() => {
    userChangedDrawerOpenRef.current = true;
    setDrawerOpen(false);
    saveReaderPreferences({ drawerOpen: false });
  }, []);

  const handleChangeDrawerTab = useCallback((tab: LeftDrawerTab) => {
    userChangedDrawerTabRef.current = true;
    setDrawerTab(tab);
    saveReaderPreferences({ drawerTab: tab });
  }, []);
  const [findOpen, setFindOpen] = useState(false);
  const [findFocusNonce, setFindFocusNonce] = useState(0);
  const [showTypo, setShowTypo] = useState(false);
  const [bookmarkShortcutNonce, setBookmarkShortcutNonce] = useState(0);
  const [searchState, setSearchState] = useState<{
    query: string;
    mode: FindMode;
    activeMatch: ActiveExactMatch | null;
  }>({ query: "", mode: "exact", activeMatch: null });

  const highlightCounts = useMemo(() => {
    const map = new Map<number, number>();
    for (const h of highlights) {
      map.set(h.unitIndex, (map.get(h.unitIndex) || 0) + 1);
    }
    return map;
  }, [highlights]);

  const bookmarkedUnits = useMemo(() => {
    const set = new Set<number>();
    for (const b of bookmarks) set.add(b.unitIndex);
    return set;
  }, [bookmarks]);

  const activeBookmark = useMemo(
    () => bookmarks.find((b) => b.unitIndex === currentUnit) || null,
    [bookmarks, currentUnit]
  );

  const currentUnitOption = useMemo(
    () => units.find((u) => u.unitIndex === currentUnit) || null,
    [units, currentUnit]
  );

  const formatUnitTooltip = useCallback(
    (entry: NavigationHistoryEntry | null) => {
      if (!entry) return "";
      const opt = units.find((u) => u.unitIndex === entry.unitIndex);
      return opt?.shortLabel || `#${entry.unitIndex}`;
    },
    [units]
  );

  // Global Reader shortcuts: Ctrl/Cmd+F (Find), Alt+Left/Right (History), B (Bookmark)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.key === "Dead") return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        // Do not hijack CodeMirror's own Ctrl+F or textarea editing inside Studio
        const active = document.activeElement as HTMLElement | null;
        if (active?.closest(".cm-editor") || active?.tagName?.toLowerCase() === "textarea") {
          return;
        }
        e.preventDefault();
        setFindOpen(true);
        setFindFocusNonce((n) => n + 1);
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.key === "ArrowLeft" && canGoBack) {
          if (isEditableElement(e.target)) return;
          e.preventDefault();
          onGoBack();
          return;
        }
        if (e.key === "ArrowRight" && canGoForward) {
          if (isEditableElement(e.target)) return;
          e.preventDefault();
          onGoForward();
          return;
        }
      }

      if (
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.shiftKey &&
        e.key.toLowerCase() === "b"
      ) {
        if (isEditableElement(e.target)) return;
        e.preventDefault();
        setBookmarkShortcutNonce((n) => n + 1);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canGoBack, canGoForward, onGoBack, onGoForward]);

  const handleSearchStateChange = useCallback(
    (next: { query: string; mode: FindMode; activeMatch: ActiveExactMatch | null }) => {
      setSearchState(next);
    },
    []
  );

  const handleJumpToExactMatch = useCallback(
    (match: ActiveExactMatch, query: string) => {
      onNavigate(match.unitIndex, query, {
        matchOccurrenceIndex: match.occurrenceInUnit,
        recordHistory: false,
      });
    },
    [onNavigate]
  );

  const handleJumpToSmartHit = useCallback(
    (unitIndex: number, snippet: string) => {
      onNavigate(unitIndex, snippet);
    },
    [onNavigate]
  );

  const exactSearchQuery =
    findOpen && searchState.mode === "exact" ? searchState.query : "";
  const activeSearchTarget =
    findOpen && searchState.mode === "exact" ? searchState.activeMatch : null;
  const markdownProps = {
    documentId: doc.id, documentTitle: doc.title, sections: doc.sections,
    initialUnit: currentUnit, currentUnit, highlights, activeHighlightId,
    searchQuery: exactSearchQuery, activeSearchTarget, noteCounts, navigationRequest,
    onUnitChange, onQuickNoteForUnit, onInspectHighlight, onAskTutor,
  };

  return (
    <div
      ref={rootRef}
      className={`relative flex h-full flex-col overflow-hidden ${videoId ? "@container/videoReader" : ""}`}
      style={{
        backgroundColor: "var(--bg-primary)",
      }}
    >
      {/* Reader Sub-Header */}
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

      {/* Unified Ctrl+F Find Bar (Exact & Smart Hybrid) */}
      <DocumentFindBar
        documentId={doc.id}
        fileType={doc.fileType}
        sections={doc.sections}
        open={findOpen}
        focusNonce={findFocusNonce}
        onSearchStateChange={handleSearchStateChange}
        onJumpToExactMatch={handleJumpToExactMatch}
        onJumpToSmartHit={handleJumpToSmartHit}
        onClose={() => setFindOpen(false)}
      />

      {/* Main Content + Unified 3-Tab Left Drawer */}
      <div className="relative flex-1 min-h-0 flex overflow-hidden">
        {drawerOpen && (
          <ReaderLeftDrawer
            activeTab={drawerTab}
            onChangeTab={handleChangeDrawerTab}
            documentId={doc.id}
            totalUnits={doc.totalUnits}
            toc={doc.toc}
            units={units}
            currentUnit={currentUnit}
            bookmarks={bookmarks}
            highlights={highlights}
            noteCounts={noteCounts}
            highlightCounts={highlightCounts}
            bookmarkedUnits={bookmarkedUnits}
            unitMasteryMap={unitMasteryMap}
            onNavigate={onNavigate}
            onTocChange={onTocChange}
            onQuizUnit={onQuizUnit}
            onQuickNoteForUnit={onQuickNoteForUnit}
            onUpdateBookmark={onUpdateBookmark}
            onDeleteBookmark={onDeleteBookmark}
            onClose={handleCloseDrawer}
          />
        )}

        {/* Dynamically Loaded Format Renderer */}
        <div
          ref={contentPaneRef}
          className="flex-1 min-w-0 h-full overflow-hidden"
        >
          {doc.fileType === "pdf" ? (
            <PdfViewer
              documentId={doc.id}
              totalUnits={doc.totalUnits}
              currentUnit={currentUnit}
              highlights={highlights}
              activeHighlightId={activeHighlightId}
              searchQuery={exactSearchQuery}
              activeSearchTarget={activeSearchTarget}
              noteCounts={noteCounts}
              scannedPages={doc.scannedPages}
              navigationRequest={navigationRequest}
              onUnitChange={onUnitChange}
              onQuickNoteForUnit={onQuickNoteForUnit}
              onAnalyzeImage={onAnalyzeImage}
              onCreateHighlight={onCreateHighlight}
              onInspectHighlight={onInspectHighlight}
              onRegisterPageCapture={onRegisterPageCapture}
            />
          ) : videoId ? (
            <YouTubeViewer
              key={doc.id}
              {...markdownProps}
              videoId={videoId}
              tags={doc.tags}
              onCreateFlashcard={onCreateFlashcardFromText}
              onQuizUnit={onQuizUnit}
            />
          ) : doc.fileType === "md" || doc.fileType === "txt" ? (
            <MarkdownViewer
              {...markdownProps}
              isPlainText={doc.fileType === "txt"}
              onNavigateUnit={(unitIndex) => onNavigate(unitIndex)}
              onCreateFlashcard={onCreateFlashcardFromText}
            />
          ) : doc.fileType === "pptx" ? (
            <PptxViewer
              documentId={doc.id}
              sections={doc.sections}
              currentUnit={currentUnit}
              highlights={highlights}
              activeHighlightId={activeHighlightId}
              searchQuery={exactSearchQuery}
              activeSearchTarget={activeSearchTarget}
              noteCounts={noteCounts}
              navigationRequest={navigationRequest}
              onUnitChange={onUnitChange}
              onQuickNoteForUnit={onQuickNoteForUnit}
              onAnalyzeImage={onAnalyzeImage}
              onInspectHighlight={onInspectHighlight}
            />
          ) : (
            <HtmlSectionViewer
              documentId={doc.id}
              documentTitle={doc.title}
              sections={doc.sections}
              initialUnit={currentUnit}
              currentUnit={currentUnit}
              sourceUrl={doc.sourceUrl}
              highlights={highlights}
              activeHighlightId={activeHighlightId}
              searchQuery={exactSearchQuery}
              activeSearchTarget={activeSearchTarget}
              noteCounts={noteCounts}
              navigationRequest={navigationRequest}
              onUnitChange={onUnitChange}
              onQuickNoteForUnit={onQuickNoteForUnit}
              onInspectHighlight={onInspectHighlight}
              onNavigateUnit={(unitIndex) => onNavigate(unitIndex)}
              onAskTutor={onAskTutor}
              onCreateFlashcard={onCreateFlashcardFromText}
            />
          )}
        </div>
      </div>

      {/* Isolated Selection Popover Controller scoped strictly to document content */}
      <SelectionController
        containerRef={contentPaneRef}
        currentUnitRef={currentUnitRef}
        fileType={doc.fileType}
        units={units}
        locale={locale}
        onCreateHighlight={onCreateHighlight}
        onQuickAiAction={onQuickAiAction}
      />
    </div>
  );
});
