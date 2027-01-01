"use client";

import React from "react";
import { ChevronDown, ChevronUp, Sparkles } from "lucide-react";
import type { WebDocumentMeta, WebMediaItem, WebSectionMeta } from "@/core";
import type { RenderedSection } from "@/lib/adapters/types";
import type { ActiveExactMatch } from "../DocumentFindBar";
import type { HighlightAnchorRect } from "../HighlightPopover";
import { HtmlSectionViewer } from "../HtmlSectionViewer";
import type { HighlightItem } from "../types";
import { DiscussionSummaryCard } from "./DiscussionSummaryCard";
import { WebHeaderCard, type ThreadFilter, type ThreadSort } from "./WebHeaderCard";
import { WebSectionUnit } from "./WebSectionUnit";
import { WebAudioPlayerView } from "./WebSocialCards";
import { WebVideoPlayer } from "./WebVideoPlayer";
import type { SmartWebViewerProps } from "./SmartWebViewer";

export function CleanWebReaderView({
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

export function SmartWebStandardBody(props: {
  documentId?: string;
  documentTitle?: string;
  author?: string;
  webMeta: WebDocumentMeta;
  sourceUrl?: string | null;
  isDiscussion: boolean;
  summaryOpen: boolean;
  summaryMarkdown: string;
  summaryLoading: boolean;
  summaryError: string | null;
  refreshing: boolean;
  refreshMsg: string | null;
  threadFilter: ThreadFilter;
  threadSort: ThreadSort;
  range: [number, number];
  windowBatch: number;
  filteredSectionsCount: number;
  visibleSections: RenderedSection[];
  metaByUnit: Map<number, WebSectionMeta>;
  highlightsByUnit: Map<number, HighlightItem[]>;
  resolvedActiveHighlightId?: string | null;
  searchQuery: string;
  activeSearchTarget: ActiveExactMatch | null;
  noteCounts?: Map<number, number>;
  flashUnit: number | null;
  collapsedUnits: Set<number>;
  showRepliesLabel: string;
  onSummarize: (force: boolean) => void;
  onCloseSummary: () => void;
  onRefresh: () => void;
  onCleanMode: () => void;
  onThreadFilterChange: (f: ThreadFilter) => void;
  onThreadSortChange: (s: ThreadSort) => void;
  onShowPrevious: () => void;
  onShowNext: () => void;
  onToggleCollapse: (unitIndex: number) => void;
  onOpenLightbox: (images: WebMediaItem[], index: number) => void;
  onQuickNote?: (unitIndex: number) => void;
  onInspectHighlight?: (item: HighlightItem, rect: HighlightAnchorRect) => void;
  onNavigateUnit?: (unitIndex: number) => void;
  onAskTutor?: (prompt: string, unitIndex: number, overrideScope?: "unit" | "book") => void;
  onCreateFlashcard?: (front: string, back: string, unitIndex: number) => void;
}) {
  const {
    documentId,
    documentTitle,
    author,
    webMeta,
    sourceUrl,
    isDiscussion,
    summaryOpen,
    summaryMarkdown,
    summaryLoading,
    summaryError,
    refreshing,
    refreshMsg,
    threadFilter,
    threadSort,
    range,
    windowBatch,
    filteredSectionsCount,
    visibleSections,
    metaByUnit,
    highlightsByUnit,
    resolvedActiveHighlightId,
    searchQuery,
    activeSearchTarget,
    noteCounts,
    flashUnit,
    collapsedUnits,
    showRepliesLabel,
  } = props;

  return (
    <>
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
        onSummarize={() => props.onSummarize(false)}
        onRefresh={props.onRefresh}
        onCleanMode={props.onCleanMode}
        onThreadFilterChange={props.onThreadFilterChange}
        onThreadSortChange={props.onThreadSortChange}
      />

      {summaryOpen && (
        <DiscussionSummaryCard
          documentId={documentId}
          documentTitle={documentTitle}
          markdown={summaryMarkdown}
          loading={summaryLoading}
          error={summaryError}
          onRegenerate={() => props.onSummarize(true)}
          onClose={props.onCloseSummary}
          onNavigateUnit={props.onNavigateUnit}
        />
      )}

      {webMeta.videos && webMeta.videos.length > 0 && (
        <div className="mb-5">
          <WebVideoPlayer
            videos={webMeta.videos}
            onRefreshSource={sourceUrl && documentId ? props.onRefresh : undefined}
            refreshing={refreshing}
          />
        </div>
      )}

      {webMeta.audios && webMeta.audios.length > 0 && (
        <div className="mb-5">
          <WebAudioPlayerView audios={webMeta.audios} />
        </div>
      )}

      {range[0] > 0 && (
        <div className="mb-4 flex justify-center font-sans">
          <button
            type="button"
            onClick={props.onShowPrevious}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border-strong bg-bg-elevated px-4 py-2 text-xs font-medium"
          >
            <ChevronUp className="h-3.5 w-3.5" />
            <span>{showRepliesLabel}</span>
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
          onToggleCollapse={() => props.onToggleCollapse(sec.unitIndex)}
          onOpenLightbox={props.onOpenLightbox}
          documentGallery={webMeta.gallery}
          onQuickNote={props.onQuickNote}
          onInspectHighlight={props.onInspectHighlight}
          onNavigateUnit={props.onNavigateUnit}
          onAskTutor={props.onAskTutor}
          onCreateFlashcard={props.onCreateFlashcard}
        />
      ))}

      {range[1] < filteredSectionsCount && (
        <div className="mt-6 mb-8 flex justify-center font-sans">
          <button
            type="button"
            onClick={props.onShowNext}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-5 py-2.5 text-xs font-semibold text-accent-foreground"
          >
            <span>
              {range[1] + 1}–{Math.min(filteredSectionsCount, range[1] + windowBatch)} /{" "}
              {filteredSectionsCount}
            </span>
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
