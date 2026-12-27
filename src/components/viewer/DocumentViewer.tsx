"use client";

import {attachmentViewer} from "./AttachmentViewer";
import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { extractWebMeta } from "@/core";
import {PdfViewer,MarkdownViewer,YouTubeViewer,HtmlSectionViewer,SmartWebViewer,PptxViewer} from "./DynamicRenderers";
import type {DocumentViewerProps} from "./document-viewer-props";
export type {DocumentViewerProps} from "./document-viewer-props";
import { useApp } from "@/components/providers/AppProvider";
import { loadReaderPreferences, saveReaderPreferences } from "@/shared/reader-prefs";

import { ReaderLeftDrawer, type LeftDrawerTab } from "./ReaderLeftDrawer";
import { DocumentFindBar, type ActiveExactMatch, type FindMode } from "./DocumentFindBar";

import type { NavigationHistoryEntry } from "./useNavigationHistory";
import { studyVideoId } from "@/lib/adapters/youtube-url";
import { useReaderKeyboard } from "./useReaderKeyboard";
import { ReaderToolbar } from "./ReaderToolbar";
import { SelectionController } from "./ReaderSelections";

export const DocumentViewer = React.memo(function DocumentViewer({
  compactMode,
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
  const webMeta = useMemo(() => extractWebMeta(doc.mediaMeta), [doc.mediaMeta]);
  const Attachment=attachmentViewer(doc.fileType);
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
    if (!compactMode && !userChangedDrawerOpenRef.current && prefs.drawerOpen) {
      setDrawerOpen(true);
    }
    if (!userChangedDrawerTabRef.current && prefs.drawerTab !== "toc") {
      setDrawerTab(prefs.drawerTab);
    }
  }, [compactMode]);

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
  useReaderKeyboard({
    setFindOpen, setFindFocusNonce, canGoBack, onGoBack, canGoForward, onGoForward,
    setBookmarkShortcutNonce,
  });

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

  const handleNavigateUnit = useCallback(
    (unitIndex: number) => {
      onNavigate(unitIndex);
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
      className={`relative flex h-full flex-col overflow-hidden ${videoId || compactMode ? "@container/videoReader" : ""}`}
      style={{
        backgroundColor: "var(--bg-primary)",
      }}
    >
      {/* Reader Sub-Header */}
      <div className={compactMode ? "shrink-0 text-xs [&>div]:!py-1" : "contents"}><ReaderToolbar {...{
        handleToggleDrawer, t, drawerOpen, canGoBack, onGoBack, formatUnitTooltip, backTarget,
        canGoForward, onGoForward, forwardTarget, setFindOpen, setFindFocusNonce, findOpen,
        units, currentUnit, onNavigate, noteCounts, highlightCounts, bookmarkedUnits,
        currentUnitOption, doc, locale, activeBookmark, bookmarkShortcutNonce,
        onCreateBookmark, onUpdateBookmark, onDeleteBookmark, setShowTypo, showTypo,
        typography, setTypography,
      }} /></div>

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
          {Attachment?<Attachment key={doc.id} document={doc} {...{onNavigate,onAskTutor,navigationRequest,currentUnit}}/>:doc.fileType === "pdf" ? (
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
              onNavigateUnit={handleNavigateUnit}
              onCreateFlashcard={onCreateFlashcardFromText}
            />
          ) : doc.fileType === "pptx" ? (
            <PptxViewer
              key={doc.id}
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
          ) : webMeta ? (
            <SmartWebViewer
              key={doc.id}
              documentId={doc.id}
              documentTitle={doc.title}
              author={doc.author}
              webMeta={webMeta}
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
              onNavigateUnit={handleNavigateUnit}
              onAskTutor={onAskTutor}
              onCreateFlashcard={onCreateFlashcardFromText}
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
              onNavigateUnit={handleNavigateUnit}
              onAskTutor={onAskTutor}
              onCreateFlashcard={onCreateFlashcardFromText}
            />
          )}
        </div>
      </div>

      {/* Isolated Selection Popover Controller scoped strictly to document content */}
      <SelectionController
        documentId={doc.id}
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
