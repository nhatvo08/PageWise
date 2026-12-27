"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import type { extractWebMeta } from "@/core";
import { attachmentViewer } from "./AttachmentViewer";
import {
  PdfViewer,
  MarkdownViewer,
  YouTubeViewer,
  HtmlSectionViewer,
  SmartWebViewer,
  PptxViewer,
} from "./DynamicRenderers";
import type { DocumentViewerProps } from "./document-viewer-props";
import { loadReaderPreferences, saveReaderPreferences } from "@/shared/reader-prefs";
import type { LeftDrawerTab } from "./ReaderLeftDrawer";
import type { ActiveExactMatch } from "./DocumentFindBarParts";

export function useReaderDrawerState(compactMode?: boolean) {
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

  return {
    drawerOpen,
    drawerTab,
    handleToggleDrawer,
    handleCloseDrawer,
    handleChangeDrawerTab,
  };
}

interface DocumentContentRendererProps {
  doc: DocumentViewerProps["document"];
  videoId: string | null;
  webMeta: ReturnType<typeof extractWebMeta>;
  currentUnit: number;
  highlights: DocumentViewerProps["highlights"];
  activeHighlightId: DocumentViewerProps["activeHighlightId"];
  exactSearchQuery: string;
  activeSearchTarget: ActiveExactMatch | null;
  noteCounts: DocumentViewerProps["noteCounts"];
  navigationRequest: DocumentViewerProps["navigationRequest"];
  onUnitChange: DocumentViewerProps["onUnitChange"];
  onNavigate: DocumentViewerProps["onNavigate"];
  onNavigateUnit: (unitIndex: number) => void;
  onQuickNoteForUnit: DocumentViewerProps["onQuickNoteForUnit"];
  onAnalyzeImage: DocumentViewerProps["onAnalyzeImage"];
  onCreateHighlight: DocumentViewerProps["onCreateHighlight"];
  onInspectHighlight: DocumentViewerProps["onInspectHighlight"];
  onRegisterPageCapture: DocumentViewerProps["onRegisterPageCapture"];
  onAskTutor: DocumentViewerProps["onAskTutor"];
  onCreateFlashcardFromText: DocumentViewerProps["onCreateFlashcardFromText"];
  onQuizUnit: DocumentViewerProps["onQuizUnit"];
}

export function DocumentContentRenderer({
  doc,
  videoId,
  webMeta,
  currentUnit,
  highlights,
  activeHighlightId,
  exactSearchQuery,
  activeSearchTarget,
  noteCounts,
  navigationRequest,
  onUnitChange,
  onNavigate,
  onNavigateUnit,
  onQuickNoteForUnit,
  onAnalyzeImage,
  onCreateHighlight,
  onInspectHighlight,
  onRegisterPageCapture,
  onAskTutor,
  onCreateFlashcardFromText,
  onQuizUnit,
}: DocumentContentRendererProps) {
  const Attachment = attachmentViewer(doc.fileType);
  const markdownProps = {
    documentId: doc.id,
    documentTitle: doc.title,
    sections: doc.sections,
    initialUnit: currentUnit,
    currentUnit,
    highlights,
    activeHighlightId,
    searchQuery: exactSearchQuery,
    activeSearchTarget,
    noteCounts,
    navigationRequest,
    onUnitChange,
    onQuickNoteForUnit,
    onInspectHighlight,
    onAskTutor,
  };

  if (Attachment) {
    return (
      <Attachment
        key={doc.id}
        document={doc}
        onNavigate={onNavigate}
        onAskTutor={onAskTutor}
        navigationRequest={navigationRequest}
        currentUnit={currentUnit}
      />
    );
  }
  if (doc.fileType === "pdf") {
    return (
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
    );
  }
  if (videoId) {
    return (
      <YouTubeViewer
        key={doc.id}
        {...markdownProps}
        videoId={videoId}
        tags={doc.tags}
        onCreateFlashcard={onCreateFlashcardFromText}
        onQuizUnit={onQuizUnit}
      />
    );
  }
  if (doc.fileType === "md" || doc.fileType === "txt") {
    return (
      <MarkdownViewer
        {...markdownProps}
        isPlainText={doc.fileType === "txt"}
        onNavigateUnit={onNavigateUnit}
        onCreateFlashcard={onCreateFlashcardFromText}
      />
    );
  }
  if (doc.fileType === "pptx") {
    return (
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
    );
  }
  if (webMeta) {
    return (
      <SmartWebViewer
        key={doc.id}
        {...markdownProps}
        author={doc.author}
        webMeta={webMeta}
        sourceUrl={doc.sourceUrl}
        onNavigateUnit={onNavigateUnit}
        onCreateFlashcard={onCreateFlashcardFromText}
      />
    );
  }
  return (
    <HtmlSectionViewer
      {...markdownProps}
      sourceUrl={doc.sourceUrl}
      onNavigateUnit={onNavigateUnit}
      onCreateFlashcard={onCreateFlashcardFromText}
    />
  );
}
