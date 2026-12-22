"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  CanvasShapeType,
  JsonCanvasData,
  JsonCanvasNode,
  NoteCanvasItem,
} from "@/contracts";
import {
  CANVAS_MAX_ZOOM,
  CANVAS_MIN_ZOOM,
  computeNodesBounds,
  type CanvasCamera,
} from "./canvas-geometry";
import { pushBoundedHistory, type HistoryEntry } from "./canvas-history";
import { DEFAULT_LAYER_ID, getCanvasLayers } from "./canvas-layers";
import { getActivePageView, updateActivePageData } from "./canvas-pages";
import { getCollapsedHiddenNodeIds } from "./engine/container";
import { isHiddenByTags } from "./engine/tags";
import {
  loadCanvasPreferences,
  loadSavedCamera,
  saveCameraForCanvas,
  saveCanvasPreferences,
  type CanvasPreferences,
  type CanvasToolMode,
} from "./canvas-prefs";
import { useCanvasActions } from "./useCanvasActions";
import { useCanvasNodeCreators } from "./useCanvasNodeCreators";
import { useCanvasPagesAndLayers } from "./useCanvasPagesAndLayers";
import { useCanvasPersistence } from "./useCanvasPersistence";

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
  const [title, setTitle] = useState(canvas.title);
  const [rawData, setRawData] = useState<JsonCanvasData>(canvas.data);
  const data = useMemo(() => getActivePageView(rawData), [rawData]);
  const [activeShape, setActiveShape] = useState<CanvasShapeType>("rounded");
  const [cam, setCam] = useState<CanvasCamera>(
    () => loadSavedCamera(canvas.id) ?? { x: 80, y: 80, zoom: 1 }
  );
  const [prefs, setPrefs] = useState<CanvasPreferences>(() =>
    loadCanvasPreferences()
  );
  const [toolMode, setToolMode] = useState<CanvasToolMode>("select");
  const [spacePanning, setSpacePanning] = useState(false);

  const [selectedNodeIds, setSelectedNodeIds] = useState<Set<string>>(
    () => new Set()
  );
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [editingEdgeId, setEditingEdgeId] = useState<string | null>(null);
  const [boardSize, setBoardSize] = useState({ width: 960, height: 640 });
  const [activeLayerId, setActiveLayerId] = useState<string>(
    () => getCanvasLayers(data)[0]?.id ?? DEFAULT_LAYER_ID
  );

  const historyPastRef = useRef<HistoryEntry[]>([]);
  const historyFutureRef = useRef<HistoryEntry[]>([]);
  const [historyMeta, setHistoryMeta] = useState({
    canUndo: false,
    canRedo: false,
  });

  const rawLatestRef = useRef(rawData);
  rawLatestRef.current = rawData;
  const titleRef = useRef(title);
  titleRef.current = title;
  const latestRef = useRef({ id: canvas.id, title, data });
  latestRef.current = { id: canvas.id, title, data };
  const camRef = useRef(cam);
  camRef.current = cam;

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

  useEffect(() => {
    const timer = setTimeout(() => saveCameraForCanvas(canvas.id, cam), 400);
    return () => clearTimeout(timer);
  }, [canvas.id, cam]);

  const updatePrefs = useCallback((patch: Partial<CanvasPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveCanvasPreferences(next);
      return next;
    });
  }, []);

  const syncHistoryMeta = useCallback(() => {
    setHistoryMeta({
      canUndo: historyPastRef.current.length > 0,
      canRedo: historyFutureRef.current.length > 0,
    });
  }, []);

  const pushHistorySnapshot = useCallback(
    (snapshot?: JsonCanvasData) => {
      const fullSnap = snapshot ?? rawLatestRef.current;
      historyPastRef.current = pushBoundedHistory(
        historyPastRef.current,
        fullSnap
      );
      historyFutureRef.current = [];
      syncHistoryMeta();
    },
    [syncHistoryMeta]
  );

  const mutateRawData = useCallback(
    (
      updater: (prev: JsonCanvasData) => JsonCanvasData,
      opts?: { recordHistory?: boolean; scheduleSave?: boolean }
    ) => {
      const recordHistory = opts?.recordHistory ?? true;
      const shouldSave = opts?.scheduleSave ?? true;
      const prevRaw = rawLatestRef.current;
      const nextRaw = updater(prevRaw);
      if (nextRaw === prevRaw) return;
      if (recordHistory) pushHistorySnapshot(prevRaw);
      rawLatestRef.current = nextRaw;
      latestRef.current = {
        ...latestRef.current,
        data: getActivePageView(nextRaw),
      };
      setRawData(nextRaw);
      if (shouldSave) triggerSave();
    },
    [pushHistorySnapshot, triggerSave]
  );

  const mutateData = useCallback(
    (
      updater: (prev: JsonCanvasData) => JsonCanvasData,
      opts?: { recordHistory?: boolean; scheduleSave?: boolean }
    ) => {
      mutateRawData((prevRaw) => updateActivePageData(prevRaw, updater), opts);
    },
    [mutateRawData]
  );

  const handleTitleChange = useCallback(
    (nextTitle: string) => {
      setTitle(nextTitle);
      titleRef.current = nextTitle;
      latestRef.current = { ...latestRef.current, title: nextTitle };
      triggerSave();
    },
    [triggerSave]
  );

  const pruneSelectionForData = useCallback((nextRaw: JsonCanvasData) => {
    const view = getActivePageView(nextRaw);
    const nodeIds = new Set(view.nodes.map((n) => n.id));
    const edgeIds = new Set(view.edges.map((e) => e.id));
    setSelectedNodeIds((prev) => {
      const kept = new Set<string>();
      for (const id of prev) if (nodeIds.has(id)) kept.add(id);
      return kept;
    });
    setSelectedEdgeId((prev) => (prev && edgeIds.has(prev) ? prev : null));
    setEditingNodeId(null);
    setEditingEdgeId(null);
  }, []);

  const handleUndo = useCallback(() => {
    if (historyPastRef.current.length === 0) return;
    const prevEntry = historyPastRef.current.pop()!;
    historyFutureRef.current = pushBoundedHistory(
      historyFutureRef.current,
      rawLatestRef.current
    );
    rawLatestRef.current = prevEntry.data;
    latestRef.current = {
      ...latestRef.current,
      data: getActivePageView(prevEntry.data),
    };
    setRawData(prevEntry.data);
    pruneSelectionForData(prevEntry.data);
    syncHistoryMeta();
    triggerSave();
  }, [pruneSelectionForData, syncHistoryMeta, triggerSave]);

  const handleRedo = useCallback(() => {
    if (historyFutureRef.current.length === 0) return;
    const nextEntry = historyFutureRef.current.pop()!;
    historyPastRef.current = pushBoundedHistory(
      historyPastRef.current,
      rawLatestRef.current
    );
    rawLatestRef.current = nextEntry.data;
    latestRef.current = {
      ...latestRef.current,
      data: getActivePageView(nextEntry.data),
    };
    setRawData(nextEntry.data);
    pruneSelectionForData(nextEntry.data);
    syncHistoryMeta();
    triggerSave();
  }, [pruneSelectionForData, syncHistoryMeta, triggerSave]);

  const zoomAroundScreenPoint = useCallback(
    (nextZoom: number, screenX: number, screenY: number) => {
      const clamped = Math.max(
        CANVAS_MIN_ZOOM,
        Math.min(CANVAS_MAX_ZOOM, nextZoom)
      );
      setCam((prev) => {
        const worldX = (screenX - prev.x) / prev.zoom;
        const worldY = (screenY - prev.y) / prev.zoom;
        return {
          x: screenX - worldX * clamped,
          y: screenY - worldY * clamped,
          zoom: clamped,
        };
      });
    },
    []
  );

  const zoomByStep = useCallback(
    (factor: number) => {
      zoomAroundScreenPoint(
        camRef.current.zoom * factor,
        boardSize.width / 2,
        boardSize.height / 2
      );
    },
    [boardSize.height, boardSize.width, zoomAroundScreenPoint]
  );

  const resetZoom100 = useCallback(() => {
    zoomAroundScreenPoint(1, boardSize.width / 2, boardSize.height / 2);
  }, [boardSize.height, boardSize.width, zoomAroundScreenPoint]);

  const fitView = useCallback(
    (targetNodes?: JsonCanvasNode[]) => {
      const list =
        targetNodes && targetNodes.length > 0
          ? targetNodes
          : latestRef.current.data.nodes;
      const bounds = computeNodesBounds(list);
      if (!bounds) {
        setCam({ x: 80, y: 80, zoom: 1 });
        return;
      }
      const pad = 72;
      const zoom = Math.max(
        CANVAS_MIN_ZOOM,
        Math.min(
          1.25,
          Math.min(
            (boardSize.width - pad * 2) / Math.max(1, bounds.width),
            (boardSize.height - pad * 2) / Math.max(1, bounds.height)
          )
        )
      );
      setCam({
        x: boardSize.width / 2 - (bounds.x + bounds.width / 2) * zoom,
        y: boardSize.height / 2 - (bounds.y + bounds.height / 2) * zoom,
        zoom,
      });
    },
    [boardSize.height, boardSize.width]
  );

  const panToWorld = useCallback(
    (wx: number, wy: number, targetZoom?: number) => {
      setCam((prev) => {
        const z = targetZoom ?? prev.zoom;
        return {
          x: boardSize.width / 2 - wx * z,
          y: boardSize.height / 2 - wy * z,
          zoom: z,
        };
      });
    },
    [boardSize.height, boardSize.width]
  );

  const getViewportCenter = useCallback(() => {
    const c = camRef.current;
    return {
      x: Math.round((boardSize.width / 2 - c.x) / c.zoom),
      y: Math.round((boardSize.height / 2 - c.y) / c.zoom),
    };
  }, [boardSize.height, boardSize.width]);

  const pagesAndLayers = useCanvasPagesAndLayers({
    rawData,
    data,
    locale,
    activeLayerId,
    selectedNodeIds,
    camRef,
    setCam,
    setActiveLayerId,
    setSelectedNodeIds,
    setSelectedEdgeId,
    setEditingNodeId,
    setEditingEdgeId,
    mutateRawData,
    mutateData,
  });

  useEffect(() => {
    if (!pagesAndLayers.layerLookup.layerById.has(activeLayerId)) {
      setActiveLayerId(pagesAndLayers.layers[0]?.id ?? DEFAULT_LAYER_ID);
    }
  }, [activeLayerId, pagesAndLayers.layerLookup, pagesAndLayers.layers]);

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

  const expandWithLogicalGroups = useCallback((ids: Set<string>): Set<string> => {
    const nodes = latestRef.current.data.nodes;
    const groupIds = new Set<string>();
    for (const n of nodes) {
      if (ids.has(n.id) && n.pwGroupId) groupIds.add(n.pwGroupId);
    }
    if (groupIds.size === 0) return ids;
    const expanded = new Set(ids);
    for (const n of nodes) {
      if (n.pwGroupId && groupIds.has(n.pwGroupId)) expanded.add(n.id);
    }
    return expanded;
  }, []);

  const selectSingleNode = useCallback(
    (nodeId: string, additive = false) => {
      setSelectedEdgeId(null);
      setEditingEdgeId(null);
      setSelectedNodeIds((prev) => {
        const targetIds = expandWithLogicalGroups(new Set([nodeId]));
        if (!additive) return targetIds;
        const next = new Set(prev);
        const already = prev.has(nodeId);
        for (const id of targetIds) {
          if (already) next.delete(id);
          else next.add(id);
        }
        return next;
      });
    },
    [expandWithLogicalGroups]
  );

  const clearSelection = useCallback(() => {
    setSelectedNodeIds(new Set());
    setSelectedEdgeId(null);
    setEditingNodeId(null);
    setEditingEdgeId(null);
  }, []);

  const prevCanvasIdRef = useRef(canvas.id);
  useEffect(() => {
    if (prevCanvasIdRef.current === canvas.id) return;
    prevCanvasIdRef.current = canvas.id;
    historyPastRef.current = [];
    historyFutureRef.current = [];
    syncHistoryMeta();
    setSelectedNodeIds(new Set());
    setSelectedEdgeId(null);
    setEditingNodeId(null);
    setEditingEdgeId(null);
    setToolMode("select");
    actions.clearCopiedStyle();
    const view = getActivePageView(canvas.data);
    const nextLayers = getCanvasLayers(view, locale === "vi" ? "Lớp 1" : "Layer 1");
    setActiveLayerId(nextLayers[0]?.id ?? DEFAULT_LAYER_ID);
    setCam(loadSavedCamera(canvas.id) ?? { x: 80, y: 80, zoom: 1 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canvas.id]);

  const selectAllNodes = useCallback(() => {
    const { hiddenLayerIds } = pagesAndLayers.layerLookup;
    const curData = latestRef.current.data;
    const collapsedHidden = getCollapsedHiddenNodeIds(curData.nodes);
    const hiddenTags = new Set(curData.pwHiddenTags ?? []);
    setSelectedEdgeId(null);
    setSelectedNodeIds(
      new Set(
        curData.nodes
          .filter(
            (n) =>
              !n.pwHidden &&
              !hiddenLayerIds.has(n.pwLayerId || DEFAULT_LAYER_ID) &&
              !collapsedHidden.has(n.id) &&
              !isHiddenByTags(n, hiddenTags)
          )
          .map((n) => n.id)
      )
    );
  }, [pagesAndLayers.layerLookup]);

  const effectiveToolMode: CanvasToolMode = spacePanning ? "pan" : toolMode;

  return {
    title,
    data,
    rawData,
    activeShape,
    setActiveShape,
    cam,
    setCam,
    camRef,
    prefs,
    updatePrefs,
    toolMode,
    effectiveToolMode,
    setToolMode,
    spacePanning,
    setSpacePanning,
    selectedNodeIds,
    setSelectedNodeIds,
    selectedEdgeId,
    setSelectedEdgeId,
    editingNodeId,
    setEditingNodeId,
    editingEdgeId,
    setEditingEdgeId,
    saveState,
    persist,
    boardSize,
    setBoardSize,
    historyMeta,
    latestRef,
    rawLatestRef,
    activeLayerId,
    setActiveLayerId,
    pushHistorySnapshot,
    mutateData,
    mutateRawData,
    handleTitleChange,
    handleUndo,
    handleRedo,
    zoomAroundScreenPoint,
    zoomByStep,
    resetZoom100,
    fitView,
    panToWorld,
    getViewportCenter,
    selectSingleNode,
    clearSelection,
    selectAllNodes,
    ...actions,
    ...creators,
    ...pagesAndLayers,
  };
}

export type CanvasController = ReturnType<typeof useCanvasController>;
