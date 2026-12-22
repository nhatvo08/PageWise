"use client";

import type { HighlightItem, JsonCanvasNode, NoteItem } from "@/contracts";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import { type CanvasContextMenuState } from "./CanvasContextMenu";
import { CanvasInspectorPanel } from "./CanvasInspectorPanel";
import { CanvasShapesPanel } from "./CanvasShapesPanel";
import { CanvasStage } from "./CanvasStage";
import { CanvasStageOverlays } from "./CanvasStageOverlays";
import { computeAutosizeNodeDimensions } from "./engine/autosize";
import { isNodeEffectivelyLocked } from "./canvas-layers";
import { useCanvasController } from "./useCanvasController";
import { useCanvasSearch } from "./useCanvasSearch";
import { useCanvasWorkspaceActions } from "./useCanvasWorkspaceActions";
import type { JsonCanvasEdge } from "@/contracts";

interface CanvasPanesProps {
  contextMenu: CanvasContextMenuState | null;
  setContextMenu: React.Dispatch<React.SetStateAction<CanvasContextMenuState | null>>;
  shapesPanelOpen: boolean;
  ctrl: ReturnType<typeof useCanvasController>;
  selectedNodes: JsonCanvasNode[];
  setShapesPanelOpen: React.Dispatch<React.SetStateAction<boolean>>;
  boardRef: React.RefObject<HTMLDivElement | null>;
  noteMap: Map<string, NoteItem>;
  documents: VaultDocSummary[];
  highlightMap: Map<string, HighlightItem>;
  search: ReturnType<typeof useCanvasSearch>;
  handleSaveLinkedNote: (noteId: string, content: string) => Promise<void>;
  handleUploadImageFile: (file: File, pos?: { x: number; y: number; }) => Promise<void>;
  onOpenNote: (note: NoteItem) => void;
  handleOpenNoteById: (noteId: string) => void;
  handleOpenNoteByTitle: (titleText: string) => void;
  setTableEditorOpen: React.Dispatch<React.SetStateAction<boolean>>;
  onOpenDocument: (docId: string, unitIndex?: number) => void;
  actions: ReturnType<typeof useCanvasWorkspaceActions>;
  aiOpen: boolean;
  presenting: boolean;
  slideIdx: number;
  toast: string | null;
  setAiOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSlideIdx: React.Dispatch<React.SetStateAction<number>>;
  handleExitPresentation: () => void;
  inspectorPanelOpen: boolean;
  selectedEdge: JsonCanvasEdge | null;
  handleToggleTagHidden: (tag: string) => void;
  setMetadataOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setInspectorPanelOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export function CanvasPanes({
  contextMenu, setContextMenu, shapesPanelOpen, ctrl, selectedNodes, setShapesPanelOpen,
  boardRef, noteMap, documents, highlightMap, search, handleSaveLinkedNote,
  handleUploadImageFile, onOpenNote, handleOpenNoteById, handleOpenNoteByTitle,
  setTableEditorOpen, onOpenDocument, actions, aiOpen, presenting, slideIdx, toast, setAiOpen,
  setSlideIdx, handleExitPresentation, inspectorPanelOpen, selectedEdge,
  handleToggleTagHidden, setMetadataOpen, setInspectorPanelOpen,
}: CanvasPanesProps) {
  return (
    <div
      className="relative flex min-h-0 flex-1 overflow-hidden"
      onPointerDown={() => {
        if (contextMenu) setContextMenu(null);
      }}
    >
      {/* Left Docked Shape Library + Scratchpad */}
      {shapesPanelOpen && (
        <CanvasShapesPanel
          activeShape={ctrl.activeShape}
          selectedNodes={selectedNodes}
          onSelectShape={(s) => {
            ctrl.setActiveShape(s);
            ctrl.setToolMode("shape");
          }}
          onInsertShape={(s) => {
            ctrl.addShapeNodeAt(s);
            ctrl.setToolMode("select");
          }}
          onInsertScratchpad={(item) => ctrl.addScratchpadItemAt(item)}
          onInsertCustomStencil={(st) => ctrl.addCustomStencilAt(st)}
          onApplyTemplate={ctrl.applyTemplate}
          onClose={() => setShapesPanelOpen(false)}
        />
      )}

      {/* Center Infinite Canvas Stage */}
      <CanvasStage
        boardRef={boardRef}
        ctrl={ctrl}
        noteMap={noteMap}
        documents={documents}
        highlightMap={highlightMap}
        searchMatchIds={search.searchMatchIds}
        activeSearchNodeId={search.activeSearchNode?.id ?? null}
        onSaveLinkedNote={handleSaveLinkedNote}
        onUploadImageFile={(f, pos) => void handleUploadImageFile(f, pos)}
        onOpenNote={onOpenNote}
        onOpenNoteById={handleOpenNoteById}
        onOpenNoteByTitle={handleOpenNoteByTitle}
        onJumpToPage={(pid) => ctrl.selectPage(pid)}
        onOpenTableEditor={() => setTableEditorOpen(true)}
        onOpenDocument={onOpenDocument}
        onOpenContextMenu={setContextMenu}
      >
        <CanvasStageOverlays
          ctrl={ctrl}
          actions={actions}
          selectedNodes={selectedNodes}
          noteMap={noteMap}
          documents={documents}
          searchOpen={search.searchOpen}
          searchQuery={search.searchQuery}
          searchMatchCount={search.searchMatches.length}
          safeSearchIdx={search.safeSearchIdx}
          aiOpen={aiOpen}
          presenting={presenting}
          slideIdx={slideIdx}
          toast={toast}
          onSearchQueryChange={(q) => {
            search.setSearchQuery(q);
            search.setSearchIdx(0);
          }}
          onSearchNext={search.handleNext}
          onSearchPrev={search.handlePrev}
          onCloseSearch={() => {
            search.setSearchOpen(false);
            search.setSearchQuery("");
          }}
          onCloseAi={() => setAiOpen(false)}
          onChangeSlide={(nextIdx, node) => {
            setSlideIdx(nextIdx);
            ctrl.fitView([node]);
          }}
          onExitPresentation={handleExitPresentation}
        />
      </CanvasStage>

      {/* Right Docked Draw.io Format Panel */}
      {inspectorPanelOpen && (
        <CanvasInspectorPanel
          data={ctrl.data}
          selectedNodes={selectedNodes}
          selectedEdge={selectedEdge}
          layers={ctrl.layers}
          activeLayerId={ctrl.activeLayerId}
          diagram={ctrl.data.pwDiagram}
          guidesCount={ctrl.data.pwGuides?.length ?? 0}
          snapEnabled={ctrl.prefs.snapEnabled}
          inputMode={ctrl.prefs.inputMode}
          onToggleSnap={(snapEnabled) => ctrl.updatePrefs({ snapEnabled })}
          onChangeInputMode={(inputMode) => ctrl.updatePrefs({ inputMode })}
          onSelectActiveLayer={ctrl.setActiveLayerId}
          onAddLayer={ctrl.addLayer}
          onRenameLayer={ctrl.renameLayer}
          onDeleteLayer={ctrl.deleteLayer}
          onToggleLayerVisible={ctrl.toggleLayerVisible}
          onToggleLayerLocked={ctrl.toggleLayerLocked}
          onSetLayerOpacity={ctrl.setLayerOpacity}
          onReorderLayers={ctrl.reorderLayers}
          onMoveSelectionToLayer={ctrl.moveSelectionToLayer}
          onUpdateNodeStyle={ctrl.updateSelectedNodeStyle}
          onUpdateNodeShape={ctrl.updateSelectedNodeShape}
          onUpdateNodeGeometry={(patch) =>
            ctrl.updateNodesByIds(ctrl.selectedNodeIds, patch)
          }
          onAutosizeSelection={() => {
            const ids = ctrl.selectedNodeIds;
            if (ids.size === 0) return;
            ctrl.mutateData((prev) => ({
              ...prev,
              nodes: prev.nodes.map((n) =>
                ids.has(n.id) &&
                !isNodeEffectivelyLocked(n, ctrl.layerLookup.lockedLayerIds)
                  ? { ...n, ...computeAutosizeNodeDimensions(n) }
                  : n
              ),
            }));
          }}
          onUpdateTableRows={(id, rows) =>
            ctrl.updateNodesByIds(new Set([id]), { pwTableRows: rows })
          }
          onUpdateEdge={(patch) => {
            if (selectedEdge) ctrl.updateEdgeById(selectedEdge.id, patch);
          }}
          onReorderZ={ctrl.reorderSelectedZ}
          onRotate={ctrl.rotateSelection}
          onFlip={ctrl.flipSelection}
          onAlign={ctrl.alignSelection}
          onDistribute={ctrl.distributeSelection}
          onMatchWidth={ctrl.matchSelectionWidth}
          onMatchHeight={ctrl.matchSelectionHeight}
          onGroupLogical={ctrl.groupSelectionLogical}
          onUngroupLogical={ctrl.ungroupSelectionLogical}
          onToggleLock={() => {
            const first = selectedNodes[0];
            if (!first) return;
            ctrl.updateNodesByIds(
              ctrl.selectedNodeIds,
              { pwLocked: !first.pwLocked },
              true,
              true
            );
          }}
          onUpdateDiagram={ctrl.updateDiagramSettings}
          onClearGuides={ctrl.clearManualGuides}
          onToggleTagHidden={handleToggleTagHidden}
          onSelectNode={(id) => {
            const target = ctrl.data.nodes.find((n) => n.id === id);
            if (target) search.focusNode(target);
          }}
          onOpenMetadataModal={() => setMetadataOpen(true)}
          onOpenTableEditor={() => setTableEditorOpen(true)}
          onReplaceAllText={search.handleReplaceAllText}
          onClose={() => setInspectorPanelOpen(false)}
        />
      )}
    </div>
  );
}
