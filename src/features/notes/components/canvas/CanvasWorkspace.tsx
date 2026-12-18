"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type {
  HighlightItem,
  JsonCanvasEdge,
  JsonCanvasNode,
  NoteCanvasItem,
  NoteItem,
} from "@/contracts";
import {
  createNoteApi,
  updateNoteApi,
  uploadNoteImageApi,
} from "../../api";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import {
  canvasToMarkdownOutline,
  canvasToSvgString,
  downloadCanvasPng,
  triggerBlobDownload,
} from "./canvas-export";
import {
  computeNodesBounds,
  getEffectiveNodeHeight,
} from "./canvas-geometry";
import { makeCanvasId } from "./canvas-prefs";
import { CanvasAiPopover } from "./CanvasAiPopover";
import {
  CanvasContextMenu,
  type CanvasContextMenuState,
} from "./CanvasContextMenu";
import {
  CanvasFloatingDock,
  type CanvasDockPickerMode,
} from "./CanvasFloatingDock";
import { CanvasMinimap } from "./CanvasMinimap";
import { CanvasSearchBar } from "./CanvasSearchBar";
import { CanvasSelectionToolbar } from "./CanvasSelectionToolbar";
import { CanvasStage } from "./CanvasStage";
import { CanvasTopBar } from "./CanvasTopBar";
import { useCanvasController } from "./useCanvasController";

interface CanvasWorkspaceProps {
  canvas: NoteCanvasItem;
  notes: NoteItem[];
  documents: VaultDocSummary[];
  highlights?: HighlightItem[];
  isDeleted?: boolean;
  onCanvasUpdated: (canvas: NoteCanvasItem) => void;
  onNoteUpdated?: (note: NoteItem) => void;
  onNoteCreated?: (note: NoteItem) => void;
  onOpenNote: (note: NoteItem) => void;
  onOpenDocument: (docId: string, unitIndex?: number) => void;
}

