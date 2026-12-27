"use client";

import { useCallback, useMemo, useRef } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type { HighlightItem, NoteCanvasItem, NoteItem } from "@/contracts";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import { CanvasPageTabs } from "./CanvasPageTabs";
import { CanvasTopBar } from "./CanvasTopBar";
import { CanvasWorkspaceModals } from "./CanvasWorkspaceModals";
import { useCanvasController } from "./useCanvasController";
import { useCanvasSearch } from "./useCanvasSearch";
import { useCanvasWorkspaceActions } from "./useCanvasWorkspaceActions";
import { CanvasPanes } from "./CanvasPanes";
import {
  useCanvasNoteBridge,
  useCanvasStudioPanels,
  useCanvasWorkspaceUiState,
} from "./CanvasWorkspaceHelpers";

interface CanvasWorkspaceProps {
  shortcutsEnabled?: boolean;
  canvas: NoteCanvasItem;
  notes: NoteItem[];
  documents: VaultDocSummary[];
  highlights?: HighlightItem[];
  isDeleted?: boolean;
  onCanvasUpdated: (canvas: NoteCanvasItem) => void;
  onNoteUpdated?: (note: NoteItem) => void;
  onNoteCreated?: (note: NoteItem) => void;
  onOpenNote: (note: NoteItem) => void;
  onOpenDocument: (docId: string, unitIndex?: number) => void;
}

