"use client";

import { useCallback } from "react";
import { resolveShapeDefinition } from "@/core/shapes";
import type {
  CanvasDiagramSettings,
  CanvasManualGuide,
  CanvasNodeStyle,
  CanvasShapeType,
  JsonCanvasData,
  JsonCanvasNode,
} from "@/contracts";
import { isNodeEffectivelyLocked } from "./canvas-layers";
import { buildCustomStencilSnapshot } from "./shapes/stencil-renderer";
import {
  alignNodes,
  distributeNodes,
  fitGroupToInnerNodes,
  groupNodesLogical,
  layoutCleanGrid,
  layoutHierarchicalTree,
  matchNodeHeight,
  matchNodeWidth,
  stepNodesZIndex,
  ungroupNodesLogical,
  type AlignMode,
} from "./canvas-layout";
import { makeCanvasId } from "./canvas-prefs";
import {
  buildExtendedCanvasTemplate,
  type ExtendedCanvasTemplateId,
} from "./canvas-templates";

interface UseCanvasArrangeActionsOptions {
  locale: "vi" | "en";
  activeLayerId: string;
  lockedLayerIds: Set<string>;
  selectedNodeIds: Set<string>;
  mutateData: (
    updater: (prev: JsonCanvasData) => JsonCanvasData,
    opts?: { recordHistory?: boolean; scheduleSave?: boolean }
  ) => void;
  setSelectedNodeIds: React.Dispatch<React.SetStateAction<Set<string>>>;
  setSelectedEdgeId: (id: string | null) => void;
  getViewportCenter: () => { x: number; y: number };
  fitView: (targetNodes?: JsonCanvasNode[]) => void;
}

function useCanvasGeometryArrangeActions({
  lockedLayerIds,
  selectedNodeIds,
  mutateData,
}: Pick<
  UseCanvasArrangeActionsOptions,
  "lockedLayerIds" | "selectedNodeIds" | "mutateData"
>) {
  const groupSelectionLogical = useCallback(() => {
    if (selectedNodeIds.size < 2) return;
    const gid = makeCanvasId("lgrp");
    mutateData((prev) => ({
      ...prev,
      nodes: groupNodesLogical(prev.nodes, selectedNodeIds, gid),
    }));
  }, [selectedNodeIds, mutateData]);

  const ungroupSelectionLogical = useCallback(() => {
    if (selectedNodeIds.size === 0) return;
    mutateData((prev) => ({
      ...prev,
      nodes: ungroupNodesLogical(prev.nodes, selectedNodeIds),
    }));
  }, [selectedNodeIds, mutateData]);

  const fitSelectedGroup = useCallback(
    (groupId: string) => {
      mutateData((prev) => ({
        ...prev,
        nodes: fitGroupToInnerNodes(prev.nodes, groupId),
      }));
    },
    [mutateData]
  );

  const alignSelection = useCallback(
    (mode: AlignMode) => {
      mutateData((prev) => ({
        ...prev,
        nodes: alignNodes(prev.nodes, selectedNodeIds, mode, lockedLayerIds),
      }));
    },
    [mutateData, selectedNodeIds, lockedLayerIds]
  );

  const distributeSelection = useCallback(
    (axis: "horizontal" | "vertical") => {
      mutateData((prev) => ({
        ...prev,
        nodes: distributeNodes(prev.nodes, selectedNodeIds, axis, lockedLayerIds),
      }));
    },
    [mutateData, selectedNodeIds, lockedLayerIds]
  );

  const matchSelectionWidth = useCallback(() => {
    mutateData((prev) => ({
      ...prev,
      nodes: matchNodeWidth(prev.nodes, selectedNodeIds, lockedLayerIds),
    }));
  }, [mutateData, selectedNodeIds, lockedLayerIds]);

  const matchSelectionHeight = useCallback(() => {
    mutateData((prev) => ({
      ...prev,
      nodes: matchNodeHeight(prev.nodes, selectedNodeIds, lockedLayerIds),
    }));
  }, [mutateData, selectedNodeIds, lockedLayerIds]);

  const reorderSelectedZ = useCallback(
    (dir: "front" | "back" | "forward" | "backward") => {
      if (selectedNodeIds.size === 0) return;
      mutateData((prev) => ({
        ...prev,
        nodes: stepNodesZIndex(prev.nodes, selectedNodeIds, dir),
      }));
    },
    [mutateData, selectedNodeIds]
  );

  const rotateSelection = useCallback(
    (deltaOrAbsolute: number, absolute = false) => {
      mutateData((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => {
          if (
            !selectedNodeIds.has(n.id) ||
            isNodeEffectivelyLocked(n, lockedLayerIds)
          ) {
            return n;
          }
          const nextAngle = absolute
            ? deltaOrAbsolute
            : ((n.pwRotation ?? 0) + deltaOrAbsolute) % 360;
          return { ...n, pwRotation: Math.round(nextAngle) };
        }),
      }));
    },
    [mutateData, selectedNodeIds, lockedLayerIds]
  );

  const flipSelection = useCallback(
    (axis: "x" | "y") => {
      mutateData((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => {
          if (
            !selectedNodeIds.has(n.id) ||
            isNodeEffectivelyLocked(n, lockedLayerIds)
          ) {
            return n;
          }
          return axis === "x"
            ? { ...n, pwFlipX: !n.pwFlipX }
            : { ...n, pwFlipY: !n.pwFlipY };
        }),
      }));
    },
    [mutateData, selectedNodeIds, lockedLayerIds]
  );

  const applyAutoLayout = useCallback(
    (kind: "tree-tb" | "tree-lr" | "grid") => {
      const targetIds = selectedNodeIds.size >= 2 ? selectedNodeIds : undefined;
      mutateData((prev) => {
        if (kind === "grid") return layoutCleanGrid(prev, targetIds, lockedLayerIds);
        return layoutHierarchicalTree(
          prev,
          kind === "tree-tb" ? "TB" : "LR",
          targetIds,
          lockedLayerIds
        );
      });
    },
    [mutateData, selectedNodeIds, lockedLayerIds]
  );

  return {
    groupSelectionLogical,
    ungroupSelectionLogical,
    fitSelectedGroup,
    alignSelection,
    distributeSelection,
    matchSelectionWidth,
    matchSelectionHeight,
    reorderSelectedZ,
    rotateSelection,
    flipSelection,
    applyAutoLayout,
  };
}

