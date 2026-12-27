"use client";

import { memo } from "react";
import type { JsonCanvasNode, JsonCanvasSide, NoteItem } from "@/contracts";
import type { ResizeHandle } from "./canvas-geometry";
import type { CanvasToolMode } from "./canvas-prefs";
import type { CanvasZoomLod } from "./canvas-viewport";
import { CanvasNodeBody } from "./CanvasNodeBody";
import { CanvasStrokeNode } from "./CanvasNodeExtras";
import { CanvasNodeHandles, type ActiveHoverPort } from "./CanvasNodeHandles";
import { CanvasNodeHeader } from "./CanvasNodeHeader";
import { CanvasParametricHandles } from "./CanvasParametricHandles";
import type { ShapeControlHandle } from "./canvas-shape-params";
import { CanvasNodeBackground } from "./CanvasNodeBackground";
import { CanvasNodeBadges } from "./CanvasNodeBadges";
import {
  buildCardClassName,
  buildCardContainerStyle,
  CanvasNodeFarLod,
  deriveCardMetrics,
  resolveCardBodyPadding,
  resolveCardColors,
  resolveCardHeaderTitle,
  shouldShowCardBody,
} from "./CanvasNodeCardParts";

interface CanvasNodeCardProps {
  node: JsonCanvasNode;
  linkedNote?: NoteItem | null;
  pageTitle?: string;
  canvasTitle?: string;
  selected: boolean;
  showParamHandles?: boolean;
  isEditing: boolean;
  isConnecting?: boolean;
  isDropReplaceTarget?: boolean;
  activeHoverPort?: ActiveHoverPort | null;
  isSearchMatch?: boolean;
  isSearchActive?: boolean;
  toolMode?: CanvasToolMode;
  showQuickCloneArrows?: boolean;
  showConnectionPoints?: boolean;
  adaptiveColors?: boolean;
  isDarkTheme?: boolean;
  lod?: CanvasZoomLod;
  layerOrder?: number;
  layerOpacity?: number;
  layerLocked?: boolean;
  onSelect: (e: React.PointerEvent) => void;
  onStartDrag: (e: React.PointerEvent) => void;
  onStartResize: (handle: ResizeHandle, e: React.PointerEvent) => void;
  onStartRotate?: (e: React.PointerEvent) => void;
  onStartDragParam?: (handle: ShapeControlHandle, e: React.PointerEvent) => void;
  onStartConnect: (
    side: JsonCanvasSide,
    e: React.PointerEvent,
    offset?: number,
    rowIndex?: number
  ) => void;
  onCompleteConnect: (
    side?: JsonCanvasSide,
    offset?: number,
    rowIndex?: number
  ) => void;
  onQuickClone?: (side: JsonCanvasSide, anchorEl?: HTMLElement | null) => void;
  onAutosize?: () => void;
  onStartEdit: () => void;
  onStopEdit: () => void;
  onOpenTableEditor?: () => void;
  onUpdateNode: (patch: Partial<JsonCanvasNode>, recordHistory?: boolean) => void;
  onPushHistorySnapshot?: () => void;
  onSaveLinkedNote?: (noteId: string, content: string) => void;
  onOpenContextMenu: (e: React.MouseEvent) => void;
  onOpenNote?: (note: NoteItem) => void;
  onOpenNoteById?: (noteId: string) => void;
  onOpenDocument?: (docId: string, unitIndex?: number) => void;
  onOpenNoteByTitle?: (title: string) => void;
  onJumpToPage?: (pageId: string) => void;
}

