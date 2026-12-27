"use client";

import type { RefObject } from "react";
import {
  Bold,
  Check,
  CheckSquare,
  Code,
  ExternalLink,
  Heading2,
  Italic,
} from "lucide-react";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import type { JsonCanvasNode, NoteItem } from "@/contracts";
import { CANVAS_CARD_PREVIEW_MAX_CHARS } from "../../schemas";
import { resolvePlaceholders } from "./engine/placeholders";

interface PlaceholderContext {
  pageTitle?: string;
  canvasTitle?: string;
}

export function NodeRichTableBody({
  node,
  fontSize,
  textColor,
  strokeColor,
  placeholderCtx,
}: {
  node: JsonCanvasNode;
  fontSize: number;
  textColor?: string;
  strokeColor: string;
  placeholderCtx: PlaceholderContext;
}) {
  const tbl = node.pwTableData;
  if (!tbl || tbl.rows.length === 0) return null;
  return (
    <div className="h-full w-full overflow-auto select-none">
      <table
        className="w-full border-collapse text-left"
        style={{ fontSize: Math.max(10, fontSize - 1), color: textColor }}
      >
        <tbody>
          {tbl.rows.map((row, ri) => (
            <tr key={ri}>
              {row.map((cell, ci) => {
                const isHeader = Boolean(tbl.headerRow && ri === 0);
                const Tag = isHeader ? "th" : "td";
                return (
                  <Tag
                    key={ci}
                    className="border px-2 py-1 align-top"
                    style={{
                      borderColor: strokeColor,
                      fontWeight: isHeader ? 700 : 400,
                      backgroundColor: isHeader ? "var(--accent-soft)" : "transparent",
                      width: tbl.colWidths?.[ci] ? `${tbl.colWidths[ci]}px` : undefined,
                    }}
                  >
                    {resolvePlaceholders(cell, node, placeholderCtx)}
                  </Tag>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function NodeTextEditorBody({
  node,
  draft,
  textareaRef,
  textColor,
  fontFamily,
  fontSize,
  onDraftChange,
  onWrapSelection,
  onCommitEdit,
}: {
  node: JsonCanvasNode;
  draft: string;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  textColor?: string;
  fontFamily?: string;
  fontSize: number;
  onDraftChange: (value: string) => void;
  onWrapSelection: (before: string, after?: string) => void;
  onCommitEdit: () => void;
}) {
  const style = node.pwStyle ?? {};
  const isCustomShape = Boolean(node.pwShape || node.pwCustomStencil);
  return (
    <div
      className={`flex h-full flex-col ${isCustomShape ? "justify-center" : "gap-1"}`}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {!isCustomShape && (
        <div
          className="flex items-center gap-0.5 border-b pb-1"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              onWrapSelection("**");
            }}
            className="rounded p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
            title="Bold"
          >
            <Bold className="h-3 w-3" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              onWrapSelection("*");
            }}
            className="rounded p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
            title="Italic"
          >
            <Italic className="h-3 w-3" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              onWrapSelection("## ", "");
            }}
            className="rounded p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
            title="Heading"
          >
            <Heading2 className="h-3 w-3" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              onWrapSelection("- [ ] ", "");
            }}
            className="rounded p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
            title="Checklist"
          >
            <CheckSquare className="h-3 w-3" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              onWrapSelection("`");
            }}
            className="rounded p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
            title="Code"
          >
            <Code className="h-3 w-3" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              onCommitEdit();
            }}
            className="ml-auto rounded px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer"
            style={{ backgroundColor: "var(--accent)", color: "#fff" }}
          >
            <Check className="h-3 w-3" />
          </button>
        </div>
      )}
      <textarea
        ref={textareaRef}
        autoFocus
        value={draft}
        onChange={(e) => onDraftChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" || ((e.ctrlKey || e.metaKey) && e.key === "Enter")) {
            e.preventDefault();
            onCommitEdit();
          }
        }}
        onBlur={onCommitEdit}
        className="h-full w-full resize-none bg-transparent outline-none"
        style={{
          color: textColor,
          fontFamily,
          fontSize,
          textAlign: style.textAlign ?? (isCustomShape ? "center" : undefined),
          fontWeight: style.fontWeight,
          fontStyle: style.fontStyle,
          lineHeight: style.lineHeight ?? 1.45,
        }}
      />
    </div>
  );
}

