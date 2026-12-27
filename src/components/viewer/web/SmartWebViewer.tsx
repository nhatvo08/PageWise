"use client";

import React, { useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Sparkles } from "lucide-react";
import type { WebDocumentMeta, WebSectionMeta } from "@/core";
import { useApp } from "@/components/providers/AppProvider";
import { usePreferences } from "@/features/settings";
import { fetchDiscussionSummary, refreshDocumentFromUrl } from "@/features/library";
import type { RenderedSection } from "@/lib/adapters/types";
import type { ActiveExactMatch } from "../DocumentFindBar";
import type { HighlightAnchorRect } from "../HighlightPopover";
import { HtmlSectionViewer } from "../HtmlSectionViewer";
import type { HighlightItem, NavigationRequest } from "../types";
import { useScrollUnitTracker } from "../useScrollUnitTracker";
import { useSectionNavigation } from "../useSectionNavigation";
import { DiscussionSummaryCard } from "./DiscussionSummaryCard";
import { WebHeaderCard, type ThreadFilter, type ThreadSort } from "./WebHeaderCard";
import { WebMediaLightbox } from "./WebMediaLightbox";
import { WebSectionUnit } from "./WebSectionUnit";

const WINDOW_BATCH = 12;

function filterAndSortWebSections(
  sections: RenderedSection[],
  isDiscussion: boolean,
  metaByUnit: Map<number, WebSectionMeta>,
  threadFilter: ThreadFilter,
  threadSort: ThreadSort
): RenderedSection[] {
  if (!isDiscussion) return sections;
  const list = sections.filter((sec) => {
    const m = metaByUnit.get(sec.unitIndex);
    if (!m || m.role === "op") return true;
    if (threadFilter === "op") return Boolean(m.isOp);
    if (threadFilter === "top") {
      return (
        m.role === "accepted_answer" ||
        Boolean(m.isOp) ||
        (m.score !== undefined && m.score >= 3) ||
        sec.unitIndex <= 6
      );
    }
    return true;
  });

  if (threadSort === "score" && list.length > 2) {
    const [first, ...rest] = list;
    rest.sort((a, b) => {
      const ma = metaByUnit.get(a.unitIndex);
      const mb = metaByUnit.get(b.unitIndex);
      if (ma?.role === "accepted_answer") return -1;
      if (mb?.role === "accepted_answer") return 1;
      return (mb?.score ?? -9999) - (ma?.score ?? -9999);
    });
    return [first, ...rest];
  }
  return list;
}

function buildHighlightsByUnit(highlights: HighlightItem[]): Map<number, HighlightItem[]> {
  const map = new Map<number, HighlightItem[]>();
  for (const h of highlights) {
    const arr = map.get(h.unitIndex);
    if (arr) arr.push(h);
    else map.set(h.unitIndex, [h]);
  }
  return map;
}

function CleanWebReaderView({
  props,
  smartModeLabel,
  onSwitchToSmart,
}: {
  props: SmartWebViewerProps;
  smartModeLabel: string;
  onSwitchToSmart: () => void;
}) {
  return (
    <div className="relative flex h-full flex-col">
      <div className="flex items-center justify-end border-b border-border-subtle bg-bg-elevated px-4 py-1.5 font-sans text-xs">
        <button
          type="button"
          onClick={onSwitchToSmart}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-accent-soft px-2.5 py-1 font-medium text-accent hover:opacity-90"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>{smartModeLabel}</span>
        </button>
      </div>
      <div className="min-h-0 flex-1">
        <HtmlSectionViewer
          documentId={props.documentId}
          documentTitle={props.documentTitle}
          sections={props.sections}
          initialUnit={props.initialUnit ?? 1}
          currentUnit={props.currentUnit}
          sourceUrl={props.sourceUrl}
          highlights={props.highlights}
          activeHighlightId={props.activeHighlightId}
          searchQuery={props.searchQuery ?? ""}
          activeSearchTarget={props.activeSearchTarget ?? null}
          noteCounts={props.noteCounts}
          navigationRequest={props.navigationRequest}
          onUnitChange={props.onUnitChange}
          onQuickNoteForUnit={props.onQuickNoteForUnit}
          onInspectHighlight={props.onInspectHighlight}
          onNavigateUnit={props.onNavigateUnit}
          onAskTutor={props.onAskTutor}
          onCreateFlashcard={props.onCreateFlashcard}
        />
      </div>
    </div>
  );
}