export const CanvasNodeCard = memo(function CanvasNodeCard(props: CanvasNodeCardProps) {
  const {
    node, linkedNote, pageTitle, canvasTitle, selected, isEditing,
    showParamHandles = false, isConnecting = false, isDropReplaceTarget = false,
    activeHoverPort, isSearchMatch = false, isSearchActive = false,
    toolMode = "select", showQuickCloneArrows = true, showConnectionPoints = true,
    adaptiveColors = false, isDarkTheme = false, lod = "near",
    layerOrder = 0, layerOpacity = 1, layerLocked = false,
    onSelect, onStartDrag, onStartResize, onStartRotate, onStartDragParam,
    onStartConnect, onCompleteConnect, onQuickClone, onAutosize,
    onStartEdit, onStopEdit, onOpenTableEditor, onUpdateNode,
    onPushHistorySnapshot, onSaveLinkedNote, onOpenContextMenu,
    onOpenNote, onOpenNoteById, onOpenDocument, onOpenNoteByTitle, onJumpToPage,
  } = props;

  const {
    isGroup, isImage, isHighlight, isStroke, isLocked, isCollapsed,
    effectiveHeight, colorStyle, hasCustomShape, zIndex, nodeOpacity, canInteract,
  } = deriveCardMetrics(node, layerOrder, layerOpacity, layerLocked, toolMode);

  const handleCardPointerDown = (e: React.PointerEvent) => {
    if (e.button === 1 || !canInteract) return; // let Pan/Pen/Line/Shape bubble to Stage!
    e.stopPropagation();
    onSelect(e);
    if (e.button === 0 && !isEditing && !isLocked) onStartDrag(e);
  };

  const triggerBodyEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (node.pwTableData && onOpenTableEditor) {
      onOpenTableEditor();
      return;
    }
    if (node.type === "text" || linkedNote) onStartEdit();
  };

  const handleCardDoubleClick = (e: React.MouseEvent) => {
    if (isLocked || !canInteract || isGroup || isCollapsed) return;
    triggerBodyEdit(e);
  };

  if (isStroke) {
    return (
      <CanvasStrokeNode
        node={node}
        selected={selected}
        isLocked={isLocked}
        zIndex={zIndex}
        layerOpacity={layerOpacity}
        canInteract={canInteract}
        onPointerDown={handleCardPointerDown}
        onStartResize={onStartResize}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onOpenContextMenu(e);
        }}
      />
    );
  }

  if (lod === "far" && !isEditing && !selected) {
    return (
      <CanvasNodeFarLod
        {...{
          node, linkedNote, isGroup, isImage, effectiveHeight, colorStyle,
          adaptiveColors, isDarkTheme, isSearchActive, nodeOpacity, zIndex,
          onPointerDown: handleCardPointerDown, onDoubleClick: handleCardDoubleClick,
        }}
      />
    );
  }

  const { customFill, customStroke, highlightBarColor } = resolveCardColors({
    node, isGroup, colorStyle, adaptiveColors, isDarkTheme, isSearchActive, selected,
  });
  const showHeader = !hasCustomShape && (isGroup || node.type !== "text" || isHighlight || isCollapsed);
  const headerTitle = resolveCardHeaderTitle({ node, linkedNote, isGroup, isImage, isHighlight });
  const showBody = shouldShowCardBody(node, isGroup, isCollapsed, hasCustomShape, isEditing);
  const containerStyle = buildCardContainerStyle({
    node, effectiveHeight, hasCustomShape, isGroup, customFill, customStroke,
    highlightBarColor, nodeOpacity, zIndex,
  });
  const containerClassName = buildCardClassName({
    isDropReplaceTarget, selected, hasCustomShape, isSearchMatch, canInteract, isLocked,
  });

  return (
    <div
      data-canvas-node={node.id}
      style={containerStyle}
      onPointerDown={handleCardPointerDown}
      onDoubleClick={handleCardDoubleClick}
      onPointerUp={(e) => {
        if (isConnecting) {
          e.stopPropagation();
          onCompleteConnect(undefined);
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onOpenContextMenu(e);
      }}
      className={containerClassName}
    >
      <CanvasNodeBackground {...{ node, effectiveHeight, customFill, customStroke, hasCustomShape }} />
      <CanvasNodeBadges
        {...{
          node, onJumpToPage, onOpenNoteById, isEditing, hasCustomShape,
          isLocked, canInteract, onStartEdit, pageTitle, canvasTitle,
        }}
      />
      {showHeader && (
        <CanvasNodeHeader
          {...{
            node, linkedNote, isGroup, isImage, isHighlight, isLocked, isCollapsed,
            headerTitle, onUpdateNode, onPushHistorySnapshot, onStartEdit, onOpenNote,
          }}
        />
      )}
      {showBody && (
        <div
          onDoubleClick={(e) => {
            if (isLocked || !canInteract) return;
            triggerBodyEdit(e);
          }}
          className="relative z-10 flex-1 overflow-hidden"
          style={{ padding: resolveCardBodyPadding(node, hasCustomShape) }}
        >
          <CanvasNodeBody
            {...{
              node, linkedNote, pageTitle, canvasTitle, isEditing, isLocked,
              strokeColor: customStroke, onStopEdit, onUpdateNode,
              onPushHistorySnapshot, onSaveLinkedNote, onOpenNote,
              onOpenDocument, onOpenNoteByTitle,
            }}
          />
        </div>
      )}
      <CanvasNodeHandles
        {...{
          node, canInteract, isEditing, isConnecting, isGroup, isLocked, selected,
          showQuickCloneArrows, showConnectionPoints, activeHoverPort,
          onStartConnect, onCompleteConnect, onQuickClone, onStartRotate,
          onStartResize, onAutosize,
        }}
      />
      {onStartDragParam && (
        <CanvasParametricHandles
          node={node}
          visible={showParamHandles && selected && canInteract && !isLocked && !isEditing}
          onStartDragParam={onStartDragParam}
        />
      )}
    </div>
  );
});