export function NodeTextPreviewBody({
  node,
  locale,
  textColor,
  fontFamily,
  fontSize,
  placeholderCtx,
  onOpenDocument,
  onOpenNoteByTitle,
}: {
  node: JsonCanvasNode;
  locale: string;
  textColor?: string;
  fontFamily?: string;
  fontSize: number;
  placeholderCtx: PlaceholderContext;
  onOpenDocument?: (docId: string, unitIndex?: number) => void;
  onOpenNoteByTitle?: (title: string) => void;
}) {
  const style = node.pwStyle ?? {};
  const content = resolvePlaceholders(node.text || "", node, placeholderCtx);
  const alignItems =
    style.verticalAlign === "top"
      ? "items-start"
      : style.verticalAlign === "bottom"
        ? "items-end"
        : node.pwShape
          ? "items-center"
          : "items-start";

  return (
    <div
      className={`flex h-full w-full ${alignItems} select-none overflow-hidden`}
      style={{
        color: textColor,
        fontFamily,
        fontSize,
        fontWeight: style.fontWeight,
        fontStyle: style.fontStyle,
        textDecoration: style.textDecoration,
        lineHeight: style.lineHeight,
        textAlign: style.textAlign,
      }}
    >
      <div
        className="w-full break-words"
        style={
          style.textBg
            ? {
                backgroundColor: style.textBg,
                borderRadius: 4,
                padding: "2px 6px",
              }
            : undefined
        }
      >
        {content ? (
          <div className="inline-flex max-w-full items-center justify-center gap-1.5">
            {style.iconBadge && style.iconPosition === "inline" && (
              <span className="shrink-0 text-base leading-none">{style.iconBadge}</span>
            )}
            <NoteMarkdown
              content={
                content.length > CANVAS_CARD_PREVIEW_MAX_CHARS
                  ? `${content.slice(0, CANVAS_CARD_PREVIEW_MAX_CHARS)}\n\n…`
                  : content
              }
              enableObsidian
              onOpenDocument={(id) => onOpenDocument?.(id)}
              onOpenWikiLink={(title) => onOpenNoteByTitle?.(title)}
              compact
            />
          </div>
        ) : (
          <span className="italic opacity-45 text-xs">
            {locale === "vi" ? "Nhấp đúp để nhập..." : "Double-click to edit..."}
          </span>
        )}
      </div>
    </div>
  );
}

export function NodeFileCardBody({
  node,
  linkedNote,
  isEditing,
  isLocked,
  noteDraft,
  textareaRef,
  locale,
  openFullNoteLabel,
  onLinkedNoteChange,
  onCommitLinkedNoteEdit,
  onOpenNote,
  onOpenDocument,
  onOpenNoteByTitle,
}: {
  node: JsonCanvasNode;
  linkedNote?: NoteItem | null;
  isEditing: boolean;
  isLocked: boolean;
  noteDraft: string;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  locale: string;
  openFullNoteLabel: string;
  onLinkedNoteChange: (val: string) => void;
  onCommitLinkedNoteEdit: () => void;
  onOpenNote?: (note: NoteItem) => void;
  onOpenDocument?: (docId: string, unitIndex?: number) => void;
  onOpenNoteByTitle?: (title: string) => void;
}) {
  if (linkedNote) {
    if (isEditing && !isLocked) {
      return (
        <div
          className="flex h-full flex-col gap-1.5"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <textarea
            ref={textareaRef}
            autoFocus
            value={noteDraft}
            onChange={(e) => onLinkedNoteChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" || ((e.ctrlKey || e.metaKey) && e.key === "Enter")) {
                e.preventDefault();
                onCommitLinkedNoteEdit();
              }
            }}
            onBlur={onCommitLinkedNoteEdit}
            className="flex-1 w-full resize-none bg-transparent text-xs font-mono leading-relaxed outline-none"
          />
        </div>
      );
    }
    return (
      <div className="space-y-2 select-none">
        <NoteMarkdown
          content={
            linkedNote.content.length > CANVAS_CARD_PREVIEW_MAX_CHARS
              ? `${linkedNote.content.slice(0, CANVAS_CARD_PREVIEW_MAX_CHARS)}\n\n…`
              : linkedNote.content
          }
          enableObsidian
          onOpenDocument={(id) => onOpenDocument?.(id)}
          onOpenWikiLink={(title) => onOpenNoteByTitle?.(title)}
          compact
        />
        {linkedNote.content.length > CANVAS_CARD_PREVIEW_MAX_CHARS && onOpenNote && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onOpenNote(linkedNote);
            }}
            className="text-[10px] font-semibold hover:underline cursor-pointer"
            style={{ color: "var(--accent)" }}
          >
            {openFullNoteLabel}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2 select-none">
      <p className="text-xs font-semibold leading-snug">
        {node.label || node.file || "Document"}
      </p>
      {node.pwDocId && onOpenDocument && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => onOpenDocument(node.pwDocId!, node.pwUnitIndex)}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer"
          style={{
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent)",
          }}
        >
          <ExternalLink className="h-3 w-3" />
          <span>{locale === "vi" ? "Mở tài liệu" : "Open Document"}</span>
        </button>
      )}
    </div>
  );
}

export function NodeLinkCardBody({ node }: { node: JsonCanvasNode }) {
  return (
    <div className="space-y-1.5 select-none">
      <p className="font-semibold text-xs leading-snug break-all">
        {node.label || node.url}
      </p>
      {node.url && (
        <a
          href={node.url}
          target="_blank"
          rel="noopener noreferrer"
          onPointerDown={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1 text-[11px] hover:underline"
          style={{ color: "var(--accent)" }}
        >
          <ExternalLink className="h-3 w-3" />
          <span className="truncate max-w-[200px]">{node.url}</span>
        </a>
      )}
    </div>
  );
}
