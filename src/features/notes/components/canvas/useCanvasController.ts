import { useEffect } from "react";
import type { NoteCanvasItem } from "@/contracts";
import { DEFAULT_LAYER_ID } from "./canvas-layers";
import type { CanvasToolMode } from "./canvas-prefs";
import { useCanvasActions } from "./useCanvasActions";
import {
  useCanvasCoreState,
  useCanvasHistoryAndMutation,
  useCanvasSelectionAndReset,
} from "./useCanvasControllerHelpers";
import { useCanvasNodeCreators } from "./useCanvasNodeCreators";
import { useCanvasPagesAndLayers } from "./useCanvasPagesAndLayers";
import { useCanvasPersistence } from "./useCanvasPersistence";
import { useCanvasZoom } from "./useCanvasZoom";

interface UseCanvasControllerOptions {
  canvas: NoteCanvasItem;
  isDeleted: boolean;
  locale: "vi" | "en";
  onCanvasUpdated: (canvas: NoteCanvasItem) => void;
}

export function useCanvasController({
  canvas,
  isDeleted,
  locale,
  onCanvasUpdated,
}: UseCanvasControllerOptions) {
  const core = useCanvasCoreState(canvas);
  const {
    title, setTitle, rawData, setRawData, data, activeShape, setActiveShape,
    cam, setCam, camRef, prefs, updatePrefs, toolMode, setToolMode,
    spacePanning, setSpacePanning, selectedNodeIds, setSelectedNodeIds,
    selectedEdgeId, setSelectedEdgeId, editingNodeId, setEditingNodeId,
    editingEdgeId, setEditingEdgeId, boardSize, setBoardSize,
    activeLayerId, setActiveLayerId, rawLatestRef, titleRef, latestRef,
  } = core;

  const { saveState, persist, triggerSave } = useCanvasPersistence({
    canvas,
    isDeleted,
    onCanvasUpdated,
    rawLatestRef,
    titleRef,
    onExternalSync: (nextTitle, nextRaw) => {
      setTitle(nextTitle);
      setRawData(nextRaw);
    },
  });

  const {
    historyPastRef, historyFutureRef, historyMeta, syncHistoryMeta,
    pushHistorySnapshot, mutateRawData, mutateData, handleTitleChange,
    handleUndo, handleRedo,
  } = useCanvasHistoryAndMutation({
    rawLatestRef, titleRef, latestRef, setTitle, setRawData,
    setSelectedNodeIds, setSelectedEdgeId, setEditingNodeId, setEditingEdgeId,
    triggerSave,
  });

  const {
    getViewportCenter, fitView, zoomAroundScreenPoint, zoomByStep, resetZoom100, panToWorld,
  } = useCanvasZoom({ setCam, camRef, boardSize, latestRef });

  const pagesAndLayers = useCanvasPagesAndLayers({
    rawData, data, locale, activeLayerId, selectedNodeIds, camRef, setCam,
    setActiveLayerId, setSelectedNodeIds, setSelectedEdgeId, setEditingNodeId,
    setEditingEdgeId, mutateRawData, mutateData,
  });

  useEffect(() => {
    if (!pagesAndLayers.layerLookup.layerById.has(activeLayerId)) {
      setActiveLayerId(pagesAndLayers.layers[0]?.id ?? DEFAULT_LAYER_ID);
    }
  }, [activeLayerId, pagesAndLayers.layerLookup, pagesAndLayers.layers, setActiveLayerId]);

  const creators = useCanvasNodeCreators({
    locale,
    activeLayerId,
    defaultEdgeStyle: data.pwDiagram?.defaultEdgeStyle,
    getViewportCenter,
    mutateData,
    setSelectedNodeIds,
    setSelectedEdgeId,
    setEditingNodeId,
  });

  const actions = useCanvasActions({
    locale,
    activeLayerId,
    lockedLayerIds: pagesAndLayers.layerLookup.lockedLayerIds,
    selectedNodeIds,
    selectedEdgeId,
    latestRef,
    mutateData,
    setSelectedNodeIds,
    setSelectedEdgeId,
    setEditingNodeId,
    setEditingEdgeId,
    getViewportCenter,
    fitView,
  });

  const { selectSingleNode, clearSelection, selectAllNodes } =
    useCanvasSelectionAndReset({
      canvasId: canvas.id,
      canvasData: canvas.data,
      locale,
      latestRef,
      historyPastRef,
      historyFutureRef,
      hiddenLayerIds: pagesAndLayers.layerLookup.hiddenLayerIds,
      syncHistoryMeta,
      clearCopiedStyle: actions.clearCopiedStyle,
      setSelectedNodeIds,
      setSelectedEdgeId,
      setEditingNodeId,
      setEditingEdgeId,
      setToolMode,
      setActiveLayerId,
      setCam,
    });

  const effectiveToolMode: CanvasToolMode = spacePanning ? "pan" : toolMode;

  return {
    title, data, rawData, activeShape, setActiveShape, cam, setCam, camRef,
    prefs, updatePrefs, toolMode, effectiveToolMode, setToolMode, spacePanning, setSpacePanning,
    selectedNodeIds, setSelectedNodeIds, selectedEdgeId, setSelectedEdgeId,
    editingNodeId, setEditingNodeId, editingEdgeId, setEditingEdgeId,
    saveState, persist, boardSize, setBoardSize, historyMeta, latestRef, rawLatestRef,
    activeLayerId, setActiveLayerId, pushHistorySnapshot, mutateData, mutateRawData,
    handleTitleChange, handleUndo, handleRedo,
    zoomAroundScreenPoint, zoomByStep, resetZoom100, fitView, panToWorld, getViewportCenter,
    selectSingleNode, clearSelection, selectAllNodes,
    ...actions,
    ...creators,
    ...pagesAndLayers,
  };
}

export type CanvasController = ReturnType<typeof useCanvasController>;
