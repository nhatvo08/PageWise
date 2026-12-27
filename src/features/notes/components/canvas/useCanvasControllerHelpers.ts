import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CanvasShapeType, JsonCanvasData, NoteCanvasItem } from "@/contracts";
import type { CanvasCamera } from "./canvas-geometry";
import { pushBoundedHistory, type HistoryEntry } from "./canvas-history";
import { DEFAULT_LAYER_ID, getCanvasLayers } from "./canvas-layers";
import { getActivePageView, updateActivePageData } from "./canvas-pages";
import {
  loadCanvasPreferences, loadSavedCamera, saveCameraForCanvas, saveCanvasPreferences,
  type CanvasPreferences, type CanvasToolMode,
} from "./canvas-prefs";
import { getCollapsedHiddenNodeIds } from "./engine/container";
import { isHiddenByTags } from "./engine/tags";

export function useCanvasCoreState(canvas: NoteCanvasItem) {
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

  const rawLatestRef = useRef(rawData);
  rawLatestRef.current = rawData;
  const titleRef = useRef(title);
  titleRef.current = title;
  const latestRef = useRef({ id: canvas.id, title, data });
  latestRef.current = { id: canvas.id, title, data };
  const camRef = useRef(cam);
  camRef.current = cam;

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

  return {
    title, setTitle, rawData, setRawData, data, activeShape, setActiveShape,
    cam, setCam, camRef, prefs, updatePrefs, toolMode, setToolMode,
    spacePanning, setSpacePanning, selectedNodeIds, setSelectedNodeIds,
    selectedEdgeId, setSelectedEdgeId, editingNodeId, setEditingNodeId,
    editingEdgeId, setEditingEdgeId, boardSize, setBoardSize,
    activeLayerId, setActiveLayerId, rawLatestRef, titleRef, latestRef,
  };
}

interface UseCanvasHistoryOptions {
  rawLatestRef: React.MutableRefObject<JsonCanvasData>;
  titleRef: React.MutableRefObject<string>;
  latestRef: React.MutableRefObject<{
    id: string;
    title: string;
    data: JsonCanvasData;
  }>;
  setTitle: React.Dispatch<React.SetStateAction<string>>;
  setRawData: React.Dispatch<React.SetStateAction<JsonCanvasData>>;
  setSelectedNodeIds: React.Dispatch<React.SetStateAction<Set<string>>>;
  setSelectedEdgeId: React.Dispatch<React.SetStateAction<string | null>>;
  setEditingNodeId: React.Dispatch<React.SetStateAction<string | null>>;
  setEditingEdgeId: React.Dispatch<React.SetStateAction<string | null>>;
  triggerSave: () => void;
}

export function useCanvasHistoryAndMutation({
  rawLatestRef,
  titleRef,
  latestRef,
  setTitle,
  setRawData,
  setSelectedNodeIds,
  setSelectedEdgeId,
  setEditingNodeId,
  setEditingEdgeId,
  triggerSave,
}: UseCanvasHistoryOptions) {
  const historyPastRef = useRef<HistoryEntry[]>([]);
  const historyFutureRef = useRef<HistoryEntry[]>([]);
  const [historyMeta, setHistoryMeta] = useState({
    canUndo: false,
    canRedo: false,
  });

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
    [rawLatestRef, syncHistoryMeta]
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
    [latestRef, pushHistorySnapshot, rawLatestRef, setRawData, triggerSave]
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
    [latestRef, setTitle, titleRef, triggerSave]
  );

  const pruneSelectionForData = useCallback(
    (nextRaw: JsonCanvasData) => {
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
    },
    [setEditingEdgeId, setEditingNodeId, setSelectedEdgeId, setSelectedNodeIds]
  );

  const applyHistoryTransition = useCallback(
    (
      fromStack: React.MutableRefObject<HistoryEntry[]>,
      toStack: React.MutableRefObject<HistoryEntry[]>
    ) => {
      if (fromStack.current.length === 0) return;
      const entry = fromStack.current.pop()!;
      toStack.current = pushBoundedHistory(toStack.current, rawLatestRef.current);
      rawLatestRef.current = entry.data;
      latestRef.current = {
        ...latestRef.current,
        data: getActivePageView(entry.data),
      };
      setRawData(entry.data);
      pruneSelectionForData(entry.data);
      syncHistoryMeta();
      triggerSave();
    },
    [latestRef, pruneSelectionForData, rawLatestRef, setRawData, syncHistoryMeta, triggerSave]
  );

  const handleUndo = useCallback(
    () => applyHistoryTransition(historyPastRef, historyFutureRef),
    [applyHistoryTransition]
  );

  const handleRedo = useCallback(
    () => applyHistoryTransition(historyFutureRef, historyPastRef),
    [applyHistoryTransition]
  );

  return {
    historyPastRef,
    historyFutureRef,
    historyMeta,
    syncHistoryMeta,
    pushHistorySnapshot,
    mutateRawData,
    mutateData,
    handleTitleChange,
    handleUndo,
    handleRedo,
  };
}

