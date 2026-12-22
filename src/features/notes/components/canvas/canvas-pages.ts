import type { CanvasPage, JsonCanvasData } from "@/contracts";
import { cloneCustomStencil } from "./shapes/stencil-renderer";

export const DEFAULT_PRIMARY_PAGE_ID = "page_1";

export function getPrimaryPageMeta(
  data: Pick<JsonCanvasData, "pwPageMeta">,
  fallbackTitle = "Page 1"
): { id: string; title: string } {
  return {
    id: data.pwPageMeta?.id || DEFAULT_PRIMARY_PAGE_ID,
    title: data.pwPageMeta?.title || fallbackTitle,
  };
}

export function getActivePageId(data: JsonCanvasData): string {
  const primary = getPrimaryPageMeta(data);
  if (data.pwActivePageId) {
    if (data.pwActivePageId === primary.id) return primary.id;
    if (data.pwPages?.some((p) => p.id === data.pwActivePageId)) {
      return data.pwActivePageId;
    }
  }
  return primary.id;
}

/**
 * Return ordered page list summaries (page 1 always backed by root nodes/edges
 * for 100% JSON Canvas 1.0 compatibility).
 */
export function listCanvasPages(
  data: JsonCanvasData,
  defaultTitle = "Page 1"
): Array<{ id: string; title: string; nodeCount: number; edgeCount: number }> {
  const primary = getPrimaryPageMeta(data, defaultTitle);
  const items = [
    {
      id: primary.id,
      title: primary.title,
      nodeCount: data.nodes.length,
      edgeCount: data.edges.length,
    },
  ];
  for (const p of data.pwPages || []) {
    items.push({
      id: p.id,
      title: p.title,
      nodeCount: p.nodes.length,
      edgeCount: p.edges.length,
    });
  }
  return items;
}

/**
 * Get active page's nodes/edges/layers regardless of whether Page 1 or a secondary page is active.
 */
export function getActivePageView(data: JsonCanvasData): JsonCanvasData {
  const primary = getPrimaryPageMeta(data);
  const activeId = getActivePageId(data);
  if (activeId === primary.id) return data;
  const sec = data.pwPages?.find((p) => p.id === activeId);
  if (!sec) return data;
  return {
    ...data,
    nodes: sec.nodes,
    edges: sec.edges,
    pwLayers: sec.layers,
    pwDiagram: sec.diagram ?? data.pwDiagram,
    pwGuides: sec.guides,
  };
}

/**
 * Apply an updater specifically to the currently active page while keeping
 * Page 1 synchronized at root `nodes`/`edges` for Obsidian compatibility.
 */
export function updateActivePageData(
  data: JsonCanvasData,
  updater: (activeView: JsonCanvasData) => JsonCanvasData
): JsonCanvasData {
  const primary = getPrimaryPageMeta(data);
  const activeId = getActivePageId(data);
  if (activeId === primary.id) {
    const next = updater(data);
    if (next === data) return data;
    return {
      ...next,
      pwPages: data.pwPages,
      pwActivePageId: primary.id,
      pwPageMeta: primary,
    };
  }
  const sec = data.pwPages?.find((p) => p.id === activeId);
  if (!sec) return updater(data);
  const view: JsonCanvasData = {
    nodes: sec.nodes,
    edges: sec.edges,
    pwLayers: sec.layers,
    pwDiagram: sec.diagram ?? data.pwDiagram,
    pwGuides: sec.guides,
    pwHiddenTags: data.pwHiddenTags,
    pwAdaptiveColors: data.pwAdaptiveColors,
  };
  const updated = updater(view);
  if (updated === view) return data;
  return {
    ...data,
    pwHiddenTags: updated.pwHiddenTags,
    pwAdaptiveColors: updated.pwAdaptiveColors,
    pwPages: (data.pwPages || []).map((p) =>
      p.id === activeId
        ? {
            ...p,
            nodes: updated.nodes,
            edges: updated.edges,
            layers: updated.pwLayers,
            diagram: updated.pwDiagram,
            guides: updated.pwGuides,
          }
        : p
    ),
  };
}

export function addSecondaryPage(
  data: JsonCanvasData,
  newId: string,
  title: string
): JsonCanvasData {
  const primary = getPrimaryPageMeta(data);
  const nextPage: CanvasPage = {
    id: newId,
    title: title.trim() || `Page ${(data.pwPages?.length || 0) + 2}`,
    nodes: [],
    edges: [],
  };
  return {
    ...data,
    pwPageMeta: primary,
    pwPages: [...(data.pwPages || []), nextPage],
    pwActivePageId: newId,
  };
}

export function renameCanvasPageById(
  data: JsonCanvasData,
  pageId: string,
  title: string
): JsonCanvasData {
  const clean = title.trim();
  if (!clean) return data;
  const primary = getPrimaryPageMeta(data);
  if (pageId === primary.id) {
    return { ...data, pwPageMeta: { ...primary, title: clean } };
  }
  return {
    ...data,
    pwPages: (data.pwPages || []).map((p) =>
      p.id === pageId ? { ...p, title: clean } : p
    ),
  };
}

function deepCloneNodes(nodes: JsonCanvasData["nodes"]): JsonCanvasData["nodes"] {
  return nodes.map((n) => ({
    ...n,
    pwShapeParams: n.pwShapeParams ? { ...n.pwShapeParams } : undefined,
    pwStyle: n.pwStyle ? { ...n.pwStyle } : undefined,
    pwPathPoints: n.pwPathPoints ? n.pwPathPoints.map((pt) => ({ ...pt })) : undefined,
    pwTableRows: n.pwTableRows ? [...n.pwTableRows] : undefined,
    pwTags: n.pwTags ? [...n.pwTags] : undefined,
    pwData: n.pwData ? { ...n.pwData } : undefined,
    pwTableData: n.pwTableData
      ? {
          ...n.pwTableData,
          rows: n.pwTableData.rows.map((r) => [...r]),
          colWidths: n.pwTableData.colWidths ? [...n.pwTableData.colWidths] : undefined,
        }
      : undefined,
    pwCustomStencil: cloneCustomStencil(n.pwCustomStencil),
  }));
}

