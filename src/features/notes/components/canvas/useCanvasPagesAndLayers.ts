"use client";

import { useCallback, useMemo, useRef } from "react";
import type { CanvasLayer, JsonCanvasData } from "@/contracts";
import {
  buildLayerLookup,
  DEFAULT_LAYER_ID,
  getCanvasLayers,
  getNodeLayerId,
  isNodeEffectivelyLocked,
  reorderLayersList,
} from "./canvas-layers";
import {
  addSecondaryPage,
  deleteCanvasPageById,
  duplicateCanvasPageById,
  getActivePageId,
  getActivePageView,
  listCanvasPages,
  renameCanvasPageById,
  reorderCanvasPage,
  updatePageCamera,
} from "./canvas-pages";
import type { CanvasCamera } from "./canvas-geometry";
import { makeCanvasId } from "./canvas-prefs";

interface UseCanvasPagesAndLayersOptions {
  rawData: JsonCanvasData;
  data: JsonCanvasData;
  locale: "vi" | "en";
  activeLayerId: string;
  selectedNodeIds: Set<string>;
  camRef?: React.MutableRefObject<CanvasCamera>;
  setCam?: (cam: CanvasCamera) => void;
  setActiveLayerId: (id: string) => void;
  setSelectedNodeIds: (ids: Set<string>) => void;
  setSelectedEdgeId: (id: string | null) => void;
  setEditingNodeId: (id: string | null) => void;
  setEditingEdgeId: (id: string | null) => void;
  mutateRawData: (
    updater: (prev: JsonCanvasData) => JsonCanvasData,
    opts?: { recordHistory?: boolean }
  ) => void;
  mutateData: (
    updater: (prev: JsonCanvasData) => JsonCanvasData,
    opts?: { recordHistory?: boolean }
  ) => void;
}

type UseCanvasPageActionsOptions = Pick<
  UseCanvasPagesAndLayersOptions,
  | "rawData"
  | "locale"
  | "camRef"
  | "setCam"
  | "setActiveLayerId"
  | "setSelectedNodeIds"
  | "setSelectedEdgeId"
  | "setEditingNodeId"
  | "setEditingEdgeId"
  | "mutateRawData"
> & { defaultLayerName: string };

