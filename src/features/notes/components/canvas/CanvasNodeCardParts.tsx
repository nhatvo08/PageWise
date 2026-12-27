"use client";

import type { CSSProperties } from "react";
import type { JsonCanvasNode, NoteItem } from "@/contracts";
import { HIGHLIGHT_COLOR_SWATCH } from "../HighlightCard";
import { resolveCanvasColor } from "./canvas-colors";
import { CANVAS_COLLAPSED_HEIGHT } from "./canvas-geometry";
import { computeNodeZIndex } from "./canvas-layers";
import type { CanvasToolMode } from "./canvas-prefs";
import {
  getShapeTextPadding,
  isStructuredTableShape,
  resolveShapeTextPadding,
} from "./canvas-shapes";
import { getReadableTextColorForFill } from "./canvas-style-presets";
import { adaptColorForTheme } from "./engine/adaptive-color";

type CanvasColorStyle = ReturnType<typeof resolveCanvasColor>;

export function deriveCardMetrics(
  node: JsonCanvasNode,
  layerOrder: number,
  layerOpacity: number,
  layerLocked: boolean,
  toolMode: CanvasToolMode
) {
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
  return {
    isGroup,
    isImage,
    isHighlight,
    isStroke,
    isLocked,
    isCollapsed,
    effectiveHeight,
    colorStyle,
    hasCustomShape,
    zIndex,
    nodeOpacity,
    canInteract,
  };
}

export function shouldShowCardBody(
  node: JsonCanvasNode,
  isGroup: boolean,
  isCollapsed: boolean,
  hasCustomShape: boolean,
  isEditing: boolean
): boolean {
  if (isGroup || isCollapsed) return false;
  if (!hasCustomShape || isEditing) return true;
  const pos = node.pwStyle?.labelPosition;
  return !pos || pos === "inside";
}

const GRADIENT_ANGLES: Record<string, string> = {
  horizontal: "90deg",
  diagonal: "135deg",
};

const GLASS_BG_IMAGE =
  "linear-gradient(180deg, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0.1) 48%, rgba(255,255,255,0) 52%, rgba(0,0,0,0.05) 100%)";

