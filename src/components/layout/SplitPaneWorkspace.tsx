"use client";

import { usePreferences, ReaderSettingsScope, type KnowledgeWorkspaceSettings } from "@/features/settings";
import { useEffect, useState } from "react";
import {
  PanelGroup,
  Panel,
  PanelResizeHandle,
} from "react-resizable-panels";
import { GripVertical } from "lucide-react";
import { DocumentViewer } from "@/components/viewer/DocumentViewer";
import dynamic from "next/dynamic";
import type { VisionCaptureRequest } from "@/features/vision";
import {
  WorkspaceProvider,
  WorkspaceHeader,
  StudioPane,
  useWorkspace,
} from "@/features/workspace";
import {
  SWAPPED_LAYOUT_STORAGE_KEY,
  saveReaderPreferences,
} from "@/shared/reader-prefs";
import type {
  BookmarkItem,
  DocumentDetail,
  HighlightItem,
  NoteItem,
  StudioTab,
} from "@/contracts";

const HighlightPopover = dynamic(() => import("@/components/viewer/HighlightPopover").then(m => m.HighlightPopover));
const SelectionQuickCard = dynamic(() => import("@/components/viewer/SelectionQuickCard").then(m => m.SelectionQuickCard));
const VisionQuickCard = dynamic(() => import("@/features/vision").then(m => m.VisionQuickCard));
const ImageOcclusionEditorModal = dynamic(() => import("@/features/flashcards").then(m => m.ImageOcclusionEditorModal));

interface SplitPaneWorkspaceProps {
  readerPreferences: KnowledgeWorkspaceSettings;
  initialDocument: DocumentDetail;
  initialHighlights?: HighlightItem[];
  initialNotes?: NoteItem[];
  initialBookmarks?: BookmarkItem[];
  initialUnit?: number;
  initialTab?: StudioTab;
  initialOpenNoteId?: string | null;
}

const LAYOUT_STORAGE_KEY = "pw_split_layout_v1";

function useIsDesktop(): boolean {
  // Always initialize to true to match SSR output and avoid mobile hydration mismatch
  const [isDesktop, setIsDesktop] = useState<boolean>(true);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return isDesktop;
}

