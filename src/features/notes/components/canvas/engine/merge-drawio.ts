import type { JsonCanvasData } from "@/contracts";
import { getActivePageView, updateActivePageData } from "../canvas-pages";
import { DEFAULT_LAYER_ID, getCanvasLayers } from "../canvas-layers";

// The codec prefixes node, edge and secondary page IDs per import. Layers
// are page-local and must be remapped when merging into an existing page.
export function mergeDrawio(current: JsonCanvasData, imported: JsonCanvasData, prefix: string): JsonCanvasData {
  if (!current.pwPages?.length && !current.nodes.length && !current.edges.length &&
      !current.pwLayers?.length && !current.pwPageMeta && !current.pwGuides?.length) {
    return { ...current, ...imported };
  }

  if (imported.pwPages?.length) {
    const id = prefix + "_page_1";
    return {
      ...current,
      pwPages: [
        ...current.pwPages ?? [],
        {
          id, title: imported.pwPageMeta?.title || "Page 1",
          nodes: imported.nodes, edges: imported.edges, layers: imported.pwLayers,
        },
        ...imported.pwPages,
      ],
      pwActivePageId: id,
    };
  }

  const layers = getCanvasLayers(getActivePageView(current));
  const incoming = getCanvasLayers(imported);
  const same = incoming.length === 1 && incoming[0].visible && !incoming[0].locked &&
    incoming[0].opacity === 1 && incoming[0].name === "Background" &&
    layers[0].visible && !layers[0].locked;
  const remap = new Map(incoming.map((l, i) => [l.id, same ? layers[0].id : prefix + "_layer_" + i]));
  const layer = (id?: string) => remap.get(id ?? DEFAULT_LAYER_ID) ?? remap.get(incoming[0].id);
  return updateActivePageData(current, (view) => ({
    ...view,
    pwLayers: same ? view.pwLayers : [
      ...layers,
      ...incoming.map((l, i) => ({ ...l, id: remap.get(l.id)!, order: layers.length + i })),
    ],
    nodes: [...view.nodes, ...imported.nodes.map((n) => ({ ...n, pwLayerId: layer(n.pwLayerId) }))],
    edges: [...view.edges, ...imported.edges.map((e) => ({ ...e, pwLayerId: layer(e.pwLayerId) }))],
  }));
}