export function CanvasWorkspace({
  canvas,
  notes,
  documents,
  highlights = [],
  isDeleted = false,
  onCanvasUpdated,
  onNoteUpdated,
  onNoteCreated,
  onOpenNote,
  onOpenDocument,
}: CanvasWorkspaceProps) {
  const { t, locale } = useApp();
  const boardRef = useRef<HTMLDivElement | null>(null);

  const ctrl = useCanvasController({
    canvas,
    isDeleted,
    locale,
    onCanvasUpdated,
  });
  const ctrlRef = useRef(ctrl);
  ctrlRef.current = ctrl;

  const [pickerMode, setPickerMode] = useState<CanvasDockPickerMode>(null);
  const [contextMenu, setContextMenu] = useState<CanvasContextMenuState | null>(
    null
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchIdx, setSearchIdx] = useState(0);
  const [aiOpen, setAiOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 2800);
  }, []);

  const noteMap = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes]);
  const highlightMap = useMemo(
    () => new Map(highlights.map((h) => [h.id, h])),
    [highlights]
  );

  // Search matches across cards & embedded notes
  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return ctrl.data.nodes.filter((n) => {
      const linked = n.pwNoteId ? noteMap.get(n.pwNoteId) : undefined;
      const haystack = [
        n.label || "",
        n.text || "",
        n.file || "",
        n.url || "",
        linked?.title || "",
        linked?.content || "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [ctrl.data.nodes, noteMap, searchQuery]);

  const searchMatchIds = useMemo(
    () => new Set(searchMatches.map((n) => n.id)),
    [searchMatches]
  );
  const safeSearchIdx =
    searchMatches.length > 0 ? searchIdx % searchMatches.length : 0;
  const activeSearchNode = searchMatches[safeSearchIdx] ?? null;

  const focusSearchNode = useCallback(
    (node: JsonCanvasNode | undefined) => {
      if (!node) return;
      ctrl.setSelectedNodeIds(new Set([node.id]));
      ctrl.setSelectedEdgeId(null);
      ctrl.panToWorld(
        node.x + node.width / 2,
        node.y + getEffectiveNodeHeight(node) / 2,
        Math.max(0.85, Math.min(1.2, ctrl.camRef.current.zoom))
      );
    },
    [ctrl]
  );

  // Image upload helper (paste, drag-drop, or dock button)
  const handleUploadImageFile = useCallback(
    async (file: File, pos?: { x: number; y: number }) => {
      showToast(t("uploadingImage"));
      try {
        const asset = await uploadNoteImageApi(file);
        ctrl.addImageNodeAt(asset.url, asset.fileName, pos);
      } catch {
        showToast(t("imageUploadFailed"));
      }
    },
    [ctrl, showToast, t]
  );

  // Save inline edits on an embedded Vault Note card
  const handleSaveLinkedNote = useCallback(
    async (noteId: string, content: string) => {
      try {
        const { note } = await updateNoteApi(noteId, { content });
        onNoteUpdated?.(note);
      } catch {
        // non-blocking; retry on next edit
      }
    },
    [onNoteUpdated]
  );

  // Convert Text Card -> Vault Note
  const handleConvertTextToNote = useCallback(
    async (node: JsonCanvasNode) => {
      const text = (node.text || "").trim();
      const firstLine = text
        .split(/\r?\n/)
        .map((l) => l.replace(/^#+\s*/, "").trim())
        .find(Boolean);
      const noteTitle = firstLine
        ? firstLine.slice(0, 80)
        : locale === "vi"
          ? "Ghi chú từ Canvas"
          : "Canvas Note";
      try {
        const { note } = await createNoteApi({
          title: noteTitle,
          content: text,
          folderId: canvas.folderId ?? null,
        });
        onNoteCreated?.(note);
        ctrl.updateNodesByIds(new Set([node.id]), {
          type: "file",
          file: `${note.title}.md`,
          pwNoteId: note.id,
          text: undefined,
        });
        showToast(t("savedToNote"));
      } catch {
        showToast(locale === "vi" ? "Không thể lưu ghi chú" : "Failed to save note");
      }
    },
    [canvas.folderId, ctrl, locale, onNoteCreated, showToast, t]
  );

  // Detach Vault Note Card -> Standalone Text Card
  const handleDetachNoteToText = useCallback(
    (node: JsonCanvasNode) => {
      const linked = node.pwNoteId ? noteMap.get(node.pwNoteId) : undefined;
      ctrl.updateNodesByIds(new Set([node.id]), {
        type: "text",
        text: linked?.content || "",
        file: undefined,
        pwNoteId: undefined,
      });
    },
    [ctrl, noteMap]
  );

  // Export actions
  const readThemeColors = () => {
    const cs = getComputedStyle(document.documentElement);
    return {
      bg: cs.getPropertyValue("--bg-primary").trim() || "#0f172a",
      cardBg: cs.getPropertyValue("--bg-elevated").trim() || "#1e293b",
      border: cs.getPropertyValue("--border-strong").trim() || "#475569",
      text: cs.getPropertyValue("--text-primary").trim() || "#f8fafc",
      muted: cs.getPropertyValue("--text-muted").trim() || "#94a3b8",
      accent: cs.getPropertyValue("--accent").trim() || "#6366f1",
    };
  };

  const safeFileBase = (ctrl.title || "canvas")
    .replace(/[\\/:*?"<>|]+/g, "_")
    .trim() || "canvas";

  const handleExportJson = () => {
    triggerBlobDownload(
      JSON.stringify(ctrl.data, null, 2),
      `${safeFileBase}.canvas`,
      "application/json"
    );
  };

  const handleExportMarkdown = () => {
    const md = canvasToMarkdownOutline(ctrl.title, ctrl.data, noteMap);
    triggerBlobDownload(md, `${safeFileBase}.md`, "text/markdown;charset=utf-8");
  };

  const handleExportToVaultNote = async () => {
    const md = canvasToMarkdownOutline(ctrl.title, ctrl.data, noteMap);
    try {
      const { note } = await createNoteApi({
        title: `${ctrl.title || "Canvas"} (Outline)`,
        content: md,
        folderId: canvas.folderId ?? null,
      });
      onNoteCreated?.(note);
      showToast(t("savedToNote"));
    } catch {
      showToast(locale === "vi" ? "Không thể lưu ghi chú" : "Failed to save note");
    }
  };

  const handleExportSvg = () => {
    const { svg } = canvasToSvgString(ctrl.data, noteMap, readThemeColors());
    triggerBlobDownload(svg, `${safeFileBase}.svg`, "image/svg+xml;charset=utf-8");
  };

  const handleExportPng = async () => {
    try {
      const { svg, width, height } = canvasToSvgString(
        ctrl.data,
        noteMap,
        readThemeColors()
      );
      await downloadCanvasPng(svg, width, height, `${safeFileBase}.png`);
    } catch {
      showToast(locale === "vi" ? "Xuất PNG thất bại" : "PNG export failed");
    }
  };

  const searchOpenRef = useRef(searchOpen);
  searchOpenRef.current = searchOpen;
  const handleUploadImageFileRef = useRef(handleUploadImageFile);
  handleUploadImageFileRef.current = handleUploadImageFile;

  // Global keyboard shortcuts & Space pan
  useEffect(() => {
    const isEditableTarget = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      const tag = el?.tagName?.toLowerCase();
      return (
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        Boolean(el?.isContentEditable) ||
        Boolean(el?.closest?.("[contenteditable='true']"))
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const currentCtrl = ctrlRef.current;
      const inEdit = isEditableTarget(e.target);
      const key = e.key.toLowerCase();

      if ((e.metaKey || e.ctrlKey) && key === "s") {
        if (!inEdit || boardRef.current?.contains(e.target as Node)) {
          e.preventDefault();
          void currentCtrl.persist();
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && key === "f") {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }

      if (e.key === "Escape") {
        setPickerMode(null);
        setContextMenu(null);
        setAiOpen(false);
        if (searchOpenRef.current) {
          setSearchOpen(false);
          setSearchQuery("");
          return;
        }
        if (!inEdit) currentCtrl.clearSelection();
        return;
      }

      if (inEdit) return;

      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        currentCtrl.setSpacePanning(true);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && key === "z") {
        e.preventDefault();
        if (e.shiftKey) currentCtrl.handleRedo();
        else currentCtrl.handleUndo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && key === "y") {
        e.preventDefault();
        currentCtrl.handleRedo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && key === "a") {
        e.preventDefault();
        currentCtrl.setSelectedNodeIds(
          new Set(currentCtrl.latestRef.current.data.nodes.map((n) => n.id))
        );
        currentCtrl.setSelectedEdgeId(null);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && key === "c") {
        if (currentCtrl.copySelection()) e.preventDefault();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && key === "d") {
        e.preventDefault();
        currentCtrl.duplicateSelection();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && key === "g") {
        if (currentCtrl.selectedNodeIds.size >= 1) {
          e.preventDefault();
          currentCtrl.groupSelection();
        }
        return;
      }
      if ((e.metaKey || e.ctrlKey) && key === "0") {
        e.preventDefault();
        currentCtrl.resetZoom();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && key === "1") {
        e.preventDefault();
        currentCtrl.fitView();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && key === "2") {
        e.preventDefault();
        currentCtrl.zoomToSelection();
        return;
      }

      if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        if (key === "v") {
          currentCtrl.setToolMode("select");
          return;
        }
        if (key === "h") {
          currentCtrl.setToolMode("pan");
          return;
        }
        if (e.key === "Enter" && currentCtrl.selectedNodeIds.size === 1) {
          const id = Array.from(currentCtrl.selectedNodeIds)[0];
          const target = currentCtrl.latestRef.current.data.nodes.find(
            (n) => n.id === id
          );
          if (target && (target.type === "text" || target.pwNoteId)) {
            e.preventDefault();
            currentCtrl.setEditingNodeId(id);
          }
          return;
        }
        if (e.key === "Delete" || e.key === "Backspace") {
          if (currentCtrl.selectedNodeIds.size > 0 || currentCtrl.selectedEdgeId) {
            e.preventDefault();
            currentCtrl.deleteSelection();
          }
          return;
        }
        const step = e.shiftKey ? 20 : 4;
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          currentCtrl.nudgeSelection(-step, 0);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          currentCtrl.nudgeSelection(step, 0);
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          currentCtrl.nudgeSelection(0, -step);
        } else if (e.key === "ArrowDown") {
          e.preventDefault();
          currentCtrl.nudgeSelection(0, step);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") ctrlRef.current.setSpacePanning(false);
    };

    const onBlur = () => {
      ctrlRef.current.setSpacePanning(false);
    };

    const onPaste = (e: ClipboardEvent) => {
      if (isEditableTarget(e.target)) return;
      const currentCtrl = ctrlRef.current;
      const items = Array.from(e.clipboardData?.items || []);
      const imgItem = items.find((it) => it.type.startsWith("image/"));
      if (imgItem) {
        const file = imgItem.getAsFile();
        if (file) {
          e.preventDefault();
          void handleUploadImageFileRef.current(file);
          return;
        }
      }

      const text = e.clipboardData?.getData("text/plain")?.trim() || "";
      if (text) {
        e.preventDefault();
        if (/^https?:\/\/\S+$/i.test(text)) {
          currentCtrl.addLinkNodeAt(text);
        } else {
          currentCtrl.addTextNodeAt(undefined, text, false);
        }
        return;
      }

      if (currentCtrl.pasteInternalClipboard()) {
        e.preventDefault();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("paste", onPaste);
    };
  }, []);

  const selectedNodes = useMemo(
    () => ctrl.data.nodes.filter((n) => ctrl.selectedNodeIds.has(n.id)),
    [ctrl.data.nodes, ctrl.selectedNodeIds]
  );

  // Place AI Synthesized card to the right of selection & link edges
  const handleAiSynthesizeResult = (res: {
    title: string;
    markdown: string;
    edgeLabel: string;
  }) => {
    const bounds = computeNodesBounds(selectedNodes) ?? {
      x: 120,
      y: 120,
      width: 280,
      height: 150,
    };
    const synthNode: JsonCanvasNode = {
      id: makeCanvasId("ai"),
      type: "text",
      x: Math.round(bounds.x + bounds.width + 90),
      y: Math.round(bounds.y + Math.max(0, (bounds.height - 220) / 2)),
      width: 340,
      height: 240,
      color: "6",
      text: `### ${res.title}\n\n${res.markdown}`,
    };
    const newEdges: JsonCanvasEdge[] = selectedNodes
      .filter((n) => n.type !== "group")
      .slice(0, 8)
      .map((src) => ({
        id: makeCanvasId("edge"),
        fromNode: src.id,
        fromSide: "right",
        toNode: synthNode.id,
        toSide: "left",
        toEnd: "arrow",
        color: "6",
        label: res.edgeLabel,
      }));
    ctrl.mutateData((prev) => ({
      nodes: [...prev.nodes, synthNode],
      edges: [...prev.edges, ...newEdges],
    }));
    ctrl.setSelectedNodeIds(new Set([synthNode.id]));
  };

  // Place AI Expand child cards stacked cleanly to the right of anchor node
  const handleAiExpandResult = (
    branches: Array<{
      title: string;
      markdown: string;
      edgeLabel?: string;
      color?: string;
    }>
  ) => {
    const bounds = computeNodesBounds(selectedNodes) ?? {
      x: 120,
      y: 120,
      width: 280,
      height: 150,
    };
    const anchor = selectedNodes[0];
    const cardW = 280;
    const cardH = 155;
    const gap = 24;
    const totalH = branches.length * cardH + (branches.length - 1) * gap;
    const startY = Math.round(bounds.y + bounds.height / 2 - totalH / 2);
    const startX = Math.round(bounds.x + bounds.width + 100);

    const createdNodes: JsonCanvasNode[] = [];
    const createdEdges: JsonCanvasEdge[] = [];

    branches.forEach((b, idx) => {
      const id = makeCanvasId("ai");
      createdNodes.push({
        id,
        type: "text",
        x: startX,
        y: startY + idx * (cardH + gap),
        width: cardW,
        height: cardH,
        color: b.color || "4",
        text: b.markdown.startsWith("#")
          ? b.markdown
          : `### ${b.title}\n\n${b.markdown}`,
      });
      if (anchor) {
        createdEdges.push({
          id: makeCanvasId("edge"),
          fromNode: anchor.id,
          fromSide: "right",
          toNode: id,
          toSide: "left",
          toEnd: "arrow",
          label: b.edgeLabel || undefined,
        });
      }
    });

    ctrl.mutateData((prev) => ({
      nodes: [...prev.nodes, ...createdNodes],
      edges: [...prev.edges, ...createdEdges],
    }));
    ctrl.setSelectedNodeIds(new Set(createdNodes.map((n) => n.id)));
  };

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden">
      <CanvasStage
        ctrl={ctrl}
        boardRef={boardRef}
        noteMap={noteMap}
        highlightMap={highlightMap}
        searchMatchIds={searchMatchIds}
        activeSearchMatchId={activeSearchNode?.id ?? null}
        onDismissPopovers={() => {
          setPickerMode(null);
          setContextMenu(null);
        }}
        onOpenContextMenu={(m) => {
          setPickerMode(null);
          setContextMenu(m);
        }}
        onSaveLinkedNote={(id, content) => void handleSaveLinkedNote(id, content)}
        onUploadImageFile={(file, pos) => void handleUploadImageFile(file, pos)}
        onOpenNote={onOpenNote}
        onOpenDocument={onOpenDocument}
        onApplyTemplate={ctrl.applyTemplate}
      />

      <CanvasTopBar
        title={ctrl.title}
        saveState={ctrl.saveState}
        canUndo={ctrl.historyMeta.canUndo}
        canRedo={ctrl.historyMeta.canRedo}
        searchOpen={searchOpen}
        onTitleChange={ctrl.updateTitle}
        onRetrySave={() => void ctrl.persist()}
        onUndo={ctrl.handleUndo}
        onRedo={ctrl.handleRedo}
        onToggleSearch={() => {
          setSearchOpen((v) => !v);
          setSearchIdx(0);
        }}
        onAutoLayout={ctrl.applyAutoLayout}
        onApplyTemplate={ctrl.applyTemplate}
        onExportJson={handleExportJson}
        onExportMarkdown={handleExportMarkdown}
        onExportToVaultNote={() => void handleExportToVaultNote()}
        onExportSvg={handleExportSvg}
        onExportPng={() => void handleExportPng()}
      />

      <CanvasSearchBar
        open={searchOpen}
        query={searchQuery}
        matchCount={searchMatches.length}
        activeIndex={safeSearchIdx}
        onQueryChange={(q) => {
          setSearchQuery(q);
          setSearchIdx(0);
        }}
        onNext={() => {
          if (searchMatches.length === 0) return;
          const next = (safeSearchIdx + 1) % searchMatches.length;
          setSearchIdx(next);
          focusSearchNode(searchMatches[next]);
        }}
        onPrev={() => {
          if (searchMatches.length === 0) return;
          const prev =
            (safeSearchIdx - 1 + searchMatches.length) % searchMatches.length;
          setSearchIdx(prev);
          focusSearchNode(searchMatches[prev]);
        }}
        onClose={() => {
          setSearchOpen(false);
          setSearchQuery("");
        }}
      />

      <CanvasSelectionToolbar
        nodes={ctrl.data.nodes}
        edges={ctrl.data.edges}
        selectedNodeIds={ctrl.selectedNodeIds}
        selectedEdgeId={ctrl.selectedEdgeId}
        cam={ctrl.cam}
        boardSize={ctrl.boardSize}
        noteMap={noteMap}
        onColorNodes={(color) =>
          ctrl.updateNodesByIds(ctrl.selectedNodeIds, { color })
        }
        onStartEditNode={(id) => ctrl.setEditingNodeId(id)}
        onConvertTextToNote={(node) => void handleConvertTextToNote(node)}
        onDetachNoteToText={handleDetachNoteToText}
        onToggleCollapse={(node) =>
          ctrl.updateNodesByIds(new Set([node.id]), {
            pwCollapsed: !node.pwCollapsed,
          })
        }
        onToggleLock={() => {
          const anyLocked = selectedNodes.some((n) => n.pwLocked);
          ctrl.updateNodesByIds(ctrl.selectedNodeIds, {
            pwLocked: !anyLocked,
          });
        }}
        onDuplicate={ctrl.duplicateSelection}
        onGroupSelection={ctrl.groupSelection}
        onFitGroup={ctrl.applyFitGroup}
        onReorderZ={ctrl.reorderZ}
        onAlign={ctrl.applyAlign}
        onDistribute={ctrl.applyDistribute}
        onMatchWidth={ctrl.applyMatchWidth}
        onOpenNote={onOpenNote}
        onOpenDocument={onOpenDocument}
        onUpdateEdge={ctrl.updateEdgeById}
        onEditEdgeLabel={(id) => ctrl.setEditingEdgeId(id)}
        onOpenAi={() => setAiOpen((v) => !v)}
        onDelete={ctrl.deleteSelection}
      />

      <CanvasAiPopover
        open={aiOpen}
        canvasTitle={ctrl.title}
        selectedNodes={selectedNodes}
        noteMap={noteMap}
        documents={documents}
        onClose={() => setAiOpen(false)}
        onSynthesizeResult={handleAiSynthesizeResult}
        onExpandResult={handleAiExpandResult}
      />

      <CanvasContextMenu
        menu={contextMenu}
        selectedCount={ctrl.selectedNodeIds.size}
        boardSize={ctrl.boardSize}
        onClose={() => setContextMenu(null)}
        onAddTextAt={(pos) => ctrl.addTextNodeAt(pos, "", true)}
        onAddGroupAt={(pos) => ctrl.addGroupNodeAt(pos)}
        onPaste={() => ctrl.pasteInternalClipboard()}
        onSelectAll={() =>
          ctrl.setSelectedNodeIds(new Set(ctrl.data.nodes.map((n) => n.id)))
        }
        onFitView={ctrl.fitView}
        onAutoLayoutGrid={() => ctrl.applyAutoLayout("grid")}
        onEditNode={(id) => ctrl.setEditingNodeId(id)}
        onConvertTextToNote={(node) => void handleConvertTextToNote(node)}
        onCopy={ctrl.copySelection}
        onDuplicate={ctrl.duplicateSelection}
        onGroupSelection={ctrl.groupSelection}
        onToggleLock={() => {
          const anyLocked = selectedNodes.some((n) => n.pwLocked);
          ctrl.updateNodesByIds(ctrl.selectedNodeIds, {
            pwLocked: !anyLocked,
          });
        }}
        onReorderZ={ctrl.reorderZ}
        onOpenAi={() => setAiOpen(true)}
        onEditEdgeLabel={(id) => ctrl.setEditingEdgeId(id)}
        onReverseEdge={(edge) =>
          ctrl.updateEdgeById(edge.id, {
            fromNode: edge.toNode,
            fromSide: edge.toSide,
            toNode: edge.fromNode,
            toSide: edge.fromSide,
          })
        }
        onDelete={ctrl.deleteSelection}
      />

      <CanvasFloatingDock
        toolMode={ctrl.toolMode}
        prefs={ctrl.prefs}
        zoom={ctrl.cam.zoom}
        hasSelection={ctrl.selectedNodeIds.size > 0}
        notes={notes}
        documents={documents}
        highlights={highlights}
        pickerMode={pickerMode}
        onSetPickerMode={setPickerMode}
        onSetToolMode={ctrl.setToolMode}
        onUpdatePrefs={ctrl.updatePrefs}
        onAddText={() => ctrl.addTextNodeAt(undefined, "", true)}
        onAddGroup={() => ctrl.addGroupNodeAt()}
        onPickNote={(note) => ctrl.addNoteNodeAt(note)}
        onPickDoc={(doc) => ctrl.addDocNodeAt(doc)}
        onPickHighlight={(hl) => ctrl.addHighlightNodeAt(hl)}
        onAddLink={(url) => ctrl.addLinkNodeAt(url)}
        onUploadImageFile={(file) => void handleUploadImageFile(file)}
        onZoomIn={() => ctrl.zoomCentered(1.18)}
        onZoomOut={() => ctrl.zoomCentered(0.85)}
        onResetZoom={ctrl.resetZoom}
        onFitView={ctrl.fitView}
        onZoomSelection={ctrl.zoomToSelection}
      />

      {ctrl.prefs.showMinimap && (
        <CanvasMinimap
          nodes={ctrl.data.nodes}
          selectedNodeIds={ctrl.selectedNodeIds}
          cam={ctrl.cam}
          viewport={ctrl.boardSize}
          onNavigateWorld={(wx, wy) => ctrl.panToWorld(wx, wy)}
        />
      )}

      {toast && (
        <div
          className="pointer-events-none absolute top-14 left-1/2 z-50 -translate-x-1/2 rounded-xl border px-3 py-1.5 text-xs font-medium shadow-lg"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--accent)",
            color: "var(--text-primary)",
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