function useCanvasPageActions({
  rawData,
  locale,
  camRef,
  setCam,
  setActiveLayerId,
  setSelectedNodeIds,
  setSelectedEdgeId,
  setEditingNodeId,
  setEditingEdgeId,
  mutateRawData,
  defaultLayerName,
}: UseCanvasPageActionsOptions) {

  const pages = useMemo(
    () => listCanvasPages(rawData, locale === "vi" ? "Trang 1" : "Page 1"),
    [rawData, locale]
  );
  const activePageId = useMemo(() => getActivePageId(rawData), [rawData]);
  const pageCamerasRef = useRef<Map<string, CanvasCamera>>(new Map());

  const syncLayerForTargetPage = useCallback(
    (nextRaw: JsonCanvasData) => {
      const targetView = getActivePageView(nextRaw);
      const targetLayers = getCanvasLayers(targetView, defaultLayerName);
      setActiveLayerId(targetLayers[0]?.id ?? DEFAULT_LAYER_ID);
    },
    [defaultLayerName, setActiveLayerId]
  );

  const selectPage = useCallback(
    (pageId: string) => {
      const currentId = getActivePageId(rawData);
      if (pageId === currentId) return;
      const savedCam = camRef?.current;
      if (savedCam) {
        pageCamerasRef.current.set(currentId, { ...savedCam });
      }
      const targetSec = rawData.pwPages?.find((p) => p.id === pageId);
      const nextBase = savedCam
        ? updatePageCamera(rawData, currentId, savedCam)
        : rawData;
      const nextRaw: JsonCanvasData = { ...nextBase, pwActivePageId: pageId };

      setSelectedNodeIds(new Set());
      setSelectedEdgeId(null);
      setEditingNodeId(null);
      setEditingEdgeId(null);
      syncLayerForTargetPage(nextRaw);
      const targetCam = targetSec?.camera ?? pageCamerasRef.current.get(pageId);
      if (targetCam && setCam) {
        setCam(targetCam);
      }
      mutateRawData(() => nextRaw, { recordHistory: false });
    },
    [
      rawData,
      camRef,
      setCam,
      mutateRawData,
      setSelectedNodeIds,
      setSelectedEdgeId,
      setEditingNodeId,
      setEditingEdgeId,
      syncLayerForTargetPage,
    ]
  );

  const reorderPage = useCallback(
    (fromIdx: number, toIdx: number) => {
      mutateRawData((prev) => reorderCanvasPage(prev, fromIdx, toIdx));
    },
    [mutateRawData]
  );

  const addPage = useCallback(() => {
    const newId = makeCanvasId("page");
    const count = pages.length + 1;
    const titleStr = locale === "vi" ? `Trang ${count}` : `Page ${count}`;
    setSelectedNodeIds(new Set());
    setSelectedEdgeId(null);
    setActiveLayerId(DEFAULT_LAYER_ID);
    const currentId = getActivePageId(rawData);
    const savedCam = camRef?.current;
    if (savedCam) {
      pageCamerasRef.current.set(currentId, { ...savedCam });
    }
    mutateRawData((prev) =>
      addSecondaryPage(
        savedCam ? updatePageCamera(prev, currentId, savedCam) : prev,
        newId,
        titleStr
      )
    );
  }, [
    rawData,
    camRef,
    pages.length,
    locale,
    mutateRawData,
    setSelectedNodeIds,
    setSelectedEdgeId,
    setActiveLayerId,
  ]);

  const renamePage = useCallback(
    (pageId: string, newTitle: string) => {
      mutateRawData((prev) => renameCanvasPageById(prev, pageId, newTitle));
    },
    [mutateRawData]
  );

  const duplicatePage = useCallback(
    (pageId: string) => {
      const newId = makeCanvasId("page");
      const suffix = locale === "vi" ? "(Bản sao)" : "(Copy)";
      const nextRaw = duplicateCanvasPageById(rawData, pageId, newId, suffix);
      setSelectedNodeIds(new Set());
      setSelectedEdgeId(null);
      syncLayerForTargetPage(nextRaw);
      mutateRawData(() => nextRaw);
    },
    [
      rawData,
      locale,
      mutateRawData,
      setSelectedNodeIds,
      setSelectedEdgeId,
      syncLayerForTargetPage,
    ]
  );

  const deletePage = useCallback(
    (pageId: string) => {
      const nextRaw = deleteCanvasPageById(rawData, pageId);
      setSelectedNodeIds(new Set());
      setSelectedEdgeId(null);
      syncLayerForTargetPage(nextRaw);
      mutateRawData(() => nextRaw);
    },
    [rawData, mutateRawData, setSelectedNodeIds, setSelectedEdgeId, syncLayerForTargetPage]
  );

  return {
    pages,
    activePageId,
    selectPage,
    reorderPage,
    addPage,
    renamePage,
    duplicatePage,
    deletePage,
  };
}