interface UseCanvasSelectionAndResetOptions {
  canvasId: string;
  canvasData: JsonCanvasData;
  locale: "vi" | "en";
  latestRef: React.MutableRefObject<{
    id: string;
    title: string;
    data: JsonCanvasData;
  }>;
  historyPastRef: React.MutableRefObject<HistoryEntry[]>;
  historyFutureRef: React.MutableRefObject<HistoryEntry[]>;
  hiddenLayerIds: Set<string>;
  syncHistoryMeta: () => void;
  clearCopiedStyle: () => void;
  setSelectedNodeIds: React.Dispatch<React.SetStateAction<Set<string>>>;
  setSelectedEdgeId: React.Dispatch<React.SetStateAction<string | null>>;
  setEditingNodeId: React.Dispatch<React.SetStateAction<string | null>>;
  setEditingEdgeId: React.Dispatch<React.SetStateAction<string | null>>;
  setToolMode: React.Dispatch<React.SetStateAction<CanvasToolMode>>;
  setActiveLayerId: React.Dispatch<React.SetStateAction<string>>;
  setCam: React.Dispatch<React.SetStateAction<CanvasCamera>>;
}

export function useCanvasSelectionAndReset({
  canvasId,
  canvasData,
  locale,
  latestRef,
  historyPastRef,
  historyFutureRef,
  hiddenLayerIds,
  syncHistoryMeta,
  clearCopiedStyle,
  setSelectedNodeIds,
  setSelectedEdgeId,
  setEditingNodeId,
  setEditingEdgeId,
  setToolMode,
  setActiveLayerId,
  setCam,
}: UseCanvasSelectionAndResetOptions) {
  const expandWithLogicalGroups = useCallback(
    (ids: Set<string>): Set<string> => {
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
    },
    [latestRef]
  );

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
    [expandWithLogicalGroups, setEditingEdgeId, setSelectedEdgeId, setSelectedNodeIds]
  );

  const clearSelection = useCallback(() => {
    setSelectedNodeIds(new Set());
    setSelectedEdgeId(null);
    setEditingNodeId(null);
    setEditingEdgeId(null);
  }, [setEditingEdgeId, setEditingNodeId, setSelectedEdgeId, setSelectedNodeIds]);

  const prevCanvasIdRef = useRef(canvasId);
  const canvasResetDepsRef = useRef({
    syncHistoryMeta,
    clearCopiedStyle,
    data: canvasData,
    locale,
  });
  canvasResetDepsRef.current = {
    syncHistoryMeta,
    clearCopiedStyle,
    data: canvasData,
    locale,
  };

  useEffect(() => {
    if (prevCanvasIdRef.current === canvasId) return;
    prevCanvasIdRef.current = canvasId;
    historyPastRef.current = [];
    historyFutureRef.current = [];
    canvasResetDepsRef.current.syncHistoryMeta();
    setSelectedNodeIds(new Set());
    setSelectedEdgeId(null);
    setEditingNodeId(null);
    setEditingEdgeId(null);
    setToolMode("select");
    canvasResetDepsRef.current.clearCopiedStyle();
    const view = getActivePageView(canvasResetDepsRef.current.data);
    const nextLayers = getCanvasLayers(
      view,
      canvasResetDepsRef.current.locale === "vi" ? "Lớp 1" : "Layer 1"
    );
    setActiveLayerId(nextLayers[0]?.id ?? DEFAULT_LAYER_ID);
    setCam(loadSavedCamera(canvasId) ?? { x: 80, y: 80, zoom: 1 });
  }, [
    canvasId,
    historyFutureRef,
    historyPastRef,
    setActiveLayerId,
    setCam,
    setEditingEdgeId,
    setEditingNodeId,
    setSelectedEdgeId,
    setSelectedNodeIds,
    setToolMode,
  ]);

  const selectAllNodes = useCallback(() => {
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
  }, [hiddenLayerIds, latestRef, setSelectedEdgeId, setSelectedNodeIds]);

  return { selectSingleNode, clearSelection, selectAllNodes };
}
