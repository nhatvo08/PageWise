"use client";

import type { HighlightItem, JsonCanvasNode, NoteItem } from "@/contracts";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import { CanvasCommandBar } from "./CanvasCommandBar";
import {
  CanvasContextMenu,
  type CanvasContextMenuState,
} from "./CanvasContextMenu";
import {
  CanvasKnowledgePickerModal,
  type KnowledgePickerMode,
} from "./CanvasKnowledgePickerModal";
import { CanvasMermaidModal } from "./CanvasMermaidModal";
import { CanvasMetadataModal } from "./CanvasMetadataModal";
import { CanvasShortcutsModal } from "./CanvasShortcutsModal";
import { CanvasTableEditor } from "./CanvasTableEditor";
import { computeAutosizeNodeDimensions } from "./engine/autosize";
import type { CanvasController } from "./useCanvasController";
import type { useCanvasWorkspaceActions } from "./useCanvasWorkspaceActions";

interface CanvasWorkspaceModalsProps {
  ctrl: CanvasController;
  actions: ReturnType<typeof useCanvasWorkspaceActions>;
  notes: NoteItem[];
  documents: VaultDocSummary[];
  highlights: HighlightItem[];
  selectedNodes: JsonCanvasNode[];
  contextMenu: CanvasContextMenuState | null;
  pickerMode: KnowledgePickerMode;
  mermaidOpen: boolean;
  metadataOpen: boolean;
  tableEditorOpen: boolean;
  commandOpen: boolean;
  shortcutsOpen: boolean;
  onCloseContextMenu: () => void;
  onClosePicker: () => void;
  onCloseMermaid: () => void;
  onOpenMermaid: () => void;
  onCloseMetadata: () => void;
  onOpenMetadata: () => void;
  onCloseTableEditor: () => void;
  onOpenTableEditor: () => void;
  onCloseCommand: () => void;
  onCloseShortcuts: () => void;
  onOpenAi: () => void;
  onOpenSearch: () => void;
  onStartPresentation: () => void;
  onToggleFocusMode: () => void;
  onConvertTextToNote: (node: JsonCanvasNode) => void;
}