function SplitPaneWorkspaceInner() {
  const { readerDefaultSplitRatio } = usePreferences().knowledgeWorkspaceSettings;
  const isDesktop = useIsDesktop();
  const [occlusionCapture, setOcclusionCapture] =
    useState<VisionCaptureRequest | null>(null);
  const {
    doc,
    units,
    currentUnit,
    highlights,
    bookmarks,
    noteCountsByUnit,
    unitMasteryMap,
    navigationRequest,
    canGoBack,
    canGoForward,
    backTarget,
    forwardTarget,
    handleGoBack,
    handleGoForward,
    inspectedHighlight,
    handleInspectHighlight,
    closeInspectedHighlight,
    handleUpdateHighlight,
    handleDeleteHighlight,
    handleAskAiFromHighlight,
    handleCreateBookmark,
    handleUpdateBookmark,
    handleDeleteBookmark,
    swapped,
    studioCollapsed,
    studioPanelRef,
    setStudioCollapsed,
    mobilePane,
    quickCards,
    toggleQuickCardPin,
    focusQuickCard,
    closeQuickCardById,
    visionCapture,
    openVisionCapture,
    closeVisionCapture,
    handleContinueVisionInChat,
    handleUnitChange,
    handleTocChange,
    handleNavigate,
    handleCreateHighlight,
    handleSelectHighlight,
    handleQuickAiAction,
    handleContinueQuickCardInChat,
    handleAskTutorDeep,
    handleCreateFlashcardFromText,
    handleCreateFlashcardFromHighlight,
    handleQuickNoteForUnit,
    handleLaunchRemedialQuiz,
    handleSaveToNote,
    bumpFlashcardsRefresh,
    registerPageCapture,
  } = useWorkspace();

  // Keep studioCollapsed synchronized when switching between desktop/mobile or swapping panes
  useEffect(() => {
    if (!isDesktop) {
      setStudioCollapsed(false);
      return;
    }
    const raf = requestAnimationFrame(() => {
      const panel = studioPanelRef.current;
      if (!panel) return;
      const isPanelCollapsed = panel.isCollapsed?.() ?? false;
      if (studioCollapsed && !isPanelCollapsed) {
        panel.collapse();
      } else if (!studioCollapsed && isPanelCollapsed) {
        setStudioCollapsed(true);
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [isDesktop, swapped, studioCollapsed, studioPanelRef, setStudioCollapsed]);

  const readerNode = (
    <DocumentViewer
      document={doc}
      units={units}
      currentUnit={currentUnit}
      highlights={highlights}
      bookmarks={bookmarks}
      noteCounts={noteCountsByUnit}
      unitMasteryMap={unitMasteryMap}
      navigationRequest={navigationRequest}
      activeHighlightId={inspectedHighlight?.item.id ?? null}
      canGoBack={canGoBack}
      canGoForward={canGoForward}
      backTarget={backTarget}
      forwardTarget={forwardTarget}
      onGoBack={handleGoBack}
      onGoForward={handleGoForward}
      onUnitChange={handleUnitChange}
      onTocChange={handleTocChange}
      onNavigate={handleNavigate}
      onCreateHighlight={handleCreateHighlight}
      onInspectHighlight={handleInspectHighlight}
      onCreateBookmark={handleCreateBookmark}
      onUpdateBookmark={handleUpdateBookmark}
      onDeleteBookmark={handleDeleteBookmark}
      onQuickAiAction={handleQuickAiAction}
      onQuickNoteForUnit={handleQuickNoteForUnit}
      onQuizUnit={handleLaunchRemedialQuiz}
      onAnalyzeImage={openVisionCapture}
      onAskTutor={handleAskTutorDeep}
      onCreateFlashcardFromText={handleCreateFlashcardFromText}
      onRegisterPageCapture={registerPageCapture}
    />
  );

  const [studioVisited, setStudioVisited] = useState(false);
  useEffect(() => {
    if (mobilePane === "studio") setStudioVisited(true);
  }, [mobilePane]);
  const studioNode = <StudioPane />;

  const readerPanel = (
    <Panel
      key="reader"
      id="reader"
      order={swapped ? 2 : 1}
      defaultSize={readerDefaultSplitRatio}
      minSize={25}
    >
      {readerNode}
    </Panel>
  );

  const studioPanel = (
    <Panel
      key="studio"
      id="studio"
      order={swapped ? 1 : 2}
      ref={studioPanelRef}
      defaultSize={100 - readerDefaultSplitRatio}
      minSize={20}
      collapsible
      collapsedSize={0}
      onCollapse={() => {
        setStudioCollapsed(true);
        saveReaderPreferences({ studioCollapsed: true });
      }}
      onExpand={() => {
        setStudioCollapsed(false);
        saveReaderPreferences({ studioCollapsed: false });
      }}
    >
      {studioNode}
    </Panel>
  );

  const resizeHandle = (
    <PanelResizeHandle
      key="resize-handle"
      className="w-1.5 flex items-center justify-center cursor-col-resize select-none transition-colors hover:bg-[var(--accent)]"
      style={{ backgroundColor: "var(--border-subtle)" }}
    >
      <GripVertical
        className="h-4 w-3 pointer-events-none"
        style={{ color: "var(--text-muted)" }}
      />
    </PanelResizeHandle>
  );

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      <WorkspaceHeader />

      {/* Single-mount layout: renders EITHER desktop split-pane OR mobile single-pane */}
      {isDesktop ? (
        <div className="flex flex-1 min-h-0">
          <PanelGroup
            direction="horizontal"
            autoSaveId={swapped ? SWAPPED_LAYOUT_STORAGE_KEY : LAYOUT_STORAGE_KEY}
            className="flex-1 min-h-0"
          >
            {swapped
              ? [studioPanel, resizeHandle, readerPanel]
              : [readerPanel, resizeHandle, studioPanel]}
          </PanelGroup>
        </div>
      ) : (
        <div className="flex flex-1 min-h-0 overflow-hidden">
          <div className={mobilePane === "reader" ? "w-full h-full" : "hidden"}>
            {readerNode}
          </div>
          <div className={mobilePane === "studio" ? "w-full h-full" : "hidden"}>
            {(studioVisited || mobilePane === "studio") && studioNode}
          </div>
        </div>
      )}

      {/* Inline Interactive Highlight Popover (5 colors, quick note, AI, delete) */}
      {inspectedHighlight && <HighlightPopover
        highlight={inspectedHighlight?.item ?? null}
        anchorRect={inspectedHighlight?.rect ?? null}
        onClose={closeInspectedHighlight}
        onUpdate={handleUpdateHighlight}
        onDelete={handleDeleteHighlight}
        onOpenInStudio={handleSelectHighlight}
        onAskAi={handleAskAiFromHighlight}
        onCreateFlashcard={handleCreateFlashcardFromHighlight}
      />}

      {/* Floating Inline AI Quick Cards on text selection (draggable, resizable, pinnable) */}
      {quickCards.map((card, idx) => (
        <SelectionQuickCard
          key={card.id}
          documentId={doc.id}
          selection={card.selection}
          action={card.action}
          pinned={card.pinned}
          cascadeIndex={idx}
          zIndex={card.zIndex}
          onFocus={() => focusQuickCard(card.id)}
          onTogglePin={() => toggleQuickCardPin(card.id)}
          onClose={() => closeQuickCardById(card.id)}
          onContinueInChat={handleContinueQuickCardInChat}
          onSaveToNote={handleSaveToNote}
          onFlashcardSaved={bumpFlashcardsRefresh}
        />
      ))}

      {/* Multimodal AI Vision Quick Card (PDF Region Snip & PPTX Slide Images) */}
      {visionCapture && <VisionQuickCard
        documentId={doc.id}
        capture={visionCapture}
        onClose={closeVisionCapture}
        onContinueInChat={handleContinueVisionInChat}
        onSaveToNote={handleSaveToNote}
        onCreateFlashcardFromText={handleCreateFlashcardFromText}
        onOpenImageOcclusion={(cap) => {
          closeVisionCapture();
          setOcclusionCapture(cap);
        }}
        onFlashcardSaved={bumpFlashcardsRefresh}
      />}

      {/* Image Occlusion Card Editor triggered directly from PDF Snip / PPTX Slide */}
      {occlusionCapture && <ImageOcclusionEditorModal
        open={Boolean(occlusionCapture)}
        documentId={doc.id}
        unitIndex={occlusionCapture?.unitIndex ?? currentUnit}
        unitLabel={occlusionCapture?.unitLabel ?? ""}
        initialImageDataUrl={occlusionCapture?.imageDataUrl ?? null}
        initialTitle={doc.title}
        onClose={() => setOcclusionCapture(null)}
        onCreated={() => bumpFlashcardsRefresh()}
      />}
    </div>
  );
}

export function SplitPaneWorkspace(props: SplitPaneWorkspaceProps) {
  return (
    <ReaderSettingsScope preferences={props.readerPreferences}>
      <WorkspaceProvider {...props}>
        <SplitPaneWorkspaceInner />
      </WorkspaceProvider>
    </ReaderSettingsScope>
  );
}
