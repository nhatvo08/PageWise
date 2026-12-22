import type { CanvasLayer, JsonCanvasData, JsonCanvasNode } from "@/contracts";

export const DEFAULT_LAYER_ID = "layer_default";

export function getDefaultLayer(name = "Layer 1"): CanvasLayer {
  return {
    id: DEFAULT_LAYER_ID,
    name,
    visible: true,
    locked: false,
    opacity: 1,
    order: 0,
  };
}

/**
 * Return normalized layers sorted ascending by `order` (lower index renders behind).
 * Always guarantees at least one default layer exists.
 */
export function getCanvasLayers(
  data: Pick<JsonCanvasData, "pwLayers">,
  defaultName = "Layer 1"
): CanvasLayer[] {
  if (!data.pwLayers || data.pwLayers.length === 0) {
    return [getDefaultLayer(defaultName)];
  }
  const normalized = [...data.pwLayers]
    .sort((a, b) => a.order - b.order)
    .map((layer, idx) => ({
      ...layer,
      visible: layer.visible ?? true,
      locked: layer.locked ?? false,
      opacity: layer.opacity ?? 1,
      order: idx,
    }));
  return normalized;
}

export interface LayerLookup {
  layers: CanvasLayer[];
  layerById: Map<string, CanvasLayer>;
  hiddenLayerIds: Set<string>;
  lockedLayerIds: Set<string>;
  orderMap: Map<string, number>;
  opacityMap: Map<string, number>;
}

export function buildLayerLookup(layers: CanvasLayer[]): LayerLookup {
  const layerById = new Map<string, CanvasLayer>();
  const hiddenLayerIds = new Set<string>();
  const lockedLayerIds = new Set<string>();
  const orderMap = new Map<string, number>();
  const opacityMap = new Map<string, number>();

  for (const layer of layers) {
    layerById.set(layer.id, layer);
    if (!layer.visible) hiddenLayerIds.add(layer.id);
    if (layer.locked) lockedLayerIds.add(layer.id);
    orderMap.set(layer.id, layer.order);
    opacityMap.set(layer.id, layer.opacity ?? 1);
  }

  return { layers, layerById, hiddenLayerIds, lockedLayerIds, orderMap, opacityMap };
}

export function getLayerLookup(
  data: Pick<JsonCanvasData, "pwLayers">
): LayerLookup {
  return buildLayerLookup(getCanvasLayers(data));
}

export function getNodeLayerId(node: Pick<JsonCanvasNode, "pwLayerId">): string {
  return node.pwLayerId || DEFAULT_LAYER_ID;
}

export function isNodeEffectivelyLocked(
  node: Pick<JsonCanvasNode, "pwLocked" | "pwLayerId">,
  lockedLayerIds: Set<string>
): boolean {
  return Boolean(node.pwLocked) || lockedLayerIds.has(getNodeLayerId(node));
}

export function isNodeEffectivelyHidden(
  node: Pick<JsonCanvasNode, "pwHidden" | "pwLayerId">,
  hiddenLayerIds: Set<string>
): boolean {
  return Boolean(node.pwHidden) || hiddenLayerIds.has(getNodeLayerId(node));
}

export function isNodeEffectivelyVisible(
  node: Pick<JsonCanvasNode, "pwHidden" | "pwLayerId">,
  hiddenLayerIds: Set<string>
): boolean {
  return !isNodeEffectivelyHidden(node, hiddenLayerIds);
}

/**
 * Deterministic z-index combining layer order, group/node base slot, node pwZIndex,
 * and selection boost so overlapping groups & layers never fight each other.
 */
export function computeNodeZIndex(
  node: Pick<JsonCanvasNode, "type" | "pwLayerId" | "pwZIndex">,
  layerOrderOrMap: Map<string, number> | number,
  selected = false
): number {
  const layerOrder =
    typeof layerOrderOrMap === "number"
      ? layerOrderOrMap
      : layerOrderOrMap.get(getNodeLayerId(node)) ?? 0;
  const localSlot =
    node.type === "group"
      ? 1
      : 100 + Math.max(-90, Math.min(9000, node.pwZIndex ?? 0));
  const boost = selected && node.type !== "group" ? 500 : 0;
  return layerOrder * 10000 + localSlot + boost;
}

export function reorderLayersList(
  layers: CanvasLayer[],
  fromIdx: number,
  toIdx: number
): CanvasLayer[] {
  if (
    fromIdx === toIdx ||
    fromIdx < 0 ||
    toIdx < 0 ||
    fromIdx >= layers.length ||
    toIdx >= layers.length
  ) {
    return layers;
  }
  const copy = [...layers];
  const [moved] = copy.splice(fromIdx, 1);
  copy.splice(toIdx, 0, moved);
  return copy.map((l, idx) => ({ ...l, order: idx }));
}