export function CanvasWorkspaceModals({
  ctrl,
  actions,
  notes,
  documents,
  highlights,
  selectedNodes,
  contextMenu,
  pickerMode,
  mermaidOpen,
  metadataOpen,
  tableEditorOpen,
  commandOpen,
  shortcutsOpen,
  onCloseContextMenu,
  onClosePicker,
  onCloseMermaid,
  onOpenMermaid,
  onCloseMetadata,
  onOpenMetadata,
  onCloseTableEditor,
  onOpenTableEditor,
  onCloseCommand,
  onCloseShortcuts,
  onOpenAi,
  onOpenSearch,
  onStartPresentation,
  onToggleFocusMode,
  onConvertTextToNote,
}: CanvasWorkspaceModalsProps) {
  return (
    <>
      <CanvasContextMenu
        menu={contextMenu}
        selectedCount={selectedNodes.length}
        boardSize={ctrl.boardSize}
        onClose={onCloseContextMenu}
        onAddTextAt={(p) => ctrl.addTextNodeAt(p)}
        onAddGroupAt={(p) => ctrl.addGroupNodeAt(p)}
        onAddTableAt={(p) => {
          ctrl.addTableNodeAt(p);
          onOpenTableEditor();
        }}
        onPaste={() => ctrl.pasteInternalClipboard(28)}
        onSelectAll={ctrl.selectAllNodes}
        onFitView={() => ctrl.fitView()}
        onResetZoom={ctrl.resetZoom100}
        onAutoLayoutGrid={() => ctrl.applyAutoLayout("grid")}
        onEditNode={(nodeId) => ctrl.setEditingNodeId(nodeId)}
        onEditMetadata={onOpenMetadata}
        onEditTable={onOpenTableEditor}
        onAutosizeNode={(node) => {
          const nextSize = computeAutosizeNodeDimensions(node);
          ctrl.updateNodesByIds(new Set([node.id]), nextSize, true);
        }}
        onConvertTextToNote={onConvertTextToNote}
        onCopy={() => ctrl.copySelection()}
        onCut={() => ctrl.cutSelection()}
        onCopyStyle={() => ctrl.copySelectedStyle()}
        onPasteStyle={() => ctrl.pasteCopiedStyle()}
        hasCopiedStyle={Boolean(ctrl.copiedStyle)}
        onDuplicate={ctrl.duplicateSelection}
        onGroupSelection={ctrl.groupSelection}
        onGroupLogical={ctrl.groupSelectionLogical}
        onUngroupLogical={ctrl.ungroupSelectionLogical}
        hasLogicalGroup={selectedNodes.some((n) => Boolean(n.pwGroupId))}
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
        onReorderZ={(dir) => ctrl.reorderSelectedZ(dir)}
        onOpenAi={onOpenAi}
        onEditEdgeLabel={(id) => ctrl.setEditingEdgeId(id)}
        onUpdateEdge={(id, patch) => ctrl.updateEdgeById(id, patch)}
        onReverseEdge={(edge) => {
          ctrl.updateEdgeById(edge.id, {
            fromNode: edge.toNode,
            toNode: edge.fromNode,
            fromSide: edge.toSide,
            toSide: edge.fromSide,
            fromEnd: edge.toEnd,
            toEnd: edge.fromEnd,
            pwFromPort: edge.pwToPort,
            pwToPort: edge.pwFromPort,
            pwFloatingFrom: edge.pwFloatingTo,
            pwFloatingTo: edge.pwFloatingFrom,
            pwFromArrow: edge.pwToArrow,
            pwToArrow: edge.pwFromArrow,
            pwWaypoints: edge.pwWaypoints
              ? [...edge.pwWaypoints].reverse()
              : undefined,
          });
        }}
        onDelete={ctrl.deleteSelection}
      />

      <CanvasKnowledgePickerModal
        mode={pickerMode}
        notes={notes}
        documents={documents}
        highlights={highlights}
        onPickNote={(n) => ctrl.addNoteNodeAt(n)}
        onPickDoc={(d) => ctrl.addDocNodeAt(d)}
        onPickHighlight={(h) => ctrl.addHighlightNodeAt(h)}
        onAddLink={(url) => ctrl.addLinkNodeAt(url)}
        onClose={onClosePicker}
      />

      <CanvasMermaidModal
        open={mermaidOpen}
        data={ctrl.data}
        onImportCanvas={actions.handleImportMermaid}
        onSaveMermaidToNote={(code) => void actions.handleSaveMermaidToNote(code)}
        onClose={onCloseMermaid}
      />

      <CanvasMetadataModal
        open={metadataOpen}
        node={selectedNodes.length === 1 ? selectedNodes[0] : null}
        pages={ctrl.pages}
        notes={notes}
        onSave={(nodeId, patch) =>
          ctrl.updateNodesByIds(new Set([nodeId]), patch)
        }
        onClose={onCloseMetadata}
      />

      <CanvasTableEditor
        open={tableEditorOpen}
        node={selectedNodes.length === 1 ? selectedNodes[0] : null}
        onSave={(nodeId, tableData, suggestedSize) =>
          ctrl.updateNodesByIds(new Set([nodeId]), {
            pwTableData: tableData,
            ...(suggestedSize ?? {}),
          })
        }
        onClose={onCloseTableEditor}
      />

      <CanvasCommandBar
        open={commandOpen}
        onInsertShape={(s) => ctrl.addShapeNodeAt(s)}
        onInsertText={() => ctrl.addTextNodeAt()}
        onInsertGroup={() => ctrl.addGroupNodeAt()}
        onInsertTable={() => {
          ctrl.addTableNodeAt();
          onOpenTableEditor();
        }}
        onApplyTemplate={ctrl.applyTemplate}
        onAutoLayout={ctrl.applyAutoLayout}
        onOpenMermaid={onOpenMermaid}
        onOpenMetadata={onOpenMetadata}
        onOpenSearch={onOpenSearch}
        onOpenAi={onOpenAi}
        onStartPresentation={onStartPresentation}
        onFitView={() => ctrl.fitView()}
        onResetZoom={ctrl.resetZoom100}
        onToggleFocusMode={onToggleFocusMode}
        onAddPage={ctrl.addPage}
        onToggleMinimap={() =>
          ctrl.updatePrefs({ showMinimap: !ctrl.prefs.showMinimap })
        }
        onUndo={ctrl.handleUndo}
        onRedo={ctrl.handleRedo}
        onExportHtml={actions.handleExportHtmlViewer}
        onExportSvg={actions.handleExportSvg}
        onExportPng={() => void actions.handleExportPng()}
        onExportPdf={actions.handleExportPdf}
        onExportDrawio={actions.handleExportDrawio}
        onExportJson={actions.handleExportJson}
        onExportMarkdown={actions.handleExportMarkdown}
        onToggleRulers={() =>
          ctrl.updateDiagramSettings({
            showRulers: !ctrl.data.pwDiagram?.showRulers,
          })
        }
        onTogglePageView={() =>
          ctrl.updateDiagramSettings({
            pageView: !ctrl.data.pwDiagram?.pageView,
          })
        }
        onToggleAdaptiveColors={() =>
          ctrl.updateDiagramSettings({
            adaptiveColors: !(
              ctrl.data.pwDiagram?.adaptiveColors ?? ctrl.data.pwAdaptiveColors
            ),
          })
        }
        onClose={onCloseCommand}
      />

      <CanvasShortcutsModal open={shortcutsOpen} onClose={onCloseShortcuts} />
    </>
  );
}
