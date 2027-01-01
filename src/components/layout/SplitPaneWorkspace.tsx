"use client";

import { shouldIgnoreWorkspaceShortcut } from "./workspace-shortcuts";
import {
  getEffectiveKeybindings,
  matchesShortcut,
  usePreferences,
  ReaderSettingsScope,
  type KnowledgeWorkspaceSettings,
} from "@/features/settings";
import { useEffect, useState } from "react";
import {
  PanelGroup,
  Panel,
  PanelResizeHandle,
} from "react-resizable-panels";
import { GripVertical } from "lucide-react";
import { DocumentViewer } from "@/components/viewer/DocumentViewer";
import type { VisionCaptureRequest } from "@/features/vision";
import {
  WorkspaceProvider,
  WorkspaceHeader,
  StudioPane,
  useWorkspace,
  useInstantCapture,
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
import { SplitPaneOverlays } from "./SplitPaneOverlays";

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
  const prefs = usePreferences();
  const { readerDefaultSplitRatio } = prefs.knowledgeWorkspaceSettings;
  const bindings = getEffectiveKeybindings(prefs.keybindingsMap);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const isDesktop = useIsDesktop();
  const [occlusionCapture, setOcclusionCapture] =
    useState<VisionCaptureRequest | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (shouldIgnoreWorkspaceShortcut(e)) return;
      if (matchesShortcut(e, bindings.openCommandPalette)) {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [bindings.openCommandPalette]);
  const workspace = useWorkspace();
  const {
    doc,
    units,
    currentUnit,
    highlights,
    bookmarks,
    notes,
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
    handleCreateBookmark,
    handleUpdateBookmark,
    handleDeleteBookmark,
    swapped,
    studioCollapsed,
    studioPanelRef,
    setStudioCollapsed,
    mobilePane,
    openVisionCapture,
    handleUnitChange,
    handleTocChange,
    handleNavigate,
    handleCreateHighlight,
    handleQuickAiAction,
    handleAskTutorDeep,
    handleCreateFlashcardFromText,
    handleQuickNoteForUnit,
    handleOpenNoteById,
    handleLaunchRemedialQuiz,
    handleSaveToNote,
    handleAppendToNote,
    setActiveTab,
    bumpFlashcardsRefresh,
    refreshWeakSpotCount,
    registerPageCapture,
  } = workspace;

  const instantCapture = useInstantCapture({
    documentId: doc.id,
    notes,
    handleSaveToNote,
    handleAppendToNote,
    handleOpenNoteById,
    setActiveTab,
    bumpFlashcardsRefresh,
    refreshWeakSpotCount,
  });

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
      onInstantCloze={instantCapture.handleInstantClozeSelection}
      onInstantConcept={instantCapture.handleInstantConceptSelection}
      onInstantInsertNote={(sel) => void instantCapture.handleInstantInsertNoteSelection(sel)}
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

      <SplitPaneOverlays
        workspace={workspace}
        instantCapture={instantCapture}
        paletteOpen={paletteOpen}
        onClosePalette={() => setPaletteOpen(false)}
        occlusionCapture={occlusionCapture}
        onSetOcclusionCapture={setOcclusionCapture}
      />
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
