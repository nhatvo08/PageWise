"use client";

import { memo } from "react";
import type {
  JsonCanvasNode,
  JsonCanvasSide,
  NoteItem,
} from "@/contracts";
import { HIGHLIGHT_COLOR_SWATCH } from "../HighlightCard";
import { resolveCanvasColor } from "./canvas-colors";
import {
  CANVAS_COLLAPSED_HEIGHT,
  type ResizeHandle,
} from "./canvas-geometry";
import { computeNodeZIndex } from "./canvas-layers";
import type { CanvasToolMode } from "./canvas-prefs";
import {
  CanvasShapeSvg,
  getShapeStrokeDash,
  getShapeTextPadding,
  isStructuredTableShape,
  resolveShapeTextPadding,
} from "./canvas-shapes";
import { CanvasStencilSvg } from "./shapes/CanvasStencilSvg";
import { getFontFamilyCss, getReadableTextColorForFill } from "./canvas-style-presets";
import { adaptColorForTheme } from "./engine/adaptive-color";
import { resolvePlaceholders } from "./engine/placeholders";
import type { CanvasZoomLod } from "./canvas-viewport";
import { CanvasNodeBody } from "./CanvasNodeBody";
import { CanvasStrokeNode } from "./CanvasNodeExtras";
import { CanvasNodeHandles, type ActiveHoverPort } from "./CanvasNodeHandles";
import { CanvasNodeHeader } from "./CanvasNodeHeader";
import { CanvasParametricHandles } from "./CanvasParametricHandles";
import type { ShapeControlHandle } from "./canvas-shape-params";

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

