"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bold,
  Check,
  CheckSquare,
  Code,
  ExternalLink,
  Heading2,
  Italic,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import type { JsonCanvasNode, NoteItem } from "@/contracts";
import { CANVAS_CARD_PREVIEW_MAX_CHARS } from "../../schemas";
import { isStructuredTableShape } from "./canvas-shapes";
import {
  getFontFamilyCss,
  getReadableTextColorForFill,
} from "./canvas-style-presets";
import { resolvePlaceholders } from "./engine/placeholders";
import { CanvasDynamicTableBody } from "./CanvasDynamicTableBody";

interface CanvasNodeBodyProps {
  node: JsonCanvasNode;
  linkedNote?: NoteItem | null;
  pageTitle?: string;
  canvasTitle?: string;
  isEditing: boolean;
  isLocked: boolean;
  strokeColor: string;
  onStopEdit: () => void;
  onUpdateNode: (patch: Partial<JsonCanvasNode>, recordHistory?: boolean) => void;
  onPushHistorySnapshot?: () => void;
  onSaveLinkedNote?: (noteId: string, content: string) => void;
  onOpenNote?: (note: NoteItem) => void;
  onOpenDocument?: (docId: string, unitIndex?: number) => void;
  onOpenNoteByTitle?: (title: string) => void;
}

