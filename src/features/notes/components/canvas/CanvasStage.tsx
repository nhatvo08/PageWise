"use client";

import { useEffect, useRef, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type {
  HighlightItem,
  JsonCanvasEdge,
  JsonCanvasNode,
  JsonCanvasSide,
  NoteItem,
} from "@/contracts";
import { pickAutoSides } from "./canvas-colors";
import {
  CANVAS_MAX_ZOOM,
  CANVAS_MIN_ZOOM,
  computeDragSnap,
  computeNodesBounds,
  computeResizeRect,
  getContainedNodeIds,
  getEffectiveNodeHeight,
  hitTestMarquee,
  normalizeRect,
  pickClosestSideOnNode,
  pickDynamicSideFromVector,
  screenToWorld,
  type ResizeHandle,
  type SnapGuideLine,
  type WorldRect,
} from "./canvas-geometry";
import { makeCanvasId } from "./canvas-prefs";
import { CanvasEdgesLayer, type DraftConnection } from "./CanvasEdgesLayer";
import {
  CanvasEmptyState,
  CanvasGridBackground,
  CanvasGuidesWorldLayer,
} from "./CanvasGuidesOverlay";
import { CanvasNodeCard } from "./CanvasNodeCard";
import type { CanvasContextMenuState } from "./CanvasContextMenu";
import type { CanvasTemplateId } from "./canvas-layout";
import type { CanvasController } from "./useCanvasController";

interface CanvasStageProps {
  ctrl: CanvasController;
  boardRef: React.RefObject<HTMLDivElement | null>;
  noteMap: Map<string, NoteItem>;
  highlightMap: Map<string, HighlightItem>;
  searchMatchIds: Set<string>;
  activeSearchMatchId: string | null;
  onDismissPopovers: () => void;
  onOpenContextMenu: (menu: CanvasContextMenuState) => void;
  onSaveLinkedNote: (noteId: string, content: string) => void;
  onUploadImageFile: (file: File, pos?: { x: number; y: number }) => void;
  onOpenNote?: (note: NoteItem) => void;
  onOpenDocument?: (docId: string, unitIndex?: number) => void;
  onApplyTemplate: (templateId: CanvasTemplateId) => void;
}

type StageInteraction =
  | {
      kind: "pan";
      startX: number;
      startY: number;
      camX: number;
      camY: number;
    }
  | {
      kind: "marquee";
      startWorldX: number;
      startWorldY: number;
      additive: boolean;
      baseSelection: Set<string>;
    }
  | {
      kind: "drag";
      startX: number;
      startY: number;
      origPositions: Map<string, { x: number; y: number }>;
      draggedIds: Set<string>;
      moved: boolean;
      altClonePending: boolean;
    }
  | {
      kind: "resize";
      nodeId: string;
      handle: ResizeHandle;
      startX: number;
      startY: number;
      origRect: WorldRect;
      moved: boolean;
    };

export function CanvasStage({
  ctrl,
  boardRef,
  noteMap,
  highlightMap,
  searchMatchIds,
  activeSearchMatchId,
  onDismissPopovers,
  onOpenContextMenu,
  onSaveLinkedNote,
  onUploadImageFile,
  onOpenNote,
  onOpenDocument,
  onApplyTemplate,
}: CanvasStageProps) {
  const { t } = useApp();
  const [draftConn, setDraftConn] = useState<DraftConnection | null>(null);
  const [guides, setGuides] = useState<SnapGuideLine[]>([]);
  const [marquee, setMarquee] = useState<WorldRect | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const interactionRef = useRef<StageInteraction | null>(null);
  const draftConnRef = useRef<DraftConnection | null>(null);
  draftConnRef.current = draftConn;
  const ctrlRef = useRef(ctrl);
  ctrlRef.current = ctrl;
  const prefsRef = useRef(ctrl.prefs);
  prefsRef.current = ctrl.prefs;

  // Observe board size for accurate minimap, centering & clamped popovers
  useEffect(() => {
    const el = boardRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r && r.width > 0 && r.height > 0) {
        ctrlRef.current.setBoardSize({ width: r.width, height: r.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [boardRef]);

  // Native non-passive wheel listener supporting Mouse (wheel=zoom) & Trackpad (wheel=pan, ctrl=zoom)
  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;

    const canAncestorScroll = (target: EventTarget | null, deltaY: number) => {
      let cur = target instanceof HTMLElement ? target : null;
      while (cur && cur !== el) {
        const style = window.getComputedStyle(cur);
        const overflowY = style.overflowY;
        const scrollable =
          (overflowY === "auto" || overflowY === "scroll") &&
          cur.scrollHeight > cur.clientHeight + 1;
        if (scrollable) {
          if (deltaY < 0 && cur.scrollTop > 0) return true;
          if (
            deltaY > 0 &&
            cur.scrollTop + cur.clientHeight < cur.scrollHeight - 1
          ) {
            return true;
          }
          if (
            cur.tagName === "TEXTAREA" ||
            cur.hasAttribute("data-canvas-scroll")
          ) {
            return true;
          }
        }
        cur = cur.parentElement;
      }
      return false;
    };

    const onWheel = (e: WheelEvent) => {
      const isZoomGesture =
        e.ctrlKey ||
        e.metaKey ||
        (prefsRef.current.inputMode === "mouse" && !e.shiftKey);

      if (isZoomGesture) {
        if (!e.ctrlKey && !e.metaKey && canAncestorScroll(e.target, e.deltaY)) {
          return;
        }
        e.preventDefault();
        const rect = el.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const intensity = Math.min(0.22, Math.abs(e.deltaY) * 0.0022);
        const factor = e.deltaY < 0 ? 1 + Math.max(0.06, intensity) : 1 / (1 + Math.max(0.06, intensity));
        ctrlRef.current.setCam((prev) => {
          const nextZoom = Math.max(
            CANVAS_MIN_ZOOM,
            Math.min(CANVAS_MAX_ZOOM, prev.zoom * factor)
          );
          const wx = (mx - prev.x) / prev.zoom;
          const wy = (my - prev.y) / prev.zoom;
          return {
            x: mx - wx * nextZoom,
            y: my - wy * nextZoom,
            zoom: nextZoom,
          };
        });
      } else {
        if (canAncestorScroll(e.target, e.deltaY)) return;
        e.preventDefault();
        const dx = e.shiftKey && e.deltaX === 0 ? e.deltaY : e.deltaX;
        const dy = e.shiftKey && e.deltaX === 0 ? 0 : e.deltaY;
        ctrlRef.current.setCam((prev) => ({
          ...prev,
          x: prev.x - dx,
          y: prev.y - dy,
        }));
      }
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [boardRef]);

  // Complete or spawn node when releasing a draft connection onto empty canvas
  const finishDraftOnEmptyCanvas = (conn: DraftConnection) => {
    const currentCtrl = ctrlRef.current;
    const curNodes = currentCtrl.latestRef.current.data.nodes;
    const anchorNode = curNodes.find((n) => n.id === conn.anchorNodeId);
    if (!anchorNode) return;

    if (conn.mode === "create") {
      // Only spawn a new card if dragged at least 36px away from the anchor
      const dist = Math.hypot(
        conn.cursorX - (anchorNode.x + anchorNode.width / 2),
        conn.cursorY - (anchorNode.y + getEffectiveNodeHeight(anchorNode) / 2)
      );
      if (dist < 40) return;

      const dx = conn.cursorX - (anchorNode.x + anchorNode.width / 2);
      const dy =
        conn.cursorY - (anchorNode.y + getEffectiveNodeHeight(anchorNode) / 2);
      const toSide = pickDynamicSideFromVector(dx, dy);
      const w = 260;
      const h = 140;
      const nx =
        toSide === "left"
          ? conn.cursorX
          : toSide === "right"
            ? conn.cursorX - w
            : conn.cursorX - w / 2;
      const ny =
        toSide === "top"
          ? conn.cursorY
          : toSide === "bottom"
            ? conn.cursorY - h
            : conn.cursorY - h / 2;

      const newNode: JsonCanvasNode = {
        id: makeCanvasId("node"),
        type: "text",
        x: Math.round(nx),
        y: Math.round(ny),
        width: w,
        height: h,
        text: "",
      };
      const newEdge: JsonCanvasEdge = {
        id: makeCanvasId("edge"),
        fromNode: conn.anchorNodeId,
        fromSide: conn.anchorSide,
        toNode: newNode.id,
        toSide,
        toEnd: "arrow",
      };
      currentCtrl.mutateData((prev) => ({
        nodes: [...prev.nodes, newNode],
        edges: [...prev.edges, newEdge],
      }));
      currentCtrl.setSelectedNodeIds(new Set([newNode.id]));
      currentCtrl.setSelectedEdgeId(null);
      currentCtrl.setEditingNodeId(newNode.id);
    }
  };

  // Global window pointermove / pointerup / pointercancel listeners for smooth gestures
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const board = boardRef.current;
      const currentCtrl = ctrlRef.current;
      if (draftConnRef.current && board) {
        const w = screenToWorld(
          e.clientX,
          e.clientY,
          board.getBoundingClientRect(),
          currentCtrl.camRef.current
        );
        setDraftConn((prev) =>
          prev ? { ...prev, cursorX: w.x, cursorY: w.y } : null
        );
        return;
      }

      const inter = interactionRef.current;
      if (!inter || !board) return;

      if (inter.kind === "pan") {
        currentCtrl.setCam((prev) => ({
          ...prev,
          x: inter.camX + (e.clientX - inter.startX),
          y: inter.camY + (e.clientY - inter.startY),
        }));
        return;
      }

      if (inter.kind === "marquee") {
        const w = screenToWorld(
          e.clientX,
          e.clientY,
          board.getBoundingClientRect(),
          currentCtrl.camRef.current
        );
        const rect = normalizeRect(inter.startWorldX, inter.startWorldY, w.x, w.y);
        setMarquee(rect);
        const hits = hitTestMarquee(currentCtrl.latestRef.current.data.nodes, rect);
        const nextSet = inter.additive
          ? new Set([...inter.baseSelection, ...hits])
          : new Set(hits);
        currentCtrl.setSelectedNodeIds(nextSet);
        return;
      }

      if (inter.kind === "drag") {
        const rawDist = Math.hypot(
          e.clientX - inter.startX,
          e.clientY - inter.startY
        );
        if (!inter.moved && rawDist < 3) return;

        if (!inter.moved) {
          inter.moved = true;
          currentCtrl.pushHistorySnapshot(currentCtrl.latestRef.current.data);

          // Alt+Drag live duplication
          if (inter.altClonePending) {
            inter.altClonePending = false;
            const cur = currentCtrl.latestRef.current.data;
            const idMap = new Map<string, string>();
            const clonedNodes: JsonCanvasNode[] = [];
            const nextOrig = new Map<string, { x: number; y: number }>();

            for (const n of cur.nodes) {
              if (!inter.draggedIds.has(n.id)) continue;
              const newId = makeCanvasId(n.type === "group" ? "grp" : "node");
              idMap.set(n.id, newId);
              clonedNodes.push({ ...n, id: newId, pwLocked: false });
              nextOrig.set(newId, { x: n.x, y: n.y });
            }
            const clonedEdges = cur.edges
              .filter(
                (ed) => idMap.has(ed.fromNode) && idMap.has(ed.toNode)
              )
              .map((ed) => ({
                ...ed,
                id: makeCanvasId("edge"),
                fromNode: idMap.get(ed.fromNode)!,
                toNode: idMap.get(ed.toNode)!,
              }));

            inter.origPositions = nextOrig;
            inter.draggedIds = new Set(clonedNodes.map((n) => n.id));
            currentCtrl.mutateData(
              (prev) => ({
                nodes: [...prev.nodes, ...clonedNodes],
                edges: [...prev.edges, ...clonedEdges],
              }),
              { recordHistory: false }
            );
            currentCtrl.setSelectedNodeIds(new Set(clonedNodes.map((n) => n.id)));
          }
        }

        const z = currentCtrl.camRef.current.zoom;
        const dx = (e.clientX - inter.startX) / z;
        const dy = (e.clientY - inter.startY) / z;

        // Compute provisional moving bounding box for smart alignment guides
        const curNodes = currentCtrl.latestRef.current.data.nodes;
        const movingProvisional = curNodes
          .filter((n) => inter.origPositions.has(n.id))
          .map((n) => {
            const orig = inter.origPositions.get(n.id)!;
            return { ...n, x: orig.x + dx, y: orig.y + dy };
          });
        const movingBounds = computeNodesBounds(movingProvisional);
        const siblings = curNodes.filter(
          (n) => !inter.origPositions.has(n.id) && n.type !== "group"
        );
        const snapEnabled = prefsRef.current.snapEnabled && !e.ctrlKey && !e.metaKey;
        const snap = movingBounds
          ? computeDragSnap(movingBounds, siblings, { snapEnabled, zoom: z })
          : { dx: 0, dy: 0, guides: [] };

        setGuides(snap.guides);
        currentCtrl.mutateData(
          (prev) => ({
            ...prev,
            nodes: prev.nodes.map((n) => {
              const orig = inter.origPositions.get(n.id);
              if (!orig) return n;
              return {
                ...n,
                x: Math.round(orig.x + dx + snap.dx),
                y: Math.round(orig.y + dy + snap.dy),
              };
            }),
          }),
          { recordHistory: false }
        );
        return;
      }

      if (inter.kind === "resize") {
        if (!inter.moved) {
          inter.moved = true;
          currentCtrl.pushHistorySnapshot(currentCtrl.latestRef.current.data);
        }
        const z = currentCtrl.camRef.current.zoom;
        const dx = (e.clientX - inter.startX) / z;
        const dy = (e.clientY - inter.startY) / z;
        const nextRect = computeResizeRect(inter.origRect, inter.handle, dx, dy, {
          snapToGrid: prefsRef.current.snapEnabled && !e.ctrlKey && !e.metaKey,
          keepAspect: e.shiftKey,
        });
        currentCtrl.mutateData(
          (prev) => ({
            ...prev,
            nodes: prev.nodes.map((n) =>
              n.id === inter.nodeId
                ? {
                    ...n,
                    x: nextRect.x,
                    y: nextRect.y,
                    width: nextRect.width,
                    height: nextRect.height,
                  }
                : n
            ),
          }),
          { recordHistory: false }
        );
      }
    };

    const onUp = () => {
      if (draftConnRef.current) {
        finishDraftOnEmptyCanvas(draftConnRef.current);
        setDraftConn(null);
      }
      interactionRef.current = null;
      setMarquee(null);
      setGuides([]);
    };

    const onCancel = () => {
      if (draftConnRef.current) {
        setDraftConn(null);
      }
      interactionRef.current = null;
      setMarquee(null);
      setGuides([]);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
    };
  }, [boardRef]);

  const handleCompleteConnectOnNode = (
    targetNode: JsonCanvasNode,
    explicitSide?: JsonCanvasSide
  ) => {
    const conn = draftConnRef.current;
    if (!conn || conn.anchorNodeId === targetNode.id) {
      setDraftConn(null);
      return;
    }

    const curNodes = ctrl.latestRef.current.data.nodes;
    const anchorNode = curNodes.find((n) => n.id === conn.anchorNodeId);
    const resolvedSide =
      explicitSide ||
      pickClosestSideOnNode(targetNode, conn.cursorX, conn.cursorY) ||
      (anchorNode ? pickAutoSides(anchorNode, targetNode).toSide : "left");

    if (conn.mode === "create") {
      const newEdge: JsonCanvasEdge = {
        id: makeCanvasId("edge"),
        fromNode: conn.anchorNodeId,
        fromSide: conn.anchorSide,
        toNode: targetNode.id,
        toSide: resolvedSide,
        toEnd: "arrow",
      };
      ctrl.mutateData((prev) => ({
        ...prev,
        edges: [...prev.edges, newEdge],
      }));
    } else if (conn.edgeId) {
      const edgeId = conn.edgeId;
      ctrl.mutateData((prev) => ({
        ...prev,
        edges: prev.edges.map((ed) => {
          if (ed.id !== edgeId) return ed;
          if (conn.mode === "reconnect-to") {
            return { ...ed, toNode: targetNode.id, toSide: resolvedSide };
          }
          return { ...ed, fromNode: targetNode.id, fromSide: resolvedSide };
        }),
      }));
    }
    setDraftConn(null);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const board = boardRef.current;
    if (!board) return;
    const worldPos = screenToWorld(
      e.clientX,
      e.clientY,
      board.getBoundingClientRect(),
      ctrl.camRef.current
    );

    // 1. Vault Note dragged from VaultFileTree
    const noteId = e.dataTransfer.getData("application/x-pw-note");
    if (noteId) {
      const note = noteMap.get(noteId);
      if (note) {
        ctrl.addNoteNodeAt(note, worldPos);
        return;
      }
    }

    // 2. Highlight dragged from VaultHighlightsDrawer
    const highlightId = e.dataTransfer.getData("application/x-pw-highlight");
    if (highlightId) {
      const hl = highlightMap.get(highlightId);
      if (hl) {
        ctrl.addHighlightNodeAt(hl, worldPos);
        return;
      }
    }

    // 3. Dropped image files from desktop
    const imgFile = Array.from(e.dataTransfer.files || []).find((f) =>
      f.type.startsWith("image/")
    );
    if (imgFile) {
      onUploadImageFile(imgFile, worldPos);
      return;
    }

    // 4. Dropped URL or plain text
    const uri = e.dataTransfer.getData("text/uri-list").trim();
    const plain = e.dataTransfer.getData("text/plain").trim();
    const candidate = uri || plain;
    if (candidate) {
      if (/^https?:\/\/\S+$/i.test(candidate)) {
        ctrl.addLinkNodeAt(candidate, undefined, worldPos);
      } else {
        ctrl.addTextNodeAt(worldPos, candidate, false);
      }
    }
  };

  const isPanCursor = ctrl.toolMode === "pan" || ctrl.spacePanning;

  return (
    <div
      ref={boardRef}
      onPointerDown={(e) => {
        onDismissPopovers();
        if (e.button === 2) return; // right-click handled by contextmenu

        const shouldPan = e.button === 1 || isPanCursor;
        if (shouldPan) {
          e.preventDefault();
          interactionRef.current = {
            kind: "pan",
            startX: e.clientX,
            startY: e.clientY,
            camX: ctrl.camRef.current.x,
            camY: ctrl.camRef.current.y,
          };
          return;
        }

        if (e.button === 0 && boardRef.current) {
          const w = screenToWorld(
            e.clientX,
            e.clientY,
            boardRef.current.getBoundingClientRect(),
            ctrl.camRef.current
          );
          if (!e.shiftKey) {
            ctrl.clearSelection();
          } else {
            ctrl.setSelectedEdgeId(null);
            ctrl.setEditingNodeId(null);
            ctrl.setEditingEdgeId(null);
          }
          interactionRef.current = {
            kind: "marquee",
            startWorldX: w.x,
            startWorldY: w.y,
            additive: e.shiftKey,
            baseSelection: new Set(ctrl.selectedNodeIds),
          };
        }
      }}
      onDoubleClick={(e) => {
        if (!boardRef.current) return;
        const w = screenToWorld(
          e.clientX,
          e.clientY,
          boardRef.current.getBoundingClientRect(),
          ctrl.camRef.current
        );
        ctrl.addTextNodeAt(w, "", true);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        if (!boardRef.current) return;
        const rect = boardRef.current.getBoundingClientRect();
        const w = screenToWorld(e.clientX, e.clientY, rect, ctrl.camRef.current);
        onOpenContextMenu({
          screenX: e.clientX - rect.left,
          screenY: e.clientY - rect.top,
          worldX: w.x,
          worldY: w.y,
          target: { kind: "board" },
        });
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        if (!isDragOver) setIsDragOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragOver(false);
      }}
      onDrop={handleDrop}
      className={`relative flex-1 overflow-hidden select-none ${
        isPanCursor ? "cursor-grab active:cursor-grabbing" : "cursor-default"
      }`}
      style={{ backgroundColor: "var(--bg-primary)" }}
    >
      <CanvasGridBackground cam={ctrl.cam} />

      {/* Drag-and-drop highlight ring */}
      {isDragOver && (
        <div
          className="pointer-events-none absolute inset-3 z-40 flex items-center justify-center rounded-2xl border-2 border-dashed"
          style={{
            borderColor: "var(--accent)",
            backgroundColor:
              "color-mix(in srgb, var(--accent) 8%, transparent)",
          }}
        >
          <span
            className="rounded-xl px-4 py-2 text-xs font-bold shadow-md"
            style={{
              backgroundColor: "var(--bg-elevated)",
              color: "var(--accent)",
            }}
          >
            {t("canvasDropHint")}
          </span>
        </div>
      )}

      {/* Empty State Onboarding */}
      {ctrl.data.nodes.length === 0 && (
        <CanvasEmptyState
          onAddText={() => ctrl.addTextNodeAt(undefined, "", true)}
          onApplyTemplate={onApplyTemplate}
        />
      )}

      {/* Transformed Infinite World Stage */}
      <div
        style={{
          transform: `translate(${ctrl.cam.x}px, ${ctrl.cam.y}px) scale(${ctrl.cam.zoom})`,
          transformOrigin: "0 0",
        }}
        className="absolute inset-0"
      >
        <CanvasEdgesLayer
          nodes={ctrl.data.nodes}
          edges={ctrl.data.edges}
          selectedEdgeId={ctrl.selectedEdgeId}
          editingEdgeId={ctrl.editingEdgeId}
          draftConnection={draftConn}
          onSelectEdge={(edgeId) => {
            ctrl.setSelectedEdgeId(edgeId);
            ctrl.setSelectedNodeIds(new Set());
            ctrl.setEditingNodeId(null);
          }}
          onStartEditEdgeLabel={(edgeId) => {
            ctrl.setSelectedEdgeId(edgeId);
            ctrl.setEditingEdgeId(edgeId);
          }}
          onCommitEdgeLabel={(edgeId, label) => {
            ctrl.updateEdgeById(edgeId, {
              label: label.trim() || undefined,
            });
            ctrl.setEditingEdgeId(null);
          }}
          onCancelEditEdgeLabel={() => ctrl.setEditingEdgeId(null)}
          onStartReconnectEdge={(edge, end, e) => {
            if (!boardRef.current) return;
            const w = screenToWorld(
              e.clientX,
              e.clientY,
              boardRef.current.getBoundingClientRect(),
              ctrl.camRef.current
            );
            const anchorNodeId = end === "to" ? edge.fromNode : edge.toNode;
            const anchorSide =
              (end === "to" ? edge.fromSide : edge.toSide) || "right";
            setDraftConn({
              mode: end === "to" ? "reconnect-to" : "reconnect-from",
              edgeId: edge.id,
              anchorNodeId,
              anchorSide,
              cursorX: w.x,
              cursorY: w.y,
            });
          }}
          onOpenEdgeContextMenu={(edge, e) => {
            if (!boardRef.current) return;
            const rect = boardRef.current.getBoundingClientRect();
            const w = screenToWorld(
              e.clientX,
              e.clientY,
              rect,
              ctrl.camRef.current
            );
            onOpenContextMenu({
              screenX: e.clientX - rect.left,
              screenY: e.clientY - rect.top,
              worldX: w.x,
              worldY: w.y,
              target: { kind: "edge", edge },
            });
          }}
        />

        {ctrl.data.nodes.map((node) => (
          <CanvasNodeCard
            key={node.id}
            node={node}
            linkedNote={
              node.pwNoteId ? noteMap.get(node.pwNoteId) ?? null : null
            }
            selected={ctrl.selectedNodeIds.has(node.id)}
            isEditing={ctrl.editingNodeId === node.id}
            isConnecting={Boolean(
              draftConn && draftConn.anchorNodeId !== node.id
            )}
            isSearchMatch={searchMatchIds.has(node.id)}
            isSearchActive={activeSearchMatchId === node.id}
            zoom={ctrl.cam.zoom}
            onSelect={(e) => {
              onDismissPopovers();
              if (e.shiftKey) {
                ctrl.selectSingleNode(node.id, true);
              } else if (!ctrl.selectedNodeIds.has(node.id)) {
                ctrl.selectSingleNode(node.id, false);
              }
            }}
            onStartDrag={(e) => {
              const effectiveSelection =
                ctrl.selectedNodeIds.has(node.id) && !e.shiftKey
                  ? new Set(ctrl.selectedNodeIds)
                  : new Set([node.id]);

              const origPositions = new Map<string, { x: number; y: number }>();
              const draggedIds = new Set<string>();
              const allNodes = ctrl.latestRef.current.data.nodes;

              for (const id of effectiveSelection) {
                const target = allNodes.find((n) => n.id === id);
                if (!target || target.pwLocked) continue;
                origPositions.set(target.id, { x: target.x, y: target.y });
                draggedIds.add(target.id);
                if (target.type === "group") {
                  for (const childId of getContainedNodeIds(target, allNodes)) {
                    const child = allNodes.find((n) => n.id === childId);
                    if (child && !child.pwLocked) {
                      origPositions.set(child.id, { x: child.x, y: child.y });
                      draggedIds.add(child.id);
                    }
                  }
                }
              }

              if (origPositions.size === 0) return;
              interactionRef.current = {
                kind: "drag",
                startX: e.clientX,
                startY: e.clientY,
                origPositions,
                draggedIds,
                moved: false,
                altClonePending: e.altKey,
              };
            }}
            onStartResize={(handle, e) => {
              interactionRef.current = {
                kind: "resize",
                nodeId: node.id,
                handle,
                startX: e.clientX,
                startY: e.clientY,
                origRect: {
                  x: node.x,
                  y: node.y,
                  width: node.width,
                  height: node.height,
                },
                moved: false,
              };
            }}
            onStartConnect={(side, e) => {
              if (!boardRef.current) return;
              const w = screenToWorld(
                e.clientX,
                e.clientY,
                boardRef.current.getBoundingClientRect(),
                ctrl.camRef.current
              );
              setDraftConn({
                mode: "create",
                anchorNodeId: node.id,
                anchorSide: side,
                cursorX: w.x,
                cursorY: w.y,
              });
            }}
            onCompleteConnect={(side) =>
              handleCompleteConnectOnNode(node, side)
            }
            onStartEdit={() => {
              ctrl.setSelectedNodeIds(new Set([node.id]));
              ctrl.setEditingNodeId(node.id);
            }}
            onStopEdit={() => ctrl.setEditingNodeId(null)}
            onUpdateNode={(patch, recordHistory = true) =>
              ctrl.updateNodesByIds(new Set([node.id]), patch, recordHistory)
            }
            onPushHistorySnapshot={() =>
              ctrl.pushHistorySnapshot(ctrl.latestRef.current.data)
            }
            onSaveLinkedNote={onSaveLinkedNote}
            onOpenContextMenu={(e) => {
              if (!boardRef.current) return;
              if (!ctrl.selectedNodeIds.has(node.id)) {
                ctrl.selectSingleNode(node.id, false);
              }
              const rect = boardRef.current.getBoundingClientRect();
              const w = screenToWorld(
                e.clientX,
                e.clientY,
                rect,
                ctrl.camRef.current
              );
              onOpenContextMenu({
                screenX: e.clientX - rect.left,
                screenY: e.clientY - rect.top,
                worldX: w.x,
                worldY: w.y,
                target: { kind: "node", node },
              });
            }}
            onOpenNote={onOpenNote}
            onOpenDocument={onOpenDocument}
          />
        ))}

        <CanvasGuidesWorldLayer
          guides={guides}
          marquee={marquee}
          zoom={ctrl.cam.zoom}
        />
      </div>
    </div>
  );
}
