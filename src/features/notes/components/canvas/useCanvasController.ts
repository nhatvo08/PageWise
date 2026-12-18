"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  HighlightItem,
  JsonCanvasData,
  JsonCanvasEdge,
  JsonCanvasNode,
  NoteCanvasItem,
  NoteItem,
} from "@/contracts";
import { updateCanvasApi } from "../../api";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import {
  CANVAS_MAX_ZOOM,
  CANVAS_MIN_ZOOM,
  computeNodesBounds,
  type CanvasCamera,
} from "./canvas-geometry";
import {
  alignNodes,
  buildCanvasTemplate,
  distributeNodes,
  fitGroupToInnerNodes,
  layoutCleanGrid,
  layoutHierarchicalTree,
  matchNodeWidth,
  type AlignMode,
  type CanvasTemplateId,
} from "./canvas-layout";
import {
  DEFAULT_CANVAS_PREFS,
  loadCanvasPreferences,
  loadSavedCamera,
  makeCanvasId,
  saveCameraForCanvas,
  saveCanvasPreferences,
  type CanvasPreferences,
  type CanvasToolMode,
} from "./canvas-prefs";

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
  const [data, setData] = useState<JsonCanvasData>(canvas.data);
  const [cam, setCam] = useState<CanvasCamera>(() => {
    return loadSavedCamera(canvas.id) ?? { x: 80, y: 80, zoom: 1 };
  });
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
  const [saveState, setSaveState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [boardSize, setBoardSize] = useState({ width: 960, height: 640 });

  const historyPastRef = useRef<JsonCanvasData[]>([]);
  const historyFutureRef = useRef<JsonCanvasData[]>([]);
  const [historyMeta, setHistoryMeta] = useState({
    canUndo: false,
    canRedo: false,
  });

  const clipboardRef = useRef<{
    nodes: JsonCanvasNode[];
    edges: JsonCanvasEdge[];
  } | null>(null);

  const editVersionRef = useRef(0);
  const savedVersionRef = useRef(0);
  const inFlightRef = useRef<Promise<void> | null>(null);
  const deletedRef = useRef(isDeleted);
  deletedRef.current = isDeleted;
  const onCanvasUpdatedRef = useRef(onCanvasUpdated);
  onCanvasUpdatedRef.current = onCanvasUpdated;
  const canvasPropRef = useRef(canvas);
  canvasPropRef.current = canvas;
  const latestRef = useRef({ id: canvas.id, title, data });
  latestRef.current = { id: canvas.id, title, data };
  const camRef = useRef(cam);
  camRef.current = cam;

  // Sync external updates only when no unsaved local edits exist
  useEffect(() => {
    if (editVersionRef.current === savedVersionRef.current) {
      latestRef.current = {
        id: canvas.id,
        title: canvas.title,
        data: canvas.data,
      };
      setTitle(canvas.title);
      setData(canvas.data);
    }
  }, [canvas.id, canvas.title, canvas.data, canvas.updatedAt]);

  // Persist camera debounced
  useEffect(() => {
    const timer = setTimeout(() => {
      saveCameraForCanvas(canvas.id, cam);
    }, 400);
    return () => clearTimeout(timer);
  }, [canvas.id, cam]);

  const updatePrefs = useCallback((patch: Partial<CanvasPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveCanvasPreferences(next);
      return next;
    });
  }, []);

  const persist = useCallback(async () => {
    if (deletedRef.current) return;
    if (editVersionRef.current <= savedVersionRef.current) return;
    if (inFlightRef.current) return;

    const capturedVersion = editVersionRef.current;
    const s = { ...latestRef.current };
    let saveFailed = false;

    const run = (async () => {
      setSaveState("saving");
      try {
        const { canvas: saved } = await updateCanvasApi(s.id, {
          title: s.title.trim() || "Canvas",
          data: s.data,
        });
        savedVersionRef.current = capturedVersion;
        if (editVersionRef.current === capturedVersion) {
          setSaveState("saved");
        }
        onCanvasUpdatedRef.current(saved);
      } catch {
        saveFailed = true;
        setSaveState("error");
      } finally {
        inFlightRef.current = null;
        if (
          !saveFailed &&
          !deletedRef.current &&
          editVersionRef.current > savedVersionRef.current
        ) {
          void persist();
        }
      }
    })();

    inFlightRef.current = run;
    await run;
  }, []);

  useEffect(() => {
    if (editVersionRef.current <= savedVersionRef.current) return;
    const timer = setTimeout(() => {
      void persist();
    }, 750);
    return () => clearTimeout(timer);
  }, [title, data, persist]);

  // Flush pending edits on unmount / tab switch
  useEffect(() => {
    return () => {
      if (
        !deletedRef.current &&
        editVersionRef.current > savedVersionRef.current
      ) {
        const s = latestRef.current;
        const cleanTitle = s.title.trim() || "Canvas";
        onCanvasUpdatedRef.current({
          ...canvasPropRef.current,
          title: cleanTitle,
          data: s.data,
          updatedAt: Date.now(),
        });
        void fetch(`/api/notes/canvases/${s.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          body: JSON.stringify({ title: cleanTitle, data: s.data }),
        }).catch(() => {});
      }
    };
  }, []);

  const syncHistoryMeta = useCallback(() => {
    setHistoryMeta({
      canUndo: historyPastRef.current.length > 0,
      canRedo: historyFutureRef.current.length > 0,
    });
  }, []);

  const pushHistorySnapshot = useCallback(
    (snapshot: JsonCanvasData) => {
      historyPastRef.current = [...historyPastRef.current.slice(-79), snapshot];
      historyFutureRef.current = [];
      syncHistoryMeta();
    },
    [syncHistoryMeta]
  );

  const mutateData = useCallback(
    (
      updater: (prev: JsonCanvasData) => JsonCanvasData,
      options?: { recordHistory?: boolean }
    ) => {
      const recordHistory = options?.recordHistory ?? true;
      const prev = latestRef.current.data;
      if (recordHistory) {
        pushHistorySnapshot(prev);
      }
      const next = updater(prev);
      latestRef.current.data = next;
      editVersionRef.current += 1;
      setSaveState("idle");
      setData(next);
    },
    [pushHistorySnapshot]
  );

  const handleUndo = useCallback(() => {
    const prev = historyPastRef.current.pop();
    if (!prev) return;
    historyFutureRef.current = [
      ...historyFutureRef.current.slice(-79),
      latestRef.current.data,
    ];
    latestRef.current.data = prev;
    editVersionRef.current += 1;
    setSaveState("idle");
    setData(prev);
    syncHistoryMeta();
  }, [syncHistoryMeta]);

  const handleRedo = useCallback(() => {
    const next = historyFutureRef.current.pop();
    if (!next) return;
    historyPastRef.current = [
      ...historyPastRef.current.slice(-79),
      latestRef.current.data,
    ];
    latestRef.current.data = next;
    editVersionRef.current += 1;
    setSaveState("idle");
    setData(next);
    syncHistoryMeta();
  }, [syncHistoryMeta]);

  const updateTitle = useCallback((nextTitle: string) => {
    latestRef.current.title = nextTitle;
    editVersionRef.current += 1;
    setSaveState("idle");
    setTitle(nextTitle);
  }, []);

  // Camera operations
  const getViewportCenter = useCallback(() => {
    const c = camRef.current;
    return {
      x: Math.round((boardSize.width / 2 - c.x) / c.zoom),
      y: Math.round((boardSize.height / 2 - c.y) / c.zoom),
    };
  }, [boardSize]);

  const zoomCentered = useCallback(
    (factor: number) => {
      const cx = boardSize.width / 2;
      const cy = boardSize.height / 2;
      setCam((prev) => {
        const nextZoom = Math.max(
          CANVAS_MIN_ZOOM,
          Math.min(CANVAS_MAX_ZOOM, prev.zoom * factor)
        );
        const wx = (cx - prev.x) / prev.zoom;
        const wy = (cy - prev.y) / prev.zoom;
        return {
          x: cx - wx * nextZoom,
          y: cy - wy * nextZoom,
          zoom: nextZoom,
        };
      });
    },
    [boardSize]
  );

  const resetZoom = useCallback(() => {
    const cx = boardSize.width / 2;
    const cy = boardSize.height / 2;
    setCam((prev) => {
      const wx = (cx - prev.x) / prev.zoom;
      const wy = (cy - prev.y) / prev.zoom;
      return { x: cx - wx, y: cy - wy, zoom: 1 };
    });
  }, [boardSize]);

  const fitNodesInView = useCallback(
    (nodesToFit: JsonCanvasNode[]) => {
      const bounds = computeNodesBounds(nodesToFit);
      if (!bounds) {
        setCam({ x: 80, y: 80, zoom: 1 });
        return;
      }
      const pad = 120;
      const bw = Math.max(240, bounds.width + pad);
      const bh = Math.max(200, bounds.height + pad);
      const zoom = Math.max(
        0.25,
        Math.min(1.2, Math.min(boardSize.width / bw, boardSize.height / bh))
      );
      const cx = bounds.x + bounds.width / 2;
      const cy = bounds.y + bounds.height / 2;
      setCam({
        x: boardSize.width / 2 - cx * zoom,
        y: boardSize.height / 2 - cy * zoom,
        zoom,
      });
    },
    [boardSize]
  );

  const fitView = useCallback(() => {
    fitNodesInView(latestRef.current.data.nodes);
  }, [fitNodesInView]);

  const zoomToSelection = useCallback(() => {
    const chosen = latestRef.current.data.nodes.filter((n) =>
      selectedNodeIds.has(n.id)
    );
    if (chosen.length > 0) fitNodesInView(chosen);
    else fitView();
  }, [selectedNodeIds, fitNodesInView, fitView]);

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
    [boardSize]
  );

  // Selection helpers
  const selectSingleNode = useCallback((nodeId: string, additive = false) => {
    setSelectedEdgeId(null);
    setEditingEdgeId(null);
    setSelectedNodeIds((prev) => {
      if (!additive) return new Set([nodeId]);
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedNodeIds(new Set());
    setSelectedEdgeId(null);
    setEditingNodeId(null);
    setEditingEdgeId(null);
  }, []);

  // Node creators
  const addTextNodeAt = useCallback(
    (pos?: { x: number; y: number }, text = "", autoEdit = false) => {
      const c = pos ?? getViewportCenter();
      const jitter = pos ? 0 : Math.round((Math.random() - 0.5) * 32);
      const node: JsonCanvasNode = {
        id: makeCanvasId("node"),
        type: "text",
        x: Math.round(c.x - 140 + jitter),
        y: Math.round(c.y - 75 + jitter),
        width: 280,
        height: 150,
        text,
      };
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      setSelectedNodeIds(new Set([node.id]));
      setSelectedEdgeId(null);
      if (autoEdit) setEditingNodeId(node.id);
      return node;
    },
    [getViewportCenter, mutateData]
  );

  const addGroupNodeAt = useCallback(
    (pos?: { x: number; y: number }) => {
      const c = pos ?? getViewportCenter();
      const node: JsonCanvasNode = {
        id: makeCanvasId("grp"),
        type: "group",
        x: Math.round(c.x - 220),
        y: Math.round(c.y - 150),
        width: 440,
        height: 300,
        label: locale === "vi" ? "Nhóm" : "Group",
        color: "5",
      };
      mutateData((prev) => ({ ...prev, nodes: [node, ...prev.nodes] }));
      setSelectedNodeIds(new Set([node.id]));
      setSelectedEdgeId(null);
      return node;
    },
    [getViewportCenter, locale, mutateData]
  );

  const addNoteNodeAt = useCallback(
    (note: NoteItem, pos?: { x: number; y: number }) => {
      const c = pos ?? getViewportCenter();
      const node: JsonCanvasNode = {
        id: makeCanvasId("file"),
        type: "file",
        x: Math.round(c.x - 150),
        y: Math.round(c.y - 100),
        width: 300,
        height: 210,
        file: `${note.title || "Untitled"}.md`,
        pwNoteId: note.id,
      };
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      setSelectedNodeIds(new Set([node.id]));
      setSelectedEdgeId(null);
      return node;
    },
    [getViewportCenter, mutateData]
  );

  const addDocNodeAt = useCallback(
    (doc: VaultDocSummary, pos?: { x: number; y: number }) => {
      const c = pos ?? getViewportCenter();
      const node: JsonCanvasNode = {
        id: makeCanvasId("doc"),
        type: "link",
        x: Math.round(c.x - 140),
        y: Math.round(c.y - 72),
        width: 280,
        height: 145,
        url: `/reader/${doc.id}`,
        label: doc.title,
        color: "2",
        pwDocId: doc.id,
      };
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      setSelectedNodeIds(new Set([node.id]));
      setSelectedEdgeId(null);
      return node;
    },
    [getViewportCenter, mutateData]
  );

  const addHighlightNodeAt = useCallback(
    (hl: HighlightItem, pos?: { x: number; y: number }) => {
      const c = pos ?? getViewportCenter();
      const colorMap: Record<string, string> = {
        yellow: "3",
        green: "4",
        blue: "5",
        pink: "1",
        purple: "6",
      };
      const lines = [
        `> ${hl.selectedText.replace(/\n/g, "\n> ")}`,
        hl.note?.trim() ? `\n${hl.note.trim()}` : "",
      ]
        .filter(Boolean)
        .join("\n");
      const node: JsonCanvasNode = {
        id: makeCanvasId("hl"),
        type: "text",
        x: Math.round(c.x - 150),
        y: Math.round(c.y - 80),
        width: 300,
        height: 165,
        color: colorMap[hl.color] || "3",
        label: `${hl.documentTitle || "Document"} · ${hl.unitLabel || `#${hl.unitIndex}`}`,
        text: lines,
        pwHighlightId: hl.id,
        pwHighlightColor: hl.color,
        pwDocId: hl.documentId,
        pwUnitIndex: hl.unitIndex,
      };
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      setSelectedNodeIds(new Set([node.id]));
      setSelectedEdgeId(null);
      return node;
    },
    [getViewportCenter, mutateData]
  );

  const addLinkNodeAt = useCallback(
    (url: string, label?: string, pos?: { x: number; y: number }) => {
      const c = pos ?? getViewportCenter();
      let cleanLabel = label?.trim() || "";
      if (!cleanLabel) {
        try {
          cleanLabel = new URL(url).hostname.replace(/^www\./, "");
        } catch {
          cleanLabel = url.slice(0, 60);
        }
      }
      const node: JsonCanvasNode = {
        id: makeCanvasId("lnk"),
        type: "link",
        x: Math.round(c.x - 140),
        y: Math.round(c.y - 68),
        width: 280,
        height: 136,
        url,
        label: cleanLabel,
        color: "5",
      };
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      setSelectedNodeIds(new Set([node.id]));
      setSelectedEdgeId(null);
      return node;
    },
    [getViewportCenter, mutateData]
  );

  const addImageNodeAt = useCallback(
    (assetUrl: string, fileName: string, pos?: { x: number; y: number }) => {
      const c = pos ?? getViewportCenter();
      const node: JsonCanvasNode = {
        id: makeCanvasId("img"),
        type: "file",
        x: Math.round(c.x - 160),
        y: Math.round(c.y - 115),
        width: 320,
        height: 230,
        file: fileName,
        label: fileName,
        pwAssetUrl: assetUrl,
      };
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      setSelectedNodeIds(new Set([node.id]));
      setSelectedEdgeId(null);
      return node;
    },
    [getViewportCenter, mutateData]
  );

  // Batch mutations
  const updateNodesByIds = useCallback(
    (
      ids: Set<string>,
      patch: Partial<JsonCanvasNode>,
      recordHistory = true
    ) => {
      mutateData(
        (prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) => (ids.has(n.id) ? { ...n, ...patch } : n)),
        }),
        { recordHistory }
      );
    },
    [mutateData]
  );

  const updateEdgeById = useCallback(
    (edgeId: string, patch: Partial<JsonCanvasEdge>) => {
      mutateData((prev) => ({
        ...prev,
        edges: prev.edges.map((e) =>
          e.id === edgeId ? { ...e, ...patch } : e
        ),
      }));
    },
    [mutateData]
  );

  const deleteSelection = useCallback(() => {
    if (selectedNodeIds.size > 0) {
      const targetIds = new Set(selectedNodeIds);
      mutateData((prev) => ({
        nodes: prev.nodes.filter((n) => !targetIds.has(n.id)),
        edges: prev.edges.filter(
          (ed) => !targetIds.has(ed.fromNode) && !targetIds.has(ed.toNode)
        ),
      }));
      setSelectedNodeIds(new Set());
      setEditingNodeId(null);
    } else if (selectedEdgeId) {
      const targetEdge = selectedEdgeId;
      mutateData((prev) => ({
        ...prev,
        edges: prev.edges.filter((ed) => ed.id !== targetEdge),
      }));
      setSelectedEdgeId(null);
      setEditingEdgeId(null);
    }
  }, [selectedNodeIds, selectedEdgeId, mutateData]);

  const copySelection = useCallback(() => {
    if (selectedNodeIds.size === 0) return false;
    const cur = latestRef.current.data;
    const copiedNodes = cur.nodes.filter((n) => selectedNodeIds.has(n.id));
    if (copiedNodes.length === 0) return false;
    const copiedEdges = cur.edges.filter(
      (e) => selectedNodeIds.has(e.fromNode) && selectedNodeIds.has(e.toNode)
    );
    clipboardRef.current = {
      nodes: copiedNodes.map((n) => ({ ...n })),
      edges: copiedEdges.map((e) => ({ ...e })),
    };
    return true;
  }, [selectedNodeIds]);

  const pasteInternalClipboard = useCallback(
    (offset = 28) => {
      const clip = clipboardRef.current;
      if (!clip || clip.nodes.length === 0) return false;
      const idMap = new Map<string, string>();
      const newNodes = clip.nodes.map((n) => {
        const newId = makeCanvasId(n.type === "group" ? "grp" : "node");
        idMap.set(n.id, newId);
        return {
          ...n,
          id: newId,
          x: n.x + offset,
          y: n.y + offset,
          pwLocked: false,
        };
      });
      const newEdges = clip.edges
        .filter((e) => idMap.has(e.fromNode) && idMap.has(e.toNode))
        .map((e) => ({
          ...e,
          id: makeCanvasId("edge"),
          fromNode: idMap.get(e.fromNode)!,
          toNode: idMap.get(e.toNode)!,
        }));

      mutateData((prev) => ({
        nodes: [...prev.nodes, ...newNodes],
        edges: [...prev.edges, ...newEdges],
      }));
      setSelectedNodeIds(new Set(newNodes.map((n) => n.id)));
      setSelectedEdgeId(null);
      // Cascade offset for subsequent pastes
      clipboardRef.current = { nodes: newNodes, edges: newEdges };
      return true;
    },
    [mutateData]
  );

  const duplicateSelection = useCallback(() => {
    if (copySelection()) {
      pasteInternalClipboard(28);
    }
  }, [copySelection, pasteInternalClipboard]);

  const nudgeSelection = useCallback(
    (dx: number, dy: number) => {
      if (selectedNodeIds.size === 0) return;
      mutateData((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) =>
          selectedNodeIds.has(n.id) && !n.pwLocked
            ? { ...n, x: n.x + dx, y: n.y + dy }
            : n
        ),
      }));
    },
    [selectedNodeIds, mutateData]
  );

  const groupSelection = useCallback(() => {
    const chosen = latestRef.current.data.nodes.filter(
      (n) => selectedNodeIds.has(n.id) && n.type !== "group"
    );
    const bounds = computeNodesBounds(chosen);
    if (!bounds) return;
    const pad = 32;
    const headerPad = 46;
    const grp: JsonCanvasNode = {
      id: makeCanvasId("grp"),
      type: "group",
      x: Math.round(bounds.x - pad),
      y: Math.round(bounds.y - headerPad),
      width: Math.round(bounds.width + pad * 2),
      height: Math.round(bounds.height + headerPad + pad),
      label: locale === "vi" ? "Nhóm mới" : "New Group",
      color: "5",
    };
    mutateData((prev) => ({ ...prev, nodes: [grp, ...prev.nodes] }));
    setSelectedNodeIds(new Set([grp.id]));
  }, [selectedNodeIds, locale, mutateData]);

  const reorderZ = useCallback(
    (dir: "front" | "back") => {
      if (selectedNodeIds.size === 0) return;
      mutateData((prev) => {
        const zValues = prev.nodes.map((n) => n.pwZIndex ?? 0);
        const maxZ = Math.max(0, ...zValues);
        const minZ = Math.min(0, ...zValues);
        return {
          ...prev,
          nodes: prev.nodes.map((n) => {
            if (!selectedNodeIds.has(n.id)) return n;
            return {
              ...n,
              pwZIndex: dir === "front" ? maxZ + 1 : minZ - 1,
            };
          }),
        };
      });
    },
    [selectedNodeIds, mutateData]
  );

  const applyAlign = useCallback(
    (mode: AlignMode) => {
      mutateData((prev) => ({
        ...prev,
        nodes: alignNodes(prev.nodes, selectedNodeIds, mode),
      }));
    },
    [selectedNodeIds, mutateData]
  );

  const applyDistribute = useCallback(
    (axis: "horizontal" | "vertical") => {
      mutateData((prev) => ({
        ...prev,
        nodes: distributeNodes(prev.nodes, selectedNodeIds, axis),
      }));
    },
    [selectedNodeIds, mutateData]
  );

  const applyMatchWidth = useCallback(() => {
    mutateData((prev) => ({
      ...prev,
      nodes: matchNodeWidth(prev.nodes, selectedNodeIds),
    }));
  }, [selectedNodeIds, mutateData]);

  const applyFitGroup = useCallback(
    (groupId: string) => {
      mutateData((prev) => ({
        ...prev,
        nodes: fitGroupToInnerNodes(prev.nodes, groupId),
      }));
    },
    [mutateData]
  );

  const applyAutoLayout = useCallback(
    (kind: "tree-tb" | "tree-lr" | "grid") => {
      const targetIds =
        selectedNodeIds.size >= 2 ? selectedNodeIds : undefined;
      mutateData((prev) => {
        if (kind === "grid") return layoutCleanGrid(prev, targetIds);
        return layoutHierarchicalTree(
          prev,
          kind === "tree-tb" ? "TB" : "LR",
          targetIds
        );
      });
      setTimeout(() => {
        fitNodesInView(latestRef.current.data.nodes);
      }, 30);
    },
    [selectedNodeIds, mutateData, fitNodesInView]
  );

  const applyTemplate = useCallback(
    (templateId: CanvasTemplateId) => {
      const center = getViewportCenter();
      const origin = { x: center.x - 360, y: center.y - 220 };
      const tpl = buildCanvasTemplate(templateId, locale, origin, makeCanvasId);
      mutateData((prev) => ({
        nodes: [...prev.nodes, ...tpl.nodes],
        edges: [...prev.edges, ...tpl.edges],
      }));
      setSelectedNodeIds(new Set(tpl.nodes.map((n) => n.id)));
      setTimeout(() => {
        fitNodesInView(tpl.nodes);
      }, 40);
    },
    [getViewportCenter, locale, mutateData, fitNodesInView]
  );

  return {
    title,
    updateTitle,
    data,
    cam,
    setCam,
    camRef,
    prefs: prefs ?? DEFAULT_CANVAS_PREFS,
    updatePrefs,
    toolMode,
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
    pushHistorySnapshot,
    mutateData,
    handleUndo,
    handleRedo,
    latestRef,
    getViewportCenter,
    zoomCentered,
    resetZoom,
    fitView,
    fitNodesInView,
    zoomToSelection,
    panToWorld,
    selectSingleNode,
    clearSelection,
    addTextNodeAt,
    addGroupNodeAt,
    addNoteNodeAt,
    addDocNodeAt,
    addHighlightNodeAt,
    addLinkNodeAt,
    addImageNodeAt,
    updateNodesByIds,
    updateEdgeById,
    deleteSelection,
    copySelection,
    pasteInternalClipboard,
    duplicateSelection,
    nudgeSelection,
    groupSelection,
    reorderZ,
    applyAlign,
    applyDistribute,
    applyMatchWidth,
    applyFitGroup,
    applyAutoLayout,
    applyTemplate,
  };
}

export type CanvasController = ReturnType<typeof useCanvasController>;