export interface SmartWebViewerProps {
  documentId?: string;
  documentTitle?: string;
  author?: string;
  webMeta: WebDocumentMeta;
  sections: RenderedSection[];
  initialUnit?: number;
  currentUnit?: number;
  sourceUrl?: string | null;
  highlights: HighlightItem[];
  activeHighlightId?: string | null;
  searchQuery?: string;
  activeSearchTarget?: ActiveExactMatch | null;
  noteCounts?: Map<number, number>;
  navigationRequest: NavigationRequest | null;
  onUnitChange: (unitIndex: number) => void;
  onQuickNoteForUnit?: (unitIndex: number) => void;
  onInspectHighlight?: (item: HighlightItem, rect: HighlightAnchorRect) => void;
  onNavigateUnit?: (unitIndex: number) => void;
  onAskTutor?: (prompt: string, unitIndex: number, overrideScope?: "unit" | "book") => void;
  onCreateFlashcard?: (front: string, back: string, unitIndex: number) => void;
}

export const SmartWebViewer = React.memo(function SmartWebViewer(props: SmartWebViewerProps) {
  const {
    documentId,
    documentTitle,
    author,
    webMeta,
    sections,
    initialUnit = 1,
    currentUnit,
    sourceUrl,
    highlights,
    activeHighlightId: externalActiveHighlightId,
    searchQuery = "",
    activeSearchTarget = null,
    noteCounts,
    navigationRequest,
    onUnitChange,
    onQuickNoteForUnit,
    onInspectHighlight,
    onNavigateUnit,
    onAskTutor,
    onCreateFlashcard,
  } = props;

  const { t, locale, typography } = useApp();
  const prefs = usePreferences();
  const [viewMode, setViewMode] = useState<"smart" | "clean">(
    prefs.webDefaultReaderMode === "clean" ? "clean" : "smart"
  );
  const [threadFilter, setThreadFilter] = useState<ThreadFilter>("all");
  const [threadSort, setThreadSort] = useState<ThreadSort>("default");
  const [collapsedUnits, setCollapsedUnits] = useState<Set<number>>(() => new Set());
  const [lightbox, setLightbox] = useState<{ images: string[]; index: number } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState<string | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(Boolean(webMeta.aiDiscussionSummary?.markdown));
  const [summaryMarkdown, setSummaryMarkdown] = useState(webMeta.aiDiscussionSummary?.markdown || "");
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const pendingScrollRef = useRef<
    | { kind: "preserve-top"; scrollTop: number }
    | { kind: "anchor-unit"; unitIndex: number; offsetTop: number }
    | null
  >(null);

  const metaByUnit = useMemo(() => {
    const map = new Map<number, WebSectionMeta>();
    for (const m of webMeta.sectionMeta || []) map.set(m.unitIndex, m);
    return map;
  }, [webMeta.sectionMeta]);

  const isDiscussion =
    (webMeta.kind === "forum" || webMeta.kind === "qa" || webMeta.kind === "social") &&
    sections.length > 1;

  const filteredSections = useMemo(
    () => filterAndSortWebSections(sections, isDiscussion, metaByUnit, threadFilter, threadSort),
    [sections, isDiscussion, metaByUnit, threadFilter, threadSort]
  );

  const { navLockUntilRef, range, setRange, flashUnit, flashHighlightId } = useSectionNavigation({
    containerRef,
    pendingScrollRef,
    sections: filteredSections,
    documentId,
    initialUnit,
    navigationRequest,
    batch: WINDOW_BATCH,
  });

  useScrollUnitTracker({
    containerRef,
    onUnitChange,
    currentUnit: currentUnit ?? initialUnit,
    lockUntilRef: navLockUntilRef,
    depsKey: `${range[0]}-${range[1]}-${threadFilter}-${threadSort}`,
  });

  const highlightsByUnit = useMemo(() => buildHighlightsByUnit(highlights), [highlights]);

  const handleSummarize = async (force = false) => {
    if (!documentId || summaryLoading) return;
    setSummaryOpen(true);
    setSummaryLoading(true);
    setSummaryError(null);
    try {
      const res = await fetchDiscussionSummary(documentId, locale, force);
      setSummaryMarkdown(res.markdown);
    } catch (err) {
      setSummaryError(err instanceof Error ? err.message : t("aiUnavailable"));
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleRefresh = async () => {
    if (!documentId || !sourceUrl || refreshing) return;
    setRefreshing(true);
    setRefreshMsg(null);
    try {
      await refreshDocumentFromUrl(documentId, locale);
      setRefreshMsg(t("webRefreshSuccess"));
      window.location.reload();
    } catch (err) {
      setRefreshMsg(err instanceof Error ? err.message : t("importUrlFetchError"));
    } finally {
      setRefreshing(false);
    }
  };

  if (viewMode === "clean") {
    return (
      <CleanWebReaderView
        props={props}
        smartModeLabel={t("webSmartMode")}
        onSwitchToSmart={() => setViewMode("smart")}
      />
    );
  }

  const visibleSections = filteredSections.slice(range[0], range[1]);
  const fontClass =
    typography.fontFamily === "serif"
      ? "font-serif"
      : typography.fontFamily === "mono"
        ? "font-mono"
        : "font-sans";
  const resolvedActiveHighlightId = externalActiveHighlightId || flashHighlightId;

  return (
    <div ref={containerRef} style={{ scrollbarGutter: "stable" }} className="h-full overflow-y-auto px-4 py-6 sm:px-8">
      <div
        className={`mx-auto max-w-3xl reader-prose ${fontClass}`}
        style={{ fontSize: `${typography.fontSize}px`, lineHeight: typography.lineHeight }}
      >
        <WebHeaderCard
          documentId={documentId}
          documentTitle={documentTitle}
          author={author}
          webMeta={webMeta}
          sourceUrl={sourceUrl}
          isDiscussion={isDiscussion}
          summaryLoading={summaryLoading}
          refreshing={refreshing}
          refreshMsg={refreshMsg}
          threadFilter={threadFilter}
          threadSort={threadSort}
          onSummarize={() => void handleSummarize(false)}
          onRefresh={() => void handleRefresh()}
          onCleanMode={() => setViewMode("clean")}
          onThreadFilterChange={setThreadFilter}
          onThreadSortChange={setThreadSort}
        />

        {summaryOpen && (
          <DiscussionSummaryCard
            documentId={documentId}
            documentTitle={documentTitle}
            markdown={summaryMarkdown}
            loading={summaryLoading}
            error={summaryError}
            onRegenerate={() => void handleSummarize(true)}
            onClose={() => setSummaryOpen(false)}
            onNavigateUnit={onNavigateUnit}
          />
        )}

        {range[0] > 0 && (
          <div className="mb-4 flex justify-center font-sans">
            <button
              type="button"
              onClick={() => setRange(([s, e]) => [Math.max(0, s - WINDOW_BATCH), e])}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border-strong bg-bg-elevated px-4 py-2 text-xs font-medium"
            >
              <ChevronUp className="h-3.5 w-3.5" />
              <span>{t("webShowReplies")}</span>
            </button>
          </div>
        )}

        {visibleSections.map((sec) => (
          <WebSectionUnit
            key={sec.unitIndex}
            section={sec}
            meta={metaByUnit.get(sec.unitIndex)}
            webKind={webMeta.kind}
            documentId={documentId}
            documentTitle={documentTitle}
            sectionHighlights={highlightsByUnit.get(sec.unitIndex)}
            activeHighlightId={resolvedActiveHighlightId}
            searchQuery={searchQuery}
            activeSearchIndex={
              activeSearchTarget?.unitIndex === sec.unitIndex
                ? activeSearchTarget.occurrenceInUnit
                : -1
            }
            noteCount={noteCounts?.get(sec.unitIndex) || 0}
            isFlashed={flashUnit === sec.unitIndex}
            collapsed={collapsedUnits.has(sec.unitIndex)}
            onToggleCollapse={() =>
              setCollapsedUnits((prev) => {
                const next = new Set(prev);
                if (next.has(sec.unitIndex)) next.delete(sec.unitIndex);
                else next.add(sec.unitIndex);
                return next;
              })
            }
            onOpenLightbox={(images, index) => setLightbox({ images, index })}
            onQuickNote={onQuickNoteForUnit}
            onInspectHighlight={onInspectHighlight}
            onNavigateUnit={onNavigateUnit}
            onAskTutor={onAskTutor}
            onCreateFlashcard={onCreateFlashcard}
          />
        ))}

        {range[1] < filteredSections.length && (
          <div className="mt-6 mb-8 flex justify-center font-sans">
            <button
              type="button"
              onClick={() => setRange(([s, e]) => [s, Math.min(filteredSections.length, e + WINDOW_BATCH)])}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-5 py-2.5 text-xs font-semibold text-accent-foreground"
            >
              <span>
                {range[1] + 1}–{Math.min(filteredSections.length, range[1] + WINDOW_BATCH)} /{" "}
                {filteredSections.length}
              </span>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      <WebMediaLightbox
        images={lightbox?.images || []}
        activeIndex={lightbox?.index ?? null}
        onClose={() => setLightbox(null)}
        onChangeIndex={(next) => setLightbox((prev) => (prev ? { ...prev, index: next } : null))}
      />
    </div>
  );
});