export function CanvasNodeBody({
  node,
  linkedNote,
  pageTitle,
  canvasTitle,
  isEditing,
  isLocked,
  strokeColor,
  onStopEdit,
  onUpdateNode,
  onPushHistorySnapshot,
  onSaveLinkedNote,
  onOpenNote,
  onOpenDocument,
  onOpenNoteByTitle,
}: CanvasNodeBodyProps) {
  const { t, locale } = useApp();
  const [draft, setDraft] = useState(node.text || "");
  const [noteDraft, setNoteDraft] = useState(linkedNote?.content || "");
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const committedRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingLinkedSave = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (isEditing) {
      committedRef.current = false;
      setDraft(node.text || "");
      setNoteDraft(linkedNote?.content || "");
      onPushHistorySnapshot?.();
      setTimeout(() => {
        textareaRef.current?.focus();
      }, 15);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEditing, node.id]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      pendingLinkedSave.current?.();
      pendingLinkedSave.current = null;
    };
  }, []);

  const commitTextEdit = () => {
    if (committedRef.current) return;
    committedRef.current = true;
    if (!isLocked && draftRef.current !== (node.text || "")) {
      onUpdateNode({ text: draftRef.current }, false);
    }
    onStopEdit();
  };

  const handleLinkedNoteChange = (val: string) => {
    setNoteDraft(val);
    if (!linkedNote || !onSaveLinkedNote) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    pendingLinkedSave.current = () => onSaveLinkedNote(linkedNote.id, val);
    saveTimerRef.current = setTimeout(() => {
      pendingLinkedSave.current?.();
      pendingLinkedSave.current = null;
      saveTimerRef.current = null;
    }, 500);
  };

  const commitLinkedNoteEdit = () => {
    if (committedRef.current) return;
    committedRef.current = true;
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    pendingLinkedSave.current?.();
    pendingLinkedSave.current = null;
    onStopEdit();
  };

  const wrapSelection = (before: string, after = before) => {
    const el = textareaRef.current;
    if (!el) return;
    const s = el.selectionStart;
    const e = el.selectionEnd;
    const val = draftRef.current;
    const next = val.slice(0, s) + before + val.slice(s, e) + after + val.slice(e);
    setDraft(next);
    draftRef.current = next;
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(s + before.length, e + before.length);
    }, 10);
  };

  const style = node.pwStyle ?? {};
  const textColor = getReadableTextColorForFill(style.fill, style.textColor);
  const fontFamily = getFontFamilyCss(style.fontFamily);
  const fontSize = style.fontSize ?? 13;
  const placeholderCtx = { pageTitle, canvasTitle };

  // 1. Image card
  if (node.pwAssetUrl) {
    return (
      <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-lg bg-black/5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={node.pwAssetUrl}
          alt={node.label || node.file || "Canvas image"}
          draggable={false}
          className="h-full w-full object-contain select-none"
        />
      </div>
    );
  }

  // 2. Interactive Rich Table (`pwTableData`)
  if (node.type === "text" && !isEditing && node.pwTableData && node.pwTableData.rows.length > 0) {
    const tbl = node.pwTableData;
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

  // 2b. Structured UML Class / ERD Table shape (when not editing title)
  if (
    node.type === "text" &&
    isStructuredTableShape(node.pwShape)
  ) {
    return (
      <CanvasDynamicTableBody
        node={node}
        title={resolvePlaceholders(node.text || node.label || "Entity", node, placeholderCtx)}
        rawTitle={node.text || node.label || ""}
        rows={(node.pwTableRows || []).map((r) => resolvePlaceholders(r, node, placeholderCtx))}
        rawRows={node.pwTableRows || []}
        textColor={textColor}
        strokeColor={strokeColor}
        fontSize={fontSize}
        isLocked={isLocked}
        isEditing={isEditing}
        onUpdateNode={onUpdateNode}
      />
    );
  }

  // 3. Text / Shape card
  if (node.type === "text") {
    if (isEditing && !isLocked) {
      const isCustomShape = Boolean(node.pwShape || node.pwCustomStencil);
      return (
        <div
          className={`flex h-full flex-col ${isCustomShape ? "justify-center" : "gap-1"}`}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {!isCustomShape && (
            <div className="flex items-center gap-0.5 border-b pb-1" style={{ borderColor: "var(--border-subtle)" }}>
              <button type="button" onMouseDown={(e) => { e.preventDefault(); wrapSelection("**"); }} className="rounded p-1 hover:bg-[var(--bg-hover)] cursor-pointer" title="Bold"><Bold className="h-3 w-3" /></button>
              <button type="button" onMouseDown={(e) => { e.preventDefault(); wrapSelection("*"); }} className="rounded p-1 hover:bg-[var(--bg-hover)] cursor-pointer" title="Italic"><Italic className="h-3 w-3" /></button>
              <button type="button" onMouseDown={(e) => { e.preventDefault(); wrapSelection("## ", ""); }} className="rounded p-1 hover:bg-[var(--bg-hover)] cursor-pointer" title="Heading"><Heading2 className="h-3 w-3" /></button>
              <button type="button" onMouseDown={(e) => { e.preventDefault(); wrapSelection("- [ ] ", ""); }} className="rounded p-1 hover:bg-[var(--bg-hover)] cursor-pointer" title="Checklist"><CheckSquare className="h-3 w-3" /></button>
              <button type="button" onMouseDown={(e) => { e.preventDefault(); wrapSelection("`"); }} className="rounded p-1 hover:bg-[var(--bg-hover)] cursor-pointer" title="Code"><Code className="h-3 w-3" /></button>
              <button type="button" onMouseDown={(e) => { e.preventDefault(); commitTextEdit(); }} className="ml-auto rounded px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer" style={{ backgroundColor: "var(--accent)", color: "#fff" }}>
                <Check className="h-3 w-3" />
              </button>
            </div>
          )}
          <textarea
            ref={textareaRef}
            autoFocus
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              draftRef.current = e.target.value;
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape" || ((e.ctrlKey || e.metaKey) && e.key === "Enter")) {
                e.preventDefault();
                commitTextEdit();
              }
            }}
            onBlur={commitTextEdit}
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

    const rawContent = node.text || "";
    const content = resolvePlaceholders(rawContent, node, placeholderCtx);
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

  // 4. Embedded Vault Note / Document card
  if (node.type === "file") {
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
              onChange={(e) => handleLinkedNoteChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" || ((e.ctrlKey || e.metaKey) && e.key === "Enter")) {
                  e.preventDefault();
                  commitLinkedNoteEdit();
                }
              }}
              onBlur={commitLinkedNoteEdit}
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
              {t("canvasOpenFullNote")}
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

  // 5. Link card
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