function useCanvasLayerActions(
  options: Pick<
    UseCanvasPagesAndLayersOptions,
    | "data"
    | "locale"
    | "activeLayerId"
    | "selectedNodeIds"
    | "setActiveLayerId"
    | "mutateData"
  > & { defaultLayerName: string }
) {
  const {
    data,
    locale,
    activeLayerId,
    selectedNodeIds,
    setActiveLayerId,
    mutateData,
    defaultLayerName,
  } = options;

  const layers = useMemo(
    () => getCanvasLayers({ pwLayers: data.pwLayers }, defaultLayerName),
    [data.pwLayers, defaultLayerName]
  );
  const layerLookup = useMemo(() => buildLayerLookup(layers), [layers]);

  const mapLayerById = useCallback(
    (layerId: string, updater: (layer: CanvasLayer) => CanvasLayer) => {
      mutateData((prev) => {
        const current = getCanvasLayers(prev, defaultLayerName);
        return {
          ...prev,
          pwLayers: current.map((l) => (l.id === layerId ? updater(l) : l)),
        };
      });
    },
    [defaultLayerName, mutateData]
  );

  const addLayer = useCallback(() => {
    const newId = makeCanvasId("layer");
    mutateData((prev) => {
      const current = getCanvasLayers(prev, defaultLayerName);
      const nextLayer: CanvasLayer = {
        id: newId,
        name:
          locale === "vi"
            ? `Lớp ${current.length + 1}`
            : `Layer ${current.length + 1}`,
        visible: true,
        locked: false,
        opacity: 1,
        order: current.length,
      };
      return { ...prev, pwLayers: [...current, nextLayer] };
    });
    setActiveLayerId(newId);
  }, [defaultLayerName, locale, mutateData, setActiveLayerId]);

  const renameLayer = useCallback(
    (layerId: string, name: string) => {
      const clean = name.trim();
      if (!clean) return;
      mapLayerById(layerId, (l) => ({ ...l, name: clean }));
    },
    [mapLayerById]
  );

  const deleteLayer = useCallback(
    (layerId: string) => {
      let nextFallback = DEFAULT_LAYER_ID;
      mutateData((prev) => {
        const current = getCanvasLayers(prev, defaultLayerName);
        if (current.length <= 1) return prev;
        const remaining = current
          .filter((l) => l.id !== layerId)
          .map((l, idx) => ({ ...l, order: idx }));
        const fallbackId = remaining[0]?.id ?? DEFAULT_LAYER_ID;
        nextFallback = fallbackId;
        return {
          ...prev,
          pwLayers: remaining,
          nodes: prev.nodes.map((n) =>
            getNodeLayerId(n) === layerId ? { ...n, pwLayerId: fallbackId } : n
          ),
          edges: prev.edges.map((e) =>
            e.pwLayerId === layerId ? { ...e, pwLayerId: fallbackId } : e
          ),
        };
      });
      if (activeLayerId === layerId) setActiveLayerId(nextFallback);
    },
    [activeLayerId, defaultLayerName, mutateData, setActiveLayerId]
  );

  const toggleLayerVisible = useCallback(
    (layerId: string) => mapLayerById(layerId, (l) => ({ ...l, visible: !l.visible })),
    [mapLayerById]
  );

  const toggleLayerLocked = useCallback(
    (layerId: string) => mapLayerById(layerId, (l) => ({ ...l, locked: !l.locked })),
    [mapLayerById]
  );

  const setLayerOpacity = useCallback(
    (layerId: string, opacity: number) => {
      const clamped = Math.max(0.05, Math.min(1, opacity));
      mapLayerById(layerId, (l) => ({ ...l, opacity: clamped }));
    },
    [mapLayerById]
  );

  const reorderLayers = useCallback(
    (fromIdx: number, toIdx: number) => {
      mutateData((prev) => {
        const current = getCanvasLayers(prev, defaultLayerName);
        return {
          ...prev,
          pwLayers: reorderLayersList(current, fromIdx, toIdx),
        };
      });
    },
    [defaultLayerName, mutateData]
  );

  const moveSelectionToLayer = useCallback(
    (layerId: string) => {
      if (selectedNodeIds.size === 0) return;
      mutateData((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) =>
          selectedNodeIds.has(n.id) &&
          !isNodeEffectivelyLocked(n, layerLookup.lockedLayerIds)
            ? { ...n, pwLayerId: layerId }
            : n
        ),
      }));
    },
    [selectedNodeIds, layerLookup.lockedLayerIds, mutateData]
  );

  return {
    layers,
    layerLookup,
    addLayer,
    renameLayer,
    deleteLayer,
    toggleLayerVisible,
    toggleLayerLocked,
    setLayerOpacity,
    reorderLayers,
    moveSelectionToLayer,
  };
}

export function useCanvasPagesAndLayers(options: UseCanvasPagesAndLayersOptions) {
  const defaultLayerName = options.locale === "vi" ? "Lớp 1" : "Layer 1";
  const layerActions = useCanvasLayerActions({ ...options, defaultLayerName });
  const pageActions = useCanvasPageActions({ ...options, defaultLayerName });

  return {
    ...layerActions,
    ...pageActions,
  };
}