function useCanvasAppearanceActions({
  locale,
  activeLayerId,
  lockedLayerIds,
  selectedNodeIds,
  mutateData,
  setSelectedNodeIds,
  setSelectedEdgeId,
  getViewportCenter,
  fitView,
}: UseCanvasArrangeActionsOptions) {
  const applyTemplate = useCallback(
    (templateId: ExtendedCanvasTemplateId) => {
      const center = getViewportCenter();
      const built = buildExtendedCanvasTemplate(
        templateId,
        locale,
        { x: center.x - 360, y: center.y - 220 },
        makeCanvasId
      );
      const stampedNodes = built.nodes.map((n) => ({
        ...n,
        pwLayerId: n.pwLayerId || activeLayerId,
      }));
      mutateData((prev) => ({
        ...prev,
        nodes: [...prev.nodes, ...stampedNodes],
        edges: [...prev.edges, ...built.edges],
      }));
      setSelectedNodeIds(new Set(stampedNodes.map((n) => n.id)));
      setSelectedEdgeId(null);
      setTimeout(() => fitView(stampedNodes), 30);
    },
    [
      activeLayerId,
      fitView,
      getViewportCenter,
      locale,
      mutateData,
      setSelectedNodeIds,
      setSelectedEdgeId,
    ]
  );

  const updateSelectedNodeStyle = useCallback(
    (patch: Partial<CanvasNodeStyle>) => {
      if (selectedNodeIds.size === 0) return;
      mutateData((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) =>
          selectedNodeIds.has(n.id) && !isNodeEffectivelyLocked(n, lockedLayerIds)
            ? { ...n, pwStyle: { ...(n.pwStyle ?? {}), ...patch } }
            : n
        ),
      }));
    },
    [mutateData, selectedNodeIds, lockedLayerIds]
  );

  const updateSelectedNodeShape = useCallback(
    (shape: CanvasShapeType) => {
      if (selectedNodeIds.size === 0) return;
      const snapshot = buildCustomStencilSnapshot(resolveShapeDefinition(shape));
      mutateData((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) =>
          selectedNodeIds.has(n.id) && !isNodeEffectivelyLocked(n, lockedLayerIds)
            ? {
                ...n,
                pwShape: shape,
                pwKind: "shape",
                pwShapeParams: undefined,
                pwCustomStencil: snapshot,
              }
            : n
        ),
      }));
    },
    [mutateData, selectedNodeIds, lockedLayerIds]
  );

  const updateDiagramSettings = useCallback(
    (patch: Partial<CanvasDiagramSettings>) => {
      mutateData((prev) => ({
        ...prev,
        pwDiagram: { ...(prev.pwDiagram ?? {}), ...patch },
      }));
    },
    [mutateData]
  );

  const addManualGuide = useCallback(
    (axis: "x" | "y", pos: number) => {
      const guide: CanvasManualGuide = {
        id: makeCanvasId("gd"),
        axis,
        pos: Math.round(pos),
      };
      mutateData((prev) => ({
        ...prev,
        pwGuides: [...(prev.pwGuides ?? []), guide],
      }));
    },
    [mutateData]
  );

  const removeManualGuide = useCallback(
    (guideId: string) => {
      mutateData((prev) => ({
        ...prev,
        pwGuides: (prev.pwGuides ?? []).filter((g) => g.id !== guideId),
      }));
    },
    [mutateData]
  );

  const clearManualGuides = useCallback(() => {
    mutateData((prev) => ({ ...prev, pwGuides: [] }));
  }, [mutateData]);

  return {
    applyTemplate,
    updateSelectedNodeStyle,
    updateSelectedNodeShape,
    updateDiagramSettings,
    addManualGuide,
    removeManualGuide,
    clearManualGuides,
  };
}

export function useCanvasArrangeActions(options: UseCanvasArrangeActionsOptions) {
  const geometryActions = useCanvasGeometryArrangeActions({
    lockedLayerIds: options.lockedLayerIds,
    selectedNodeIds: options.selectedNodeIds,
    mutateData: options.mutateData,
  });
  const appearanceActions = useCanvasAppearanceActions(options);
  return { ...geometryActions, ...appearanceActions };
}
