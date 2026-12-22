"use client";

import type { JsonCanvasNode } from "@/contracts";
import { getFontFamilyCss } from "./canvas-style-presets";
import { resolvePlaceholders } from "./engine/placeholders";

interface CanvasNodeBadgesProps {
  node: JsonCanvasNode;
  onJumpToPage: ((pageId: string) => void) | undefined;
  onOpenNoteById: ((noteId: string) => void) | undefined;
  isEditing: boolean;
  hasCustomShape: boolean;
  isLocked: boolean;
  canInteract: boolean;
  onStartEdit: () => void;
  pageTitle: string | undefined;
  canvasTitle: string | undefined;
}

export function CanvasNodeBadges({
  node, onJumpToPage, onOpenNoteById, isEditing, hasCustomShape, isLocked, canInteract,
  onStartEdit, pageTitle, canvasTitle,
}: CanvasNodeBadgesProps) {
  return (
    <>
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
    </>
  );
}
