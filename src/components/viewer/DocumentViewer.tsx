"use client";

import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import dynamic from "next/dynamic";
import {
  List,
  Search,
  Type,
  X,
  Loader2,
  ChevronRight,
  StickyNote,
  Highlighter,
} from "lucide-react";
import { useApp, type ReaderFont } from "@/components/providers/AppProvider";
import { SelectionPopover } from "./SelectionPopover";
import { UnitPicker } from "./UnitPicker";
import type { UnitOption } from "@/lib/learning/units";
import type {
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
  noteCounts?: Map<number, number>;
  navigationRequest: NavigationRequest | null;
  onUnitChange: (unitIndex: number) => void;
  onNavigate: (unitIndex: number, snippet?: string) => void;
  onCreateHighlight: (
    selection: TextSelectionInfo,
    color: HighlightColor,
    openNote: boolean
  ) => void;
  onQuickAiAction: (selection: TextSelectionInfo, action: QuickAiAction) => void;
  onQuickNoteForUnit?: (unitIndex: number) => void;
}

interface SearchHit {
  id: number;
  unitIndex: number;
  unitLabel: string;
  heading: string;
  content: string;
}

// Isolated selection listener so setting selection NEVER re-renders the heavy document viewer
function SelectionController({
  containerRef,
  currentUnitRef,
  fileType,
  units,
  onCreateHighlight,
  onQuickAiAction,
}: {
  containerRef: React.RefObject<HTMLDivElement | null>;
  currentUnitRef: React.RefObject<number>;
  fileType: DocumentDetail["fileType"];
  units: UnitOption[];
  onCreateHighlight: DocumentViewerProps["onCreateHighlight"];
  onQuickAiAction: DocumentViewerProps["onQuickAiAction"];
}) {
  const [selection, setSelection] = useState<TextSelectionInfo | null>(null);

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
          ? `Trang ${unitIndex}`
          : fileType === "pptx"
            ? `Slide ${unitIndex}`
            : `Mục ${unitIndex}`;

      while (el && el !== container) {
        if (el.dataset.unitIndex) {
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

      setSelection({
        text: text.slice(0, 3000),
        unitIndex,
        unitLabel,
        rect: {
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
        },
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
  }, [containerRef, currentUnitRef, fileType, units]);

  return (
    <SelectionPopover
      selection={selection}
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
  noteCounts,
  navigationRequest,
  onUnitChange,
  onNavigate,
  onCreateHighlight,
  onQuickAiAction,
  onQuickNoteForUnit,
}: DocumentViewerProps) {
  const { t, locale, typography, setTypography } = useApp();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const currentUnitRef = useRef<number>(currentUnit);
  currentUnitRef.current = currentUnit;

  const [showToc, setShowToc] = useState(false);
  const [tocFilter, setTocFilter] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [showTypo, setShowTypo] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchHit[]>([]);

  const highlightCounts = useMemo(() => {
    const map = new Map<number, number>();
    for (const h of highlights) {
      map.set(h.unitIndex, (map.get(h.unitIndex) || 0) + 1);
    }
    return map;
  }, [highlights]);

  const tocItems = useMemo(() => {
    const source =
      doc.toc.length > 0
        ? doc.toc
        : units.map((u) => ({
            id: `u-${u.unitIndex}`,
            title: u.heading || u.shortLabel,
            unitIndex: u.unitIndex,
            level: u.level,
          }));
    const q = tocFilter.trim().toLowerCase();
    if (!q) return source;
    return source.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        String(item.unitIndex) === q
    );
  }, [doc.toc, units, tocFilter]);

  const runSearch = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!searchQuery.trim()) return;
      setSearching(true);
      try {
        const res = await fetch("/api/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            documentId: doc.id,
            query: searchQuery.trim(),
            limit: 8,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          setSearchResults(data.results || []);
        }
      } finally {
        setSearching(false);
      }
    },
    [doc.id, searchQuery]
  );

  return (
    <div
      ref={rootRef}
      className="relative flex h-full flex-col overflow-hidden"
      style={{
        backgroundColor: "var(--bg-primary)",
        contain: "layout style",
      }}
    >
      {/* Reader Sub-Header */}
      <div
        className="flex items-center justify-between gap-2 border-b px-3 py-1.5 shrink-0"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setShowToc((s) => !s);
              setShowSearch(false);
            }}
            className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor: showToc ? "var(--accent-soft)" : "var(--bg-primary)",
              borderColor: showToc ? "var(--accent)" : "var(--border-subtle)",
              color: showToc ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            <List className="h-3.5 w-3.5" />
            <span>{t("toc")}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowSearch((s) => !s);
              setShowToc(false);
            }}
            className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor: showSearch
                ? "var(--accent-soft)"
                : "var(--bg-primary)",
              borderColor: showSearch ? "var(--accent)" : "var(--border-subtle)",
              color: showSearch ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            <Search className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">FTS Search</span>
          </button>
        </div>

        <div className="flex items-center gap-2 min-w-0">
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
            align="right"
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

      {/* Main Content + Optional TOC / Search Drawer */}
      <div className="relative flex-1 min-h-0 flex overflow-hidden">
        {showToc && (
          <aside
            className="w-64 shrink-0 border-r overflow-y-auto p-3 space-y-1.5 z-20 flex flex-col"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div
              className="flex items-center justify-between pb-2 border-b shrink-0"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <span className="text-xs font-semibold">
                {t("toc")} ({units.length})
              </span>
              <button
                type="button"
                onClick={() => setShowToc(false)}
                className="p-0.5 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div
              className="flex items-center gap-1.5 rounded-lg border px-2 py-1 shrink-0"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <Search
                className="h-3 w-3 shrink-0"
                style={{ color: "var(--text-muted)" }}
              />
              <input
                type="text"
                value={tocFilter}
                onChange={(e) => setTocFilter(e.target.value)}
                placeholder={
                  locale === "vi" ? "Lọc mục lục..." : "Filter contents..."
                }
                className="w-full bg-transparent text-xs outline-none"
              />
              {tocFilter && (
                <button
                  type="button"
                  onClick={() => setTocFilter("")}
                  className="cursor-pointer opacity-60 hover:opacity-100"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto space-y-0.5 pt-0.5">
              {tocItems.length === 0 ? (
                <p
                  className="text-xs py-4 text-center"
                  style={{ color: "var(--text-muted)" }}
                >
                  —
                </p>
              ) : (
                tocItems.map((item) => {
                  const nCount = noteCounts?.get(item.unitIndex) || 0;
                  const hCount = highlightCounts.get(item.unitIndex) || 0;
                  const isActive = currentUnit === item.unitIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigate(item.unitIndex)}
                      className="w-full text-left rounded-lg px-2 py-1.5 text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--bg-elevated)]"
                      style={{
                        paddingLeft: `${(item.level - 1) * 12 + 8}px`,
                        backgroundColor: isActive
                          ? "var(--accent-soft)"
                          : "transparent",
                        color: isActive
                          ? "var(--accent)"
                          : "var(--text-primary)",
                      }}
                    >
                      <span className="truncate">{item.title}</span>
                      <span className="flex items-center gap-1 shrink-0 text-[10px]">
                        {nCount > 0 && (
                          <span
                            className="inline-flex items-center gap-0.5"
                            style={{ color: "var(--accent)" }}
                          >
                            <StickyNote className="h-2.5 w-2.5" />
                            {nCount}
                          </span>
                        )}
                        {hCount > 0 && (
                          <span
                            className="inline-flex items-center gap-0.5"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <Highlighter className="h-2.5 w-2.5" />
                            {hCount}
                          </span>
                        )}
                        <span
                          className="font-mono"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {item.unitIndex}
                        </span>
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </aside>
        )}

        {showSearch && (
          <aside
            className="w-72 shrink-0 border-r overflow-y-auto p-3 space-y-3 z-20"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Search in Document</span>
              <button
                type="button"
                onClick={() => setShowSearch(false)}
                className="p-0.5 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <form onSubmit={runSearch} className="flex gap-1.5">
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Từ khóa..."
                className="flex-1 rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              />
              <button
                type="submit"
                disabled={searching}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
              >
                {searching ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
              </button>
            </form>

            <div className="space-y-2">
              {searchResults.map((hit) => (
                <button
                  key={hit.id}
                  type="button"
                  onClick={() => onNavigate(hit.unitIndex, hit.content.slice(0, 80))}
                  className="w-full text-left rounded-lg border p-2.5 space-y-1 transition-colors hover:opacity-85 cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div
                    className="flex items-center justify-between text-[11px] font-semibold"
                    style={{ color: "var(--accent)" }}
                  >
                    <span>{hit.unitLabel}</span>
                    <ChevronRight className="h-3 w-3" />
                  </div>
                  <p
                    className="text-xs line-clamp-3"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {hit.content}
                  </p>
                </button>
              ))}
            </div>
          </aside>
        )}

        {/* Dynamically Loaded Format Renderer */}
        <div className="flex-1 min-w-0 h-full overflow-hidden">
          {doc.fileType === "pdf" ? (
            <PdfViewer
              documentId={doc.id}
              totalUnits={doc.totalUnits}
              currentUnit={currentUnit}
              highlights={highlights}
              noteCounts={noteCounts}
              navigationRequest={navigationRequest}
              onUnitChange={onUnitChange}
              onQuickNoteForUnit={onQuickNoteForUnit}
            />
          ) : doc.fileType === "md" || doc.fileType === "txt" ? (
            <MarkdownViewer
              sections={doc.sections}
              initialUnit={doc.currentUnit}
              isPlainText={doc.fileType === "txt"}
              highlights={highlights}
              noteCounts={noteCounts}
              navigationRequest={navigationRequest}
              onUnitChange={onUnitChange}
              onQuickNoteForUnit={onQuickNoteForUnit}
            />
          ) : doc.fileType === "pptx" ? (
            <PptxViewer
              sections={doc.sections}
              currentUnit={currentUnit}
              highlights={highlights}
              noteCounts={noteCounts}
              navigationRequest={navigationRequest}
              onUnitChange={onUnitChange}
              onQuickNoteForUnit={onQuickNoteForUnit}
            />
          ) : (
            <HtmlSectionViewer
              sections={doc.sections}
              initialUnit={doc.currentUnit}
              sourceUrl={doc.sourceUrl}
              highlights={highlights}
              noteCounts={noteCounts}
              navigationRequest={navigationRequest}
              onUnitChange={onUnitChange}
              onQuickNoteForUnit={onQuickNoteForUnit}
            />
          )}
        </div>
      </div>

      {/* Isolated Selection Popover Controller */}
      <SelectionController
        containerRef={rootRef}
        currentUnitRef={currentUnitRef}
        fileType={doc.fileType}
        units={units}
        onCreateHighlight={onCreateHighlight}
        onQuickAiAction={onQuickAiAction}
      />
    </div>
  );
});