function getPlainTitle(text?: string): string {
  const first = (text || "")
    .split(/\r?\n/)
    .map((l) => l.replace(/^#+\s*/, "").trim())
    .find(Boolean);
  return first ? first.slice(0, 60) : "";
}

export function resolveCardColors(args: {
  node: JsonCanvasNode;
  isGroup: boolean;
  colorStyle: CanvasColorStyle;
  adaptiveColors: boolean;
  isDarkTheme: boolean;
  isSearchActive: boolean;
  selected: boolean;
}) {
  const { node, isGroup, colorStyle, adaptiveColors, isDarkTheme, isSearchActive, selected } = args;
  const fallbackFill = isGroup
    ? colorStyle?.bg || "color-mix(in srgb, var(--bg-secondary) 55%, transparent)"
    : colorStyle?.bg || "var(--bg-elevated)";
  const rawFill = node.pwStyle?.fill || fallbackFill;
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

  return { customFill, customStroke, highlightBarColor };
}

export function resolveCardHeaderTitle(args: {
  node: JsonCanvasNode;
  linkedNote?: NoteItem | null;
  isGroup: boolean;
  isImage: boolean;
  isHighlight: boolean;
}): string {
  const { node, linkedNote, isGroup, isImage, isHighlight } = args;
  if (isGroup) return node.label || "Group";
  if (isImage) return node.label || node.file || "Image";
  if (isHighlight) return node.label || "Highlight";
  if (node.type === "file") return linkedNote?.title || node.label || node.file || "Note";
  if (node.type === "link") return node.label || node.url || "Link";
  return getPlainTitle(node.text) || "Card";
}

function resolveCardBackgroundImage(
  node: JsonCanvasNode,
  hasCustomShape: boolean,
  customFill: string
): string | undefined {
  if (hasCustomShape) return undefined;
  const style = node.pwStyle;
  if (style?.fillGradient) {
    const angle = GRADIENT_ANGLES[style.gradientDir ?? ""] ?? "180deg";
    return `linear-gradient(${angle}, ${customFill}, ${style.fillGradient})`;
  }
  return style?.glass ? GLASS_BG_IMAGE : undefined;
}

function resolveCardBoxShadow(
  node: JsonCanvasNode,
  hasCustomShape: boolean
): string | undefined {
  const s = node.pwStyle;
  if (hasCustomShape || !s?.shadow) return undefined;
  const ox = s.shadowOffsetX ?? 0;
  const oy = s.shadowOffsetY ?? 8;
  const blur = s.shadowBlur ?? 20;
  return `${ox}px ${oy}px ${blur}px ${s.shadowColor || "rgba(0,0,0,0.16)"}`;
}

export function buildCardContainerStyle(args: {
  node: JsonCanvasNode;
  effectiveHeight: number;
  hasCustomShape: boolean;
  isGroup: boolean;
  customFill: string;
  customStroke: string;
  highlightBarColor: string | null;
  nodeOpacity: number;
  zIndex: number;
}): CSSProperties {
  const {
    node,
    effectiveHeight,
    hasCustomShape,
    isGroup,
    customFill,
    customStroke,
    highlightBarColor,
    nodeOpacity,
    zIndex,
  } = args;
  const pwStyle = node.pwStyle;
  const showDoubleBorder = !hasCustomShape && Boolean(pwStyle?.doubleBorder);
  const showHighlightBar = !hasCustomShape && Boolean(highlightBarColor);

  return {
    left: node.x,
    top: node.y,
    width: node.width,
    height: effectiveHeight,
    backgroundColor: hasCustomShape ? "transparent" : customFill,
    backgroundImage: resolveCardBackgroundImage(node, hasCustomShape, customFill),
    borderColor: hasCustomShape ? "transparent" : customStroke,
    borderWidth: hasCustomShape ? 0 : pwStyle?.strokeWidth ?? 1.5,
    borderStyle: hasCustomShape ? "none" : pwStyle?.strokeDash || (isGroup ? "dashed" : "solid"),
    borderRadius: !hasCustomShape && pwStyle?.borderRadius !== undefined ? pwStyle.borderRadius : undefined,
    borderLeftWidth: showHighlightBar ? 4 : undefined,
    borderLeftColor: showHighlightBar ? (highlightBarColor ?? undefined) : undefined,
    opacity: nodeOpacity,
    zIndex,
    transform: node.pwRotation ? `rotate(${node.pwRotation}deg)` : undefined,
    boxShadow: resolveCardBoxShadow(node, hasCustomShape),
    outline: showDoubleBorder ? `1.5px solid ${customStroke}` : undefined,
    outlineOffset: showDoubleBorder ? 3 : undefined,
  };
}

export function buildCardClassName(args: {
  isDropReplaceTarget: boolean;
  selected: boolean;
  hasCustomShape: boolean;
  isSearchMatch: boolean;
  canInteract: boolean;
  isLocked: boolean;
}): string {
  const { isDropReplaceTarget, selected, hasCustomShape, isSearchMatch, canInteract, isLocked } = args;
  const parts = ["group/node absolute flex flex-col rounded-xl transition-shadow"];
  if (isDropReplaceTarget) {
    parts.push("ring-2 ring-emerald-500 shadow-lg");
  } else if (selected && !hasCustomShape) {
    parts.push("ring-2 ring-[var(--accent)]/40 shadow-lg");
  } else if (selected && hasCustomShape) {
    parts.push("outline outline-1 outline-dashed outline-[var(--accent)]");
  }
  if (isSearchMatch) parts.push("ring-2 ring-amber-400");
  if (canInteract) {
    parts.push(isLocked ? "cursor-default" : "cursor-grab active:cursor-grabbing");
  }
  return parts.join(" ");
}

export function resolveCardBodyPadding(node: JsonCanvasNode, hasCustomShape: boolean): string {
  if (!hasCustomShape) return "10px 12px";
  if (isStructuredTableShape(node.pwShape)) return "2px";
  return (
    resolveShapeTextPadding(node.pwShape, node.pwCustomStencil?.textBox) ??
    getShapeTextPadding(node.pwShape)
  );
}

function resolveFarLodTitle(
  node: JsonCanvasNode,
  linkedNote: NoteItem | null | undefined,
  isGroup: boolean,
  isImage: boolean
): string {
  if (isGroup) return node.label || "Group";
  if (isImage) return node.label || node.file || "Image";
  if (node.type === "file") return linkedNote?.title || node.file || "Note";
  if (node.type === "link") return node.label || node.url || "Link";
  return getPlainTitle(node.text);
}

export function CanvasNodeFarLod({
  node,
  linkedNote,
  isGroup,
  isImage,
  effectiveHeight,
  colorStyle,
  adaptiveColors,
  isDarkTheme,
  isSearchActive,
  nodeOpacity,
  zIndex,
  onPointerDown,
  onDoubleClick,
}: {
  node: JsonCanvasNode;
  linkedNote?: NoteItem | null;
  isGroup: boolean;
  isImage: boolean;
  effectiveHeight: number;
  colorStyle: CanvasColorStyle;
  adaptiveColors: boolean;
  isDarkTheme: boolean;
  isSearchActive: boolean;
  nodeOpacity: number;
  zIndex: number;
  onPointerDown: (e: React.PointerEvent) => void;
  onDoubleClick: (e: React.MouseEvent) => void;
}) {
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
  const lodTitle = resolveFarLodTitle(node, linkedNote, isGroup, isImage);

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
      onPointerDown={onPointerDown}
      onDoubleClick={onDoubleClick}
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