export function CanvasWorkspace({
  shortcutsEnabled = true,
  canvas,
  notes,
  documents,
  highlights = [],
  isDeleted = false,
  onCanvasUpdated,
  onNoteUpdated,
  onNoteCreated,
  onOpenNote,
  onOpenDocument,
}: CanvasWorkspaceProps) {
  const { t, locale } = useApp();
  const boardRef = useRef<HTMLDivElement | null>(null);
  const ctrl = useCanvasController({ canvas, isDeleted, locale, onCanvasUpdated });

  const noteMap = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes]);
  const highlightMap = useMemo(() => new Map(highlights.map((h) => [h.id, h])), [highlights]);
  const selectedNodes = useMemo(
    () => ctrl.data.nodes.filter((n) => ctrl.selectedNodeIds.has(n.id)),
    [ctrl.data.nodes, ctrl.selectedNodeIds]
  );
  const selectedEdge = useMemo(
    () => ctrl.data.edges.find((e) => e.id === ctrl.selectedEdgeId) ?? null,
    [ctrl.data.edges, ctrl.selectedEdgeId]
  );

  const search = useCanvasSearch({ ctrl, noteMap });
  const closeSearch = useCallback(() => search.setSearchOpen(false), [search]);
  const ui = useCanvasWorkspaceUiState(closeSearch);

  const {
    handleUploadImageFile,
    handleSaveLinkedNote,
    handleConvertTextToNote,
    handleOpenNoteById,
    handleOpenNoteByTitle,
    handleToggleTagHidden,
  } = useCanvasNoteBridge({
    ctrl,
    folderId: canvas.folderId ?? null,
    notes,
    noteMap,
    locale,
    t,
    showToast: ui.showToast,
    onNoteUpdated,
    onNoteCreated,
    onOpenNote,
  });

  const {
    shapesPanelOpen,
    setShapesPanelOpen,
    inspectorPanelOpen,
    setInspectorPanelOpen,
    focusMode,
    presenting,
    slideIdx,
    setSlideIdx,
    handleToggleFocusMode,
    handleStartPresentation,
    handleExitPresentation,
  } = useCanvasStudioPanels({ ctrl, locale, showToast: ui.showToast });

  const actions = useCanvasWorkspaceActions({
    shortcutsEnabled,
    ctrl,
    folderId: canvas.folderId ?? null,
    locale,
    noteMap,
    t,
    showToast: ui.showToast,
    onNoteCreated,
    onUploadImageFile: handleUploadImageFile,
    onToggleSearch: () => search.setSearchOpen((v) => !v),
    onToggleFocusMode: handleToggleFocusMode,
    onOpenCommandBar: () => ui.setCommandOpen((v) => !v),
    onOpenMetadataModal: () => ui.setMetadataOpen(true),
    onEscape: ui.handleEscape,
    presenting,
  });

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden">
      <CanvasTopBar
        title={ctrl.title}
        saveState={ctrl.saveState}
        canUndo={ctrl.historyMeta.canUndo}
        canRedo={ctrl.historyMeta.canRedo}
        searchOpen={search.searchOpen}
        toolMode={ctrl.toolMode}
        shapesOpen={shapesPanelOpen}
        inspectorOpen={inspectorPanelOpen}
        focusMode={focusMode}
        hasSelection={selectedNodes.length > 0}
        hasCopiedStyle={Boolean(ctrl.copiedStyle)}
        onTitleChange={ctrl.handleTitleChange}
        onRetrySave={() => void ctrl.persist()}
        onUndo={ctrl.handleUndo}
        onRedo={ctrl.handleRedo}
        onSetToolMode={ctrl.setToolMode}
        onToggleShapes={() => setShapesPanelOpen((v) => !v)}
        onToggleInspector={() => setInspectorPanelOpen((v) => !v)}
        onToggleFocusMode={handleToggleFocusMode}
        onToggleSearch={() => search.setSearchOpen((v) => !v)}
        onCopyStyle={() => {
          if (ctrl.copySelectedStyle()) {
            ui.showToast(locale === "vi" ? "Đã chép kiểu (Style)" : "Style copied");
          }
        }}
        onPasteStyle={() => {
          if (ctrl.pasteCopiedStyle()) {
            ctrl.clearCopiedStyle();
            ui.showToast(locale === "vi" ? "Đã áp dụng kiểu" : "Style pasted");
          }
        }}
        onAddText={() => ctrl.addTextNodeAt()}
        onAddGroup={() => ctrl.addGroupNodeAt()}
        onAddTable={() => {
          ctrl.addTableNodeAt();
          ui.setTableEditorOpen(true);
        }}
        onOpenNotePicker={() => ui.setPickerMode("note")}
        onOpenDocPicker={() => ui.setPickerMode("doc")}
        onOpenHighlightPicker={() => ui.setPickerMode("highlight")}
        onOpenLinkPicker={() => ui.setPickerMode("link")}
        onUploadImage={(f) => void handleUploadImageFile(f)}
        onOpenMermaid={() => ui.setMermaidOpen(true)}
        onOpenAi={() => ui.setAiOpen((v) => !v)}
        onStartPresentation={handleStartPresentation}
        onAutoLayout={ctrl.applyAutoLayout}
        onApplyTemplate={ctrl.applyTemplate}
        onExportJson={actions.handleExportJson}
        onExportMarkdown={actions.handleExportMarkdown}
        onExportToVaultNote={() => void actions.handleExportToVaultNote()}
        onExportSvg={actions.handleExportSvg}
        onExportHtml={actions.handleExportHtmlViewer}
        onExportPng={() => void actions.handleExportPng()}
        onExportPdf={actions.handleExportPdf}
        onExportDrawio={actions.handleExportDrawio}
        onImportFile={(f) => void actions.handleImportFile(f)}
        onOpenShortcuts={() => ui.setShortcutsOpen(true)}
      />

      <CanvasPanes
        {...{
          contextMenu: ui.contextMenu, setContextMenu: ui.setContextMenu,
          shapesPanelOpen, ctrl, selectedNodes, setShapesPanelOpen,
          boardRef, noteMap, documents, highlightMap, search,
          handleSaveLinkedNote, handleUploadImageFile, onOpenNote,
          handleOpenNoteById, handleOpenNoteByTitle,
          setTableEditorOpen: ui.setTableEditorOpen, onOpenDocument,
          actions, aiOpen: ui.aiOpen, presenting, slideIdx, toast: ui.toast,
          setAiOpen: ui.setAiOpen, setSlideIdx, handleExitPresentation,
          inspectorPanelOpen, selectedEdge, handleToggleTagHidden,
          setMetadataOpen: ui.setMetadataOpen, setInspectorPanelOpen,
        }}
      />

      <CanvasPageTabs
        pages={ctrl.pages}
        activePageId={ctrl.activePageId}
        zoom={ctrl.cam.zoom}
        selectedCount={selectedNodes.length}
        totalNodes={ctrl.data.nodes.length}
        totalEdges={ctrl.data.edges.length}
        showMinimap={ctrl.prefs.showMinimap}
        onSelectPage={ctrl.selectPage}
        onAddPage={ctrl.addPage}
        onRenamePage={ctrl.renamePage}
        onDuplicatePage={ctrl.duplicatePage}
        onDeletePage={ctrl.deletePage}
        onReorderPage={ctrl.reorderPage}
        onZoomIn={() => ctrl.zoomByStep(1.18)}
        onZoomOut={() => ctrl.zoomByStep(0.85)}
        onResetZoom={ctrl.resetZoom100}
        onFitView={() => ctrl.fitView()}
        onToggleMinimap={() =>
          ctrl.updatePrefs({ showMinimap: !ctrl.prefs.showMinimap })
        }
      />

      <CanvasWorkspaceModals
        ctrl={ctrl}
        actions={actions}
        notes={notes}
        documents={documents}
        highlights={highlights}
        selectedNodes={selectedNodes}
        contextMenu={ui.contextMenu}
        pickerMode={ui.pickerMode}
        mermaidOpen={ui.mermaidOpen}
        metadataOpen={ui.metadataOpen}
        tableEditorOpen={ui.tableEditorOpen}
        commandOpen={ui.commandOpen}
        shortcutsOpen={ui.shortcutsOpen}
        onCloseContextMenu={() => ui.setContextMenu(null)}
        onClosePicker={() => ui.setPickerMode(null)}
        onCloseMermaid={() => ui.setMermaidOpen(false)}
        onOpenMermaid={() => ui.setMermaidOpen(true)}
        onCloseMetadata={() => ui.setMetadataOpen(false)}
        onOpenMetadata={() => ui.setMetadataOpen(true)}
        onCloseTableEditor={() => ui.setTableEditorOpen(false)}
        onOpenTableEditor={() => ui.setTableEditorOpen(true)}
        onCloseCommand={() => ui.setCommandOpen(false)}
        onCloseShortcuts={() => ui.setShortcutsOpen(false)}
        onOpenAi={() => ui.setAiOpen(true)}
        onOpenSearch={() => search.setSearchOpen(true)}
        onStartPresentation={handleStartPresentation}
        onToggleFocusMode={handleToggleFocusMode}
        onConvertTextToNote={(n) => void handleConvertTextToNote(n)}
      />
    </div>
  );
}