function getPlainTitle(text?: string): string {
  const first = (text || "")
    .split(/\r?\n/)
    .map((l) => l.replace(/^#+\s*/, "").trim())
    .find(Boolean);
  return first ? first.slice(0, 60) : "";
}

export const CanvasNodeCard = memo(function CanvasNodeCard({
  node,
  linkedNote,
  pageTitle,
  canvasTitle,
  selected,
  showParamHandles = false,
  isEditing,
  isConnecting = false,
  isDropReplaceTarget = false,
  activeHoverPort,
  isSearchMatch = false,
  isSearchActive = false,
  toolMode = "select",
  showQuickCloneArrows = true,
  showConnectionPoints = true,
  adaptiveColors = false,
  isDarkTheme = false,
  lod = "near",
  layerOrder = 0,
  layerOpacity = 1,
  layerLocked = false,
  onSelect,
  onStartDrag,
  onStartResize,
  onStartRotate,
  onStartDragParam,
  onStartConnect,
  onCompleteConnect,
  onQuickClone,
  onAutosize,
  onStartEdit,
  onStopEdit,
  onOpenTableEditor,
  onUpdateNode,
  onPushHistorySnapshot,
  onSaveLinkedNote,
  onOpenContextMenu,
  onOpenNote,
  onOpenNoteById,
  onOpenDocument,
  onOpenNoteByTitle,
  onJumpToPage,
}: CanvasNodeCardProps) {
  const isGroup = node.type === "group";
  const isImage = Boolean(node.pwAssetUrl);
  const isHighlight = Boolean(node.pwHighlightId);
  const isStroke = node.pwKind === "freehand" || node.pwKind === "line";
  const isLocked = Boolean(node.pwLocked) || layerLocked;
  const isCollapsed = Boolean(node.pwCollapsed) && !isGroup && !isStroke;
  const effectiveHeight = isCollapsed ? CANVAS_COLLAPSED_HEIGHT : node.height;
  const colorStyle = resolveCanvasColor(node.color);
  const hasCustomShape =
    !isGroup &&
    !isImage &&
    !isStroke &&
    node.type === "text" &&
    Boolean(node.pwShape || node.pwCustomStencil);
  const zIndex = computeNodeZIndex(node, layerOrder);
  const nodeOpacity = (node.pwStyle?.opacity ?? 1) * layerOpacity;
  const canInteract = toolMode === "select";

  const handleCardPointerDown = (e: React.PointerEvent) => {
    if (e.button === 1 || !canInteract) return; // let Pan/Pen/Line/Shape bubble to Stage!
    e.stopPropagation();
    onSelect(e);
    if (e.button === 0 && !isEditing && !isLocked) {
      onStartDrag(e);
    }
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

  // Far LOD for 60fps zoom-out performance
  if (lod === "far" && !isEditing && !selected) {
    const isPlainText = node.pwShape === "plain_text";
    const lodRawFill = node.pwStyle?.fill || colorStyle?.bg || "var(--bg-elevated)";
    const lodFill = isPlainText
      ? "transparent"
      : adaptiveColors
        ? adaptColorForTheme(lodRawFill, isDarkTheme, "fill") || lodRawFill
        : lodRawFill;
    const lodRawStroke = isSearchActive
      ? "#f59e0b"
      : node.pwStyle?.stroke || colorStyle?.border || "var(--border-strong)";
    const lodStroke = isPlainText
      ? "transparent"
      : adaptiveColors && !isSearchActive
        ? adaptColorForTheme(lodRawStroke, isDarkTheme, "stroke") || lodRawStroke
        : lodRawStroke;
    const lodTitle = isGroup
      ? node.label || "Group"
      : isImage
        ? node.label || node.file || "Image"
        : node.type === "file"
          ? linkedNote?.title || node.file || "Note"
          : node.type === "link"
            ? node.label || node.url || "Link"
            : getPlainTitle(node.text);
    return (
      <div
        data-canvas-node={node.id}
        style={{
          left: node.x,
          top: node.y,
          width: node.width,
          height: effectiveHeight,
          backgroundColor: lodFill,
          borderColor: lodStroke,
          opacity: nodeOpacity,
          zIndex,
          transform: node.pwRotation ? `rotate(${node.pwRotation}deg)` : undefined,
        }}
        onPointerDown={handleCardPointerDown}
      onDoubleClick={(e) => {
        if (isLocked || !canInteract || isGroup || isCollapsed) return;
        e.stopPropagation();
        if (node.pwTableData && onOpenTableEditor) {
          onOpenTableEditor();
          return;
        }
        if (node.type === "text" || linkedNote) onStartEdit();
      }}
        className={`absolute flex items-center justify-center rounded-xl ${
          isPlainText ? "border-0" : "border-2"
        } px-3 overflow-hidden select-none ${
          isGroup ? "border-dashed items-start pt-2 justify-start" : ""
        }`}
      >
        {lodTitle && (
          <span
            className="truncate font-bold"
            style={{
              fontSize: isGroup ? 24 : 18,
              color:
                getReadableTextColorForFill(node.pwStyle?.fill, node.pwStyle?.textColor) ||
                "var(--text-primary)",
            }}
          >
            {lodTitle}
          </span>
        )}
      </div>
    );
  }

  const rawFill =
    node.pwStyle?.fill ||
    (isGroup
      ? colorStyle?.bg || "color-mix(in srgb, var(--bg-secondary) 55%, transparent)"
      : colorStyle?.bg || "var(--bg-elevated)");
  const customFill = adaptiveColors
    ? adaptColorForTheme(rawFill, isDarkTheme, "fill") || rawFill
    : rawFill;
  const rawStroke = isSearchActive
    ? "#f59e0b"
    : selected
      ? "var(--accent)"
      : node.pwStyle?.stroke || colorStyle?.border || "var(--border-strong)";
  const customStroke =
    adaptiveColors && !isSearchActive && !selected
      ? adaptColorForTheme(rawStroke, isDarkTheme, "stroke") || rawStroke
      : rawStroke;
  const highlightBarColor = node.pwHighlightColor
    ? HIGHLIGHT_COLOR_SWATCH[node.pwHighlightColor]
    : null;

  const showHeader = !hasCustomShape && (isGroup || node.type !== "text" || isHighlight || isCollapsed);
  const headerTitle = isGroup
    ? node.label || "Group"
    : isImage
      ? node.label || node.file || "Image"
      : isHighlight
        ? node.label || "Highlight"
        : node.type === "file"
          ? linkedNote?.title || node.label || node.file || "Note"
          : node.type === "link"
            ? node.label || node.url || "Link"
            : getPlainTitle(node.text) || "Card";

  return (
    <div
      data-canvas-node={node.id}
      style={{
        left: node.x,
        top: node.y,
        width: node.width,
        height: effectiveHeight,
        backgroundColor: hasCustomShape ? "transparent" : customFill,
        backgroundImage:
          !hasCustomShape && node.pwStyle?.fillGradient
            ? `linear-gradient(${
                node.pwStyle.gradientDir === "horizontal"
                  ? "90deg"
                  : node.pwStyle.gradientDir === "diagonal"
                    ? "135deg"
                    : "180deg"
              }, ${customFill}, ${node.pwStyle.fillGradient})`
            : !hasCustomShape && node.pwStyle?.glass
              ? "linear-gradient(180deg, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0.1) 48%, rgba(255,255,255,0) 52%, rgba(0,0,0,0.05) 100%)"
              : undefined,
        borderColor: hasCustomShape ? "transparent" : customStroke,
        borderWidth: hasCustomShape ? 0 : node.pwStyle?.strokeWidth ?? 1.5,
        borderStyle: hasCustomShape
          ? "none"
          : node.pwStyle?.strokeDash || (isGroup ? "dashed" : "solid"),
        borderRadius:
          !hasCustomShape && node.pwStyle?.borderRadius !== undefined
            ? node.pwStyle.borderRadius
            : undefined,
        borderLeftWidth: !hasCustomShape && highlightBarColor ? 4 : undefined,
        borderLeftColor: !hasCustomShape && highlightBarColor ? highlightBarColor : undefined,
        opacity: nodeOpacity,
        zIndex,
        transform: node.pwRotation ? `rotate(${node.pwRotation}deg)` : undefined,
        boxShadow:
          !hasCustomShape && node.pwStyle?.shadow
            ? `${node.pwStyle.shadowOffsetX ?? 0}px ${node.pwStyle.shadowOffsetY ?? 8}px ${node.pwStyle.shadowBlur ?? 20}px ${node.pwStyle.shadowColor || "rgba(0,0,0,0.16)"}`
            : undefined,
        outline:
          !hasCustomShape && node.pwStyle?.doubleBorder
            ? `1.5px solid ${customStroke}`
            : undefined,
        outlineOffset:
          !hasCustomShape && node.pwStyle?.doubleBorder ? 3 : undefined,
      }}
      onPointerDown={handleCardPointerDown}
      onDoubleClick={(e) => {
        if (isLocked || !canInteract || isGroup || isCollapsed) return;
        e.stopPropagation();
        if (node.pwTableData && onOpenTableEditor) {
          onOpenTableEditor();
          return;
        }
        if (node.type === "text" || linkedNote) onStartEdit();
      }}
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
      className={`group/node absolute flex flex-col rounded-xl transition-shadow ${
        isDropReplaceTarget ? "ring-2 ring-emerald-500 shadow-lg" : ""
      } ${
        selected && !hasCustomShape && !isDropReplaceTarget ? "ring-2 ring-[var(--accent)]/40 shadow-lg" : ""
      } ${selected && hasCustomShape && !isDropReplaceTarget ? "outline outline-1 outline-dashed outline-[var(--accent)]" : ""} ${
        isSearchMatch ? "ring-2 ring-amber-400" : ""
      } ${!canInteract ? "" : isLocked ? "cursor-default" : "cursor-grab active:cursor-grabbing"}`}
    >
      {/* Vector Shape or Custom Stencil SVG Background */}
      {node.pwCustomStencil ? (
        <CanvasStencilSvg
          primitives={node.pwCustomStencil.primitives}
          svgBody={node.pwCustomStencil.svgBody}
          colorMode={node.pwCustomStencil.colorMode}
          svgPath={node.pwCustomStencil.svgPath}
          viewBox={node.pwCustomStencil.viewBox}
          width={node.width}
          height={effectiveHeight}
          fill={customFill}
          fillGradient={node.pwStyle?.fillGradient}
          gradientDir={node.pwStyle?.gradientDir}
          stroke={customStroke}
          strokeWidth={node.pwStyle?.strokeWidth ?? 1.8}
          strokeDash={getShapeStrokeDash(node.pwStyle?.strokeDash)}
          keepAspect={node.pwCustomStencil.keepAspect ?? true}
          shadow={node.pwStyle?.shadow}
          shadowFilter={
            node.pwStyle?.shadow &&
            (node.pwStyle.shadowColor ||
              node.pwStyle.shadowBlur !== undefined ||
              node.pwStyle.shadowOffsetX !== undefined ||
              node.pwStyle.shadowOffsetY !== undefined)
              ? `drop-shadow(${node.pwStyle.shadowOffsetX ?? 0}px ${node.pwStyle.shadowOffsetY ?? 6}px ${node.pwStyle.shadowBlur ?? 14}px ${node.pwStyle.shadowColor || "rgba(0,0,0,0.16)"})`
              : undefined
          }
          glass={node.pwStyle?.glass}
          sketch={node.pwStyle?.sketch}
          flipX={node.pwFlipX}
          flipY={node.pwFlipY}
        />
      ) : (
        hasCustomShape &&
        node.pwShape && (
          <CanvasShapeSvg
            shape={node.pwShape}
            shapeParams={node.pwShapeParams}
            width={node.width}
            height={effectiveHeight}
            fill={customFill}
            fillGradient={node.pwStyle?.fillGradient}
            gradientDir={node.pwStyle?.gradientDir}
            stroke={customStroke}
            strokeWidth={node.pwStyle?.strokeWidth ?? 2}
            strokeDash={node.pwStyle?.strokeDash}
            borderRadius={node.pwStyle?.borderRadius ?? 12}
            shadow={node.pwStyle?.shadow}
            shadowFilter={
              node.pwStyle?.shadow &&
              (node.pwStyle.shadowColor ||
                node.pwStyle.shadowBlur !== undefined ||
                node.pwStyle.shadowOffsetX !== undefined ||
                node.pwStyle.shadowOffsetY !== undefined)
                ? `drop-shadow(${node.pwStyle.shadowOffsetX ?? 0}px ${node.pwStyle.shadowOffsetY ?? 6}px ${node.pwStyle.shadowBlur ?? 14}px ${node.pwStyle.shadowColor || "rgba(0,0,0,0.16)"})`
                : undefined
            }
            doubleBorder={node.pwStyle?.doubleBorder}
            glass={node.pwStyle?.glass}
            sketch={node.pwStyle?.sketch}
            flipX={node.pwFlipX}
            flipY={node.pwFlipY}
          />
        )
      )}

      {/* Optional Icon / Emoji Badge */}
      {node.pwStyle?.iconBadge && node.pwStyle.iconPosition !== "inline" && (
        <span
          className={`pointer-events-none absolute z-20 flex items-center justify-center rounded-full px-1 text-base leading-none ${
            node.pwStyle.iconPosition === "top-right"
              ? "-right-2 -top-2"
              : node.pwStyle.iconPosition === "above"
                ? "-top-6 left-1/2 -translate-x-1/2"
                : "left-1.5 top-1.5"
          }`}
        >
          {node.pwStyle.iconBadge}
        </span>
      )}

      {/* Cross-page & Linked Note jump badges (stacked cleanly so they never overlap iconBadge) */}
      {((node.pwLinkPageId && onJumpToPage) || (node.pwLinkNoteId && onOpenNoteById)) && (
        <div
          className={`absolute -top-2 z-20 flex items-center gap-1 ${
            node.pwStyle?.iconBadge && node.pwStyle.iconPosition === "top-right"
              ? "right-5"
              : "-right-2"
          }`}
        >
          {node.pwLinkNoteId && onOpenNoteById && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onOpenNoteById(node.pwLinkNoteId!);
              }}
              title="Open linked Vault note"
              className="flex h-5 w-5 items-center justify-center rounded-full border text-[9px] shadow cursor-pointer"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-strong)",
                color: "var(--text-primary)",
              }}
            >
              📄
            </button>
          )}
          {node.pwLinkPageId && onJumpToPage && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onJumpToPage(node.pwLinkPageId!);
              }}
              title="Jump to linked page"
              className="flex h-5 w-5 items-center justify-center rounded-full border text-[10px] shadow cursor-pointer"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--accent)",
                color: "var(--accent)",
              }}
            >
              ↗
            </button>
          )}
        </div>
      )}

      {/* Tag pills badge (offset below external bottom label to avoid overlap) */}
      {node.pwTags && node.pwTags.length > 0 && !isEditing && (
        <div
          className={`pointer-events-none absolute left-0 z-10 flex max-w-full gap-1 overflow-hidden ${
            hasCustomShape && node.pwStyle?.labelPosition === "bottom"
              ? "-bottom-11"
              : "-bottom-5"
          }`}
        >
          {node.pwTags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="truncate rounded px-1 py-0.2 text-[8.5px] font-semibold"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              #{tag}
            </span>
          ))}
        </div>
      )}

      {/* External label positioning (top / bottom / left / right) when configured */}
      {hasCustomShape &&
        node.pwStyle?.labelPosition &&
        node.pwStyle.labelPosition !== "inside" && (
          <div
            onDoubleClick={(e) => {
              if (isLocked || !canInteract) return;
              e.stopPropagation();
              onStartEdit();
            }}
            className={`absolute z-20 whitespace-nowrap rounded px-1.5 py-0.5 ${
              node.pwStyle.labelPosition === "top"
                ? "-top-6 left-1/2 -translate-x-1/2"
                : node.pwStyle.labelPosition === "bottom"
                  ? "-bottom-6 left-1/2 -translate-x-1/2"
                  : node.pwStyle.labelPosition === "left"
                    ? "top-1/2 -left-2 -translate-x-full -translate-y-1/2"
                    : "top-1/2 -right-2 translate-x-full -translate-y-1/2"
            }`}
            style={{
              backgroundColor: node.pwStyle.textBg || "var(--bg-elevated)",
              color: node.pwStyle.textColor || "var(--text-primary)",
              fontSize: node.pwStyle.fontSize ?? 11,
              fontFamily: getFontFamilyCss(node.pwStyle.fontFamily),
              fontWeight: node.pwStyle.fontWeight === "normal" ? 400 : 600,
              fontStyle: node.pwStyle.fontStyle ?? "normal",
              textDecoration: node.pwStyle.textDecoration ?? "none",
              lineHeight: node.pwStyle.lineHeight ?? 1.3,
            }}
          >
            {resolvePlaceholders(node.text || node.label || "", node, { pageTitle, canvasTitle })}
          </div>
        )}

      {/* Presentation Slide Order Badge */}
      {typeof node.pwFrameOrder === "number" && node.pwFrameOrder > 0 && (
        <span
          className="pointer-events-none absolute -left-2 -top-2 z-20 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[9px] font-bold text-white shadow"
          style={{ backgroundColor: "var(--accent)" }}
        >
          #{node.pwFrameOrder}
        </span>
      )}

      {/* Group / Card Header */}
      {showHeader && (
        <CanvasNodeHeader
          node={node}
          linkedNote={linkedNote}
          isGroup={isGroup}
          isImage={isImage}
          isHighlight={isHighlight}
          isLocked={isLocked}
          isCollapsed={isCollapsed}
          headerTitle={headerTitle}
          onUpdateNode={onUpdateNode}
          onPushHistorySnapshot={onPushHistorySnapshot}
          onStartEdit={onStartEdit}
          onOpenNote={onOpenNote}
        />
      )}

      {/* Hide inside text when labelPosition is external */}
      {!isGroup &&
        !isCollapsed &&
        (!hasCustomShape ||
          !node.pwStyle?.labelPosition ||
          node.pwStyle.labelPosition === "inside" ||
          isEditing) && (
        <div
          onDoubleClick={(e) => {
            if (isLocked || !canInteract) return;
            e.stopPropagation();
            if (node.pwTableData && onOpenTableEditor) {
              onOpenTableEditor();
              return;
            }
            if (node.type === "text" || linkedNote) onStartEdit();
          }}
          className="relative z-10 flex-1 overflow-hidden"
          style={{
            padding: hasCustomShape
              ? isStructuredTableShape(node.pwShape)
                ? "2px"
                : resolveShapeTextPadding(node.pwShape, node.pwCustomStencil?.textBox) ??
                  getShapeTextPadding(node.pwShape)
              : "10px 12px",
          }}
        >
          <CanvasNodeBody
            node={node}
            linkedNote={linkedNote}
            pageTitle={pageTitle}
            canvasTitle={canvasTitle}
            isEditing={isEditing}
            isLocked={isLocked}
            strokeColor={customStroke}
            onStopEdit={onStopEdit}
            onUpdateNode={onUpdateNode}
            onPushHistorySnapshot={onPushHistorySnapshot}
            onSaveLinkedNote={onSaveLinkedNote}
            onOpenNote={onOpenNote}
            onOpenDocument={onOpenDocument}
            onOpenNoteByTitle={onOpenNoteByTitle}
          />
        </div>
      )}

      <CanvasNodeHandles
        node={node}
        canInteract={canInteract}
        isEditing={isEditing}
        isConnecting={isConnecting}
        isGroup={isGroup}
        isLocked={isLocked}
        selected={selected}
        showQuickCloneArrows={showQuickCloneArrows}
        showConnectionPoints={showConnectionPoints}
        activeHoverPort={activeHoverPort}
        onStartConnect={onStartConnect}
        onCompleteConnect={onCompleteConnect}
        onQuickClone={onQuickClone}
        onStartRotate={onStartRotate}
        onStartResize={onStartResize}
        onAutosize={onAutosize}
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
