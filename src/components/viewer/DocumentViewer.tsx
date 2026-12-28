"use client";

import React, { useState, useRef, useCallback, useMemo } from "react";
import { extractWebMeta } from "@/core";
import type { DocumentViewerProps } from "./document-viewer-props";
export type { DocumentViewerProps } from "./document-viewer-props";
import { useApp } from "@/components/providers/AppProvider";
import { ReaderLeftDrawer } from "./ReaderLeftDrawer";
import { DocumentFindBar, type ActiveExactMatch, type FindMode } from "./DocumentFindBar";
import type { NavigationHistoryEntry } from "./useNavigationHistory";
import { studyVideoId } from "@/lib/adapters/youtube-url";
import { useReaderKeyboard } from "./useReaderKeyboard";
import { ReaderToolbar } from "./ReaderToolbar";
import { SelectionController } from "./ReaderSelections";
import { DocumentContentRenderer, useReaderDrawerState } from "./DocumentViewerParts";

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
  onInstantCloze,
  onInstantConcept,
  onInstantInsertNote,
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
  const rootRef = useRef<HTMLDivElement | null>(null);
  const contentPaneRef = useRef<HTMLDivElement | null>(null);
  const currentUnitRef = useRef<number>(currentUnit);
  currentUnitRef.current = currentUnit;

  const {
    drawerOpen,
    drawerTab,
    handleToggleDrawer,
    handleCloseDrawer,
    handleChangeDrawerTab,
  } = useReaderDrawerState(compactMode);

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

  return (
    <div
      ref={rootRef}
      className={`relative flex h-full flex-col overflow-hidden ${videoId || compactMode ? "@container/videoReader" : ""}`}
      style={{ backgroundColor: "var(--bg-primary)" }}
    >
      <div className={compactMode ? "shrink-0 text-xs [&>div]:!py-1" : "contents"}>
        <ReaderToolbar {...{
          handleToggleDrawer, t, drawerOpen, canGoBack, onGoBack, formatUnitTooltip, backTarget,
          canGoForward, onGoForward, forwardTarget, setFindOpen, setFindFocusNonce, findOpen,
          units, currentUnit, onNavigate, noteCounts, highlightCounts, bookmarkedUnits,
          currentUnitOption, doc, locale, activeBookmark, bookmarkShortcutNonce,
          onCreateBookmark, onUpdateBookmark, onDeleteBookmark, setShowTypo, showTypo,
          typography, setTypography,
        }} />
      </div>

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

        <div ref={contentPaneRef} className="flex-1 min-w-0 h-full overflow-hidden">
          <DocumentContentRenderer
            doc={doc}
            videoId={videoId}
            webMeta={webMeta}
            currentUnit={currentUnit}
            highlights={highlights}
            activeHighlightId={activeHighlightId}
            exactSearchQuery={exactSearchQuery}
            activeSearchTarget={activeSearchTarget}
            noteCounts={noteCounts}
            navigationRequest={navigationRequest}
            onUnitChange={onUnitChange}
            onNavigate={onNavigate}
            onNavigateUnit={handleNavigateUnit}
            onQuickNoteForUnit={onQuickNoteForUnit}
            onAnalyzeImage={onAnalyzeImage}
            onCreateHighlight={onCreateHighlight}
            onInspectHighlight={onInspectHighlight}
            onRegisterPageCapture={onRegisterPageCapture}
            onAskTutor={onAskTutor}
            onCreateFlashcardFromText={onCreateFlashcardFromText}
            onQuizUnit={onQuizUnit}
          />
        </div>
      </div>

      <SelectionController
        documentId={doc.id}
        containerRef={contentPaneRef}
        currentUnitRef={currentUnitRef}
        fileType={doc.fileType}
        units={units}
        locale={locale}
        onCreateHighlight={onCreateHighlight}
        onQuickAiAction={onQuickAiAction}
        onInstantCloze={onInstantCloze}
        onInstantConcept={onInstantConcept}
        onInstantInsertNote={onInstantInsertNote}
      />
    </div>
  );
});
