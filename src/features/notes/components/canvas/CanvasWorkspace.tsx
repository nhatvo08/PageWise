"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type {
  HighlightItem,
  JsonCanvasNode,
  NoteCanvasItem,
  NoteItem,
} from "@/contracts";
import {
  createNoteApi,
  updateNoteApi,
  uploadNoteImageApi,
} from "../../api";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import { type CanvasContextMenuState } from "./CanvasContextMenu";
import { CanvasInspectorPanel } from "./CanvasInspectorPanel";
import { type KnowledgePickerMode } from "./CanvasKnowledgePickerModal";
import { CanvasPageTabs } from "./CanvasPageTabs";
import { getPresentationSlides } from "./CanvasPresentationBar";
import { CanvasShapesPanel } from "./CanvasShapesPanel";
import { CanvasStage } from "./CanvasStage";
import { CanvasStageOverlays } from "./CanvasStageOverlays";
import { CanvasTopBar } from "./CanvasTopBar";
import { CanvasWorkspaceModals } from "./CanvasWorkspaceModals";
import { computeAutosizeNodeDimensions } from "./engine/autosize";
import { isNodeEffectivelyLocked } from "./canvas-layers";
import { ensureCustomPacksHydrated } from "./shapes";
import { useCanvasController } from "./useCanvasController";
import { useCanvasSearch } from "./useCanvasSearch";
import { useCanvasWorkspaceActions } from "./useCanvasWorkspaceActions";
import { enqueueVaultWrite } from "../../hooks/useVaultAutosave";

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

  const ctrl = useCanvasController({
    canvas,
    isDeleted,
    locale,
    onCanvasUpdated,
  });

  const [pickerMode, setPickerMode] = useState<KnowledgePickerMode>(null);
  const [contextMenu, setContextMenu] = useState<CanvasContextMenuState | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [mermaidOpen, setMermaidOpen] = useState(false);
  const [metadataOpen, setMetadataOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [tableEditorOpen, setTableEditorOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  // Draw.io Studio Mode defaults: Left Shapes + Right Format Panel open; Focus Mode hides both
  const [shapesPanelOpen, setShapesPanelOpen] = useState(true);
  const [inspectorPanelOpen, setInspectorPanelOpen] = useState(true);
  const [focusMode, setFocusMode] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const [slideIdx, setSlideIdx] = useState(0);
  const prePresentPanelsRef = useRef<{
    shapes: boolean;
    inspector: boolean;
    focus: boolean;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(msg);
    toastTimerRef.current = setTimeout(() => {
      toastTimerRef.current = null;
      setToast((cur) => (cur === msg ? null : cur));
    }, 2800);
  }, []);

  useEffect(() => {
    ensureCustomPacksHydrated();
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const noteMap = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes]);
  const highlightMap = useMemo(
    () => new Map(highlights.map((h) => [h.id, h])),
    [highlights]
  );

  const selectedNodes = useMemo(
    () => ctrl.data.nodes.filter((n) => ctrl.selectedNodeIds.has(n.id)),
    [ctrl.data.nodes, ctrl.selectedNodeIds]
  );
  const selectedEdge = useMemo(
    () => ctrl.data.edges.find((e) => e.id === ctrl.selectedEdgeId) ?? null,
    [ctrl.data.edges, ctrl.selectedEdgeId]
  );

  const search = useCanvasSearch({ ctrl, noteMap });

  const handleUploadImageFile = useCallback(
    async (file: File, pos?: { x: number; y: number }) => {
      showToast(t("uploadingImage"));
      try {
        const asset = await uploadNoteImageApi(file);
        ctrl.addImageNodeAt(asset.url, asset.fileName, pos);
      } catch {
        showToast(t("imageUploadFailed"));
      }
    },
    [ctrl, showToast, t]
  );

  const handleSaveLinkedNote = useCallback(
    async (noteId: string, content: string) => {
      try {
        await enqueueVaultWrite("note:" + noteId, async () => {
          const { note } = await updateNoteApi(noteId, { content });
          onNoteUpdated?.(note);
        });
      } catch {
        showToast(t("canvasNoteSaveFailed"));
      }
    },
    [onNoteUpdated, showToast, t]
  );

  const handleConvertTextToNote = useCallback(
    async (node: JsonCanvasNode) => {
      const text = (node.text || "").trim();
      const firstLine = text
        .split(/\r?\n/)
        .map((l) => l.replace(/^#+\s*/, "").trim())
        .find(Boolean);
      const noteTitle = firstLine
        ? firstLine.slice(0, 80)
        : locale === "vi"
          ? "Ghi chú từ Canvas"
          : "Canvas Note";
      try {
        const { note } = await createNoteApi({
          title: noteTitle,
          content: text,
          folderId: canvas.folderId ?? null,
        });
        onNoteCreated?.(note);
        ctrl.updateNodesByIds(new Set([node.id]), {
          type: "file",
          file: `${note.title}.md`,
          pwNoteId: note.id,
          text: undefined,
        });
        showToast(t("savedToNote"));
      } catch {
        showToast(locale === "vi" ? "Không thể lưu ghi chú" : "Failed to save note");
      }
    },
    [canvas.folderId, ctrl, locale, onNoteCreated, showToast, t]
  );

  const handleOpenNoteById = useCallback(
    (noteId: string) => {
      const found = noteMap.get(noteId);
      if (found) onOpenNote(found);
      else showToast(locale === "vi" ? "Ghi chú liên kết không còn tồn tại" : "Linked note not found");
    },
    [noteMap, onOpenNote, showToast, locale]
  );

  const handleOpenNoteByTitle = useCallback(
    (titleText: string) => {
      const lower = titleText.trim().toLowerCase();
      const found = notes.find((n) => n.title.trim().toLowerCase() === lower);
      if (found) onOpenNote(found);
    },
    [notes, onOpenNote]
  );

  const handleToggleFocusMode = useCallback(() => {
    setFocusMode((prev) => {
      const next = !prev;
      setShapesPanelOpen(!next);
      setInspectorPanelOpen(!next);
      return next;
    });
  }, []);

  const handleStartPresentation = useCallback(() => {
    const slides = getPresentationSlides(ctrl.data.nodes);
    if (slides.length === 0) {
      showToast(
        locale === "vi"
          ? "Canvas chưa có nội dung để trình chiếu"
          : "Canvas has no content to present"
      );
      return;
    }
    prePresentPanelsRef.current = {
      shapes: shapesPanelOpen,
      inspector: inspectorPanelOpen,
      focus: focusMode,
    };
    setFocusMode(true);
    setShapesPanelOpen(false);
    setInspectorPanelOpen(false);
    setPresenting(true);
    setSlideIdx(0);
    setTimeout(() => ctrl.fitView([slides[0]]), 40);
  }, [ctrl, focusMode, inspectorPanelOpen, locale, shapesPanelOpen, showToast]);

  const handleExitPresentation = useCallback(() => {
    setPresenting(false);
    const saved = prePresentPanelsRef.current;
    prePresentPanelsRef.current = null;
    if (saved) {
      setFocusMode(saved.focus);
      setShapesPanelOpen(saved.shapes);
      setInspectorPanelOpen(saved.inspector);
    } else {
      setFocusMode(false);
      setShapesPanelOpen(true);
      setInspectorPanelOpen(true);
    }
  }, []);

  const handleEscape = useCallback(() => {
    setContextMenu(null);
    setAiOpen(false);
    setPickerMode(null);
    setMermaidOpen(false);
    setMetadataOpen(false);
    setTableEditorOpen(false);
    setCommandOpen(false);
    setShortcutsOpen(false);
    search.setSearchOpen(false);
  }, [search]);

  const actions = useCanvasWorkspaceActions({
    shortcutsEnabled,
    ctrl,
    folderId: canvas.folderId ?? null,
    locale,
    noteMap,
    t,
    showToast,
    onNoteCreated,
    onUploadImageFile: handleUploadImageFile,
    onToggleSearch: () => search.setSearchOpen((v) => !v),
    onToggleFocusMode: handleToggleFocusMode,
    onOpenCommandBar: () => setCommandOpen((v) => !v),
    onOpenMetadataModal: () => setMetadataOpen(true),
    onEscape: handleEscape,
    presenting,
  });

  const handleToggleTagHidden = useCallback(
    (tag: string) => {
      ctrl.mutateData((prev) => {
        const cur = new Set(prev.pwHiddenTags ?? []);
        if (cur.has(tag)) cur.delete(tag);
        else cur.add(tag);
        return { ...prev, pwHiddenTags: Array.from(cur) };
      });
    },
    [ctrl]
  );

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden">
      {/* Studio Top Bar */}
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
            showToast(locale === "vi" ? "Đã chép kiểu (Style)" : "Style copied");
          }
        }}
        onPasteStyle={() => {
          if (ctrl.pasteCopiedStyle()) {
            ctrl.clearCopiedStyle();
            showToast(locale === "vi" ? "Đã áp dụng kiểu" : "Style pasted");
          }
        }}
        onAddText={() => ctrl.addTextNodeAt()}
        onAddGroup={() => ctrl.addGroupNodeAt()}
        onAddTable={() => {
          ctrl.addTableNodeAt();
          setTableEditorOpen(true);
        }}
        onOpenNotePicker={() => setPickerMode("note")}
        onOpenDocPicker={() => setPickerMode("doc")}
        onOpenHighlightPicker={() => setPickerMode("highlight")}
        onOpenLinkPicker={() => setPickerMode("link")}
        onUploadImage={(f) => void handleUploadImageFile(f)}
        onOpenMermaid={() => setMermaidOpen(true)}
        onOpenAi={() => setAiOpen((v) => !v)}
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
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />

      {/* Main Docked Studio Body */}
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

      {/* Bottom Docked Page Tabs + Status Bar */}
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
        contextMenu={contextMenu}
        pickerMode={pickerMode}
        mermaidOpen={mermaidOpen}
        metadataOpen={metadataOpen}
        tableEditorOpen={tableEditorOpen}
        commandOpen={commandOpen}
        shortcutsOpen={shortcutsOpen}
        onCloseContextMenu={() => setContextMenu(null)}
        onClosePicker={() => setPickerMode(null)}
        onCloseMermaid={() => setMermaidOpen(false)}
        onOpenMermaid={() => setMermaidOpen(true)}
        onCloseMetadata={() => setMetadataOpen(false)}
        onOpenMetadata={() => setMetadataOpen(true)}
        onCloseTableEditor={() => setTableEditorOpen(false)}
        onOpenTableEditor={() => setTableEditorOpen(true)}
        onCloseCommand={() => setCommandOpen(false)}
        onCloseShortcuts={() => setShortcutsOpen(false)}
        onOpenAi={() => setAiOpen(true)}
        onOpenSearch={() => search.setSearchOpen(true)}
        onStartPresentation={handleStartPresentation}
        onToggleFocusMode={handleToggleFocusMode}
        onConvertTextToNote={(n) => void handleConvertTextToNote(n)}
      />
    </div>
  );
}