function deepCloneEdges(edges: JsonCanvasData["edges"]): JsonCanvasData["edges"] {
  return edges.map((e) => ({
    ...e,
    pwFromPort: e.pwFromPort ? { ...e.pwFromPort } : undefined,
    pwToPort: e.pwToPort ? { ...e.pwToPort } : undefined,
    pwWaypoints: e.pwWaypoints ? e.pwWaypoints.map((pt) => ({ ...pt })) : undefined,
    pwTags: e.pwTags ? [...e.pwTags] : undefined,
    pwData: e.pwData ? { ...e.pwData } : undefined,
  }));
}

/**
 * Save camera position for a secondary page without polluting Page 1 root JSON Canvas schema.
 */
export function updatePageCamera(
  data: JsonCanvasData,
  pageId: string,
  camera: { x: number; y: number; zoom: number }
): JsonCanvasData {
  const primary = getPrimaryPageMeta(data);
  if (pageId === primary.id || !data.pwPages?.some((p) => p.id === pageId)) {
    return data;
  }
  return {
    ...data,
    pwPages: data.pwPages.map((p) =>
      p.id === pageId ? { ...p, camera: { x: camera.x, y: camera.y, zoom: camera.zoom } } : p
    ),
  };
}

/**
 * Reorder pages by indices in the combined page list (`[primary, ...(pwPages ?? [])]`).
 * Keeps JSON Canvas 1.0 compatibility by promoting the new index-0 page to root.
 */
export function reorderCanvasPage(
  data: JsonCanvasData,
  fromIdx: number,
  toIdx: number
): JsonCanvasData {
  const primary = getPrimaryPageMeta(data);
  const all: CanvasPage[] = [
    {
      id: primary.id,
      title: primary.title,
      nodes: data.nodes,
      edges: data.edges,
      layers: data.pwLayers,
      diagram: data.pwDiagram,
      guides: data.pwGuides,
    },
    ...(data.pwPages || []),
  ];
  if (
    fromIdx === toIdx ||
    fromIdx < 0 ||
    toIdx < 0 ||
    fromIdx >= all.length ||
    toIdx >= all.length
  ) {
    return data;
  }
  const [moved] = all.splice(fromIdx, 1);
  all.splice(toIdx, 0, moved);
  const [newPrimary, ...rest] = all;
  return {
    ...data,
    nodes: newPrimary.nodes,
    edges: newPrimary.edges,
    pwLayers: newPrimary.layers,
    pwDiagram: newPrimary.diagram ?? data.pwDiagram,
    pwGuides: newPrimary.guides,
    pwPageMeta: { id: newPrimary.id, title: newPrimary.title },
    pwPages: rest,
  };
}

export function duplicateCanvasPageById(
  data: JsonCanvasData,
  sourcePageId: string,
  newId: string,
  copySuffix = "(Copy)"
): JsonCanvasData {
  const primary = getPrimaryPageMeta(data);
  let copy: CanvasPage;
  if (sourcePageId === primary.id) {
    copy = {
      id: newId,
      title: `${primary.title} ${copySuffix}`,
      nodes: deepCloneNodes(data.nodes),
      edges: deepCloneEdges(data.edges),
      layers: data.pwLayers?.map((l) => ({ ...l })),
      diagram: data.pwDiagram ? { ...data.pwDiagram } : undefined,
      guides: data.pwGuides?.map((g) => ({ ...g })),
    };
  } else {
    const src = data.pwPages?.find((p) => p.id === sourcePageId);
    if (!src) return data;
    copy = {
      id: newId,
      title: `${src.title} ${copySuffix}`,
      nodes: deepCloneNodes(src.nodes),
      edges: deepCloneEdges(src.edges),
      layers: src.layers?.map((l) => ({ ...l })),
      camera: src.camera ? { ...src.camera } : undefined,
      diagram: src.diagram ? { ...src.diagram } : undefined,
      guides: src.guides?.map((g) => ({ ...g })),
    };
  }
  return {
    ...data,
    pwPageMeta: primary,
    pwPages: [...(data.pwPages || []), copy],
    pwActivePageId: newId,
  };
}

export function deleteCanvasPageById(
  data: JsonCanvasData,
  pageId: string
): JsonCanvasData {
  const primary = getPrimaryPageMeta(data);
  const pages = data.pwPages || [];
  if (pages.length === 0) return data;

  if (pageId === primary.id) {
    // Promote first secondary page to root to preserve JSON Canvas 1.0 validity
    const [promoted, ...rest] = pages;
    return {
      ...data,
      nodes: promoted.nodes,
      edges: promoted.edges,
      pwLayers: promoted.layers,
      pwDiagram: promoted.diagram ?? data.pwDiagram,
      pwGuides: promoted.guides,
      pwPageMeta: { id: promoted.id, title: promoted.title },
      pwPages: rest,
      pwActivePageId: promoted.id,
    };
  }
  const rest = pages.filter((p) => p.id !== pageId);
  const nextActive =
    data.pwActivePageId === pageId ? primary.id : data.pwActivePageId;
  return {
    ...data,
    pwPages: rest,
    pwActivePageId: nextActive,
  };
}
