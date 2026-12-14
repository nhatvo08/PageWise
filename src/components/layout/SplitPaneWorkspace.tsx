"use client";

import {
  PanelGroup,
  Panel,
  PanelResizeHandle,
} from "react-resizable-panels";
import { GripVertical } from "lucide-react";
import { DocumentViewer } from "@/components/viewer/DocumentViewer";
import { SelectionQuickCard } from "@/components/viewer/SelectionQuickCard";
import {
  WorkspaceProvider,
  WorkspaceHeader,
  StudioPane,
  useWorkspace,
} from "@/features/workspace";
import type {
  DocumentDetail,
  HighlightItem,
  NoteItem,
  StudioTab,
} from "@/contracts";

interface SplitPaneWorkspaceProps {
  initialDocument: DocumentDetail;
  initialHighlights?: HighlightItem[];
  initialNotes?: NoteItem[];
  initialUnit?: number;
  initialTab?: StudioTab;
  initialOpenNoteId?: string | null;
}

const LAYOUT_STORAGE_KEY = "pw_split_layout_v1";

function SplitPaneWorkspaceInner() {
  const {
    doc,
    units,
    currentUnit,
    highlights,
    noteCountsByUnit,
    navigationRequest,
    swapped,
    studioPanelRef,
    setStudioCollapsed,
    mobilePane,
    quickCardState,
    closeQuickCard,
    handleUnitChange,
    handleNavigate,
    handleCreateHighlight,
    handleQuickAiAction,
    handleContinueQuickCardInChat,
    handleQuickNoteForUnit,
    handleSaveToNote,
  } = useWorkspace();

  const readerNode = (
    <DocumentViewer
      document={doc}
      units={units}
      currentUnit={currentUnit}
      highlights={highlights}
      noteCounts={noteCountsByUnit}
      navigationRequest={navigationRequest}
      onUnitChange={handleUnitChange}
      onNavigate={handleNavigate}
      onCreateHighlight={handleCreateHighlight}
      onQuickAiAction={handleQuickAiAction}
      onQuickNoteForUnit={handleQuickNoteForUnit}
    />
  );

  const studioNode = <StudioPane />;

  const resizeHandle = (
    <PanelResizeHandle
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

      {/* Desktop Resizable Split-Pane */}
      <div className="hidden md:flex flex-1 min-h-0">
        <PanelGroup
          key={swapped ? "swapped" : "normal"}
          direction="horizontal"
          autoSaveId={swapped ? undefined : LAYOUT_STORAGE_KEY}
          className="flex-1 min-h-0"
        >
          {!swapped ? (
            <>
              <Panel id="reader" order={1} defaultSize={58} minSize={25}>
                {readerNode}
              </Panel>
              {resizeHandle}
              <Panel
                id="studio"
                order={2}
                ref={studioPanelRef}
                defaultSize={42}
                minSize={22}
                collapsible
                collapsedSize={0}
                onCollapse={() => setStudioCollapsed(true)}
                onExpand={() => setStudioCollapsed(false)}
              >
                {studioNode}
              </Panel>
            </>
          ) : (
            <>
              <Panel
                id="studio"
                order={1}
                ref={studioPanelRef}
                defaultSize={42}
                minSize={22}
                collapsible
                collapsedSize={0}
                onCollapse={() => setStudioCollapsed(true)}
                onExpand={() => setStudioCollapsed(false)}
              >
                {studioNode}
              </Panel>
              {resizeHandle}
              <Panel id="reader" order={2} defaultSize={58} minSize={25}>
                {readerNode}
              </Panel>
            </>
          )}
        </PanelGroup>
      </div>

      {/* Mobile Single-Pane Switcher */}
      <div className="flex md:hidden flex-1 min-h-0 overflow-hidden">
        <div className={mobilePane === "reader" ? "w-full h-full" : "hidden"}>
          {readerNode}
        </div>
        <div className={mobilePane === "studio" ? "w-full h-full" : "hidden"}>
          {studioNode}
        </div>
      </div>

      {/* Floating Inline AI Quick Card on text selection */}
      <SelectionQuickCard
        documentId={doc.id}
        selection={quickCardState?.selection ?? null}
        action={quickCardState?.action ?? null}
        onClose={closeQuickCard}
        onContinueInChat={handleContinueQuickCardInChat}
        onSaveToNote={handleSaveToNote}
      />
    </div>
  );
}

export function SplitPaneWorkspace(props: SplitPaneWorkspaceProps) {
  return (
    <WorkspaceProvider {...props}>
      <SplitPaneWorkspaceInner />
    </WorkspaceProvider>
  );
}
