"use client";

import { useMemo } from "react";
import type { JsonCanvasNode, NoteItem } from "@/contracts";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import { getCollapsedHiddenNodeIds } from "./engine/container";
import { isHiddenByTags } from "./engine/tags";
import { isNodeEffectivelyVisible } from "./canvas-layers";
import { CanvasAiPopover } from "./CanvasAiPopover";
import { CanvasMinimap } from "./CanvasMinimap";
import { CanvasPresentationBar } from "./CanvasPresentationBar";
import { CanvasSearchBar } from "./CanvasSearchBar";
import type { CanvasController } from "./useCanvasController";
import type { useCanvasWorkspaceActions } from "./useCanvasWorkspaceActions";

interface CanvasStageOverlaysProps {
  ctrl: CanvasController;
  actions: ReturnType<typeof useCanvasWorkspaceActions>;
  selectedNodes: JsonCanvasNode[];
  noteMap: Map<string, NoteItem>;
  documents: VaultDocSummary[];
  searchOpen: boolean;
  searchQuery: string;
  searchMatchCount: number;
  safeSearchIdx: number;
  aiOpen: boolean;
  presenting: boolean;
  slideIdx: number;
  toast: string | null;
  onSearchQueryChange: (q: string) => void;
  onSearchNext: () => void;
  onSearchPrev: () => void;
  onCloseSearch: () => void;
  onCloseAi: () => void;
  onChangeSlide: (nextIdx: number, node: JsonCanvasNode) => void;
  onExitPresentation: () => void;
}

export function CanvasStageOverlays({
  ctrl,
  actions,
  selectedNodes,
  noteMap,
  documents,
  searchOpen,
  searchQuery,
  searchMatchCount,
  safeSearchIdx,
  aiOpen,
  presenting,
  slideIdx,
  toast,
  onSearchQueryChange,
  onSearchNext,
  onSearchPrev,
  onCloseSearch,
  onCloseAi,
  onChangeSlide,
  onExitPresentation,
}: CanvasStageOverlaysProps) {
  const minimapNodes = useMemo(() => {
    const collapsed = getCollapsedHiddenNodeIds(ctrl.data.nodes);
    const hiddenTags = new Set(ctrl.data.pwHiddenTags ?? []);
    return ctrl.data.nodes.filter(
      (n) =>
        isNodeEffectivelyVisible(n, ctrl.layerLookup.hiddenLayerIds) &&
        !collapsed.has(n.id) &&
        !isHiddenByTags(n, hiddenTags)
    );
  }, [ctrl.data.nodes, ctrl.data.pwHiddenTags, ctrl.layerLookup.hiddenLayerIds]);

  return (
    <>
      {searchOpen && (
        <CanvasSearchBar
          open={searchOpen}
          query={searchQuery}
          matchCount={searchMatchCount}
          activeIndex={safeSearchIdx}
          onQueryChange={onSearchQueryChange}
          onNext={onSearchNext}
          onPrev={onSearchPrev}
          onClose={onCloseSearch}
        />
      )}

      {ctrl.prefs.showMinimap && minimapNodes.length > 0 && (
        <CanvasMinimap
          nodes={minimapNodes}
          selectedNodeIds={ctrl.selectedNodeIds}
          cam={ctrl.cam}
          viewport={ctrl.boardSize}
          onNavigateWorld={(wx, wy) => ctrl.panToWorld(wx, wy)}
        />
      )}

      <CanvasAiPopover
        open={aiOpen}
        canvasTitle={ctrl.title}
        selectedNodes={selectedNodes}
        noteMap={noteMap}
        documents={documents}
        onClose={onCloseAi}
        onSynthesizeResult={actions.handleAiSynthesizeResult}
        onExpandResult={actions.handleAiExpandResult}
        onDiagramResult={actions.handleAiDiagramResult}
      />

      <CanvasPresentationBar
        active={presenting}
        nodes={ctrl.data.nodes}
        slideIndex={slideIdx}
        onChangeSlide={onChangeSlide}
        onExit={onExitPresentation}
      />

      {toast && (
        <div
          className="pointer-events-none absolute left-1/2 top-4 z-50 -translate-x-1/2 rounded-xl border px-3.5 py-1.5 text-xs font-medium shadow-lg"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        >
          {toast}
        </div>
      )}
    </>
  );
}
