"use client";

import { memo, useEffect, useRef, useState } from "react";
import {
  FileText,
  BookOpen,
  ExternalLink,
  Globe,
  Highlighter,
  Image as ImageIcon,
  Lock,
  ChevronDown,
  ChevronRight,
  Bold,
  Italic,
  Heading2,
  CheckSquare,
  Code,
  Check,
  Pencil,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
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

interface CanvasNodeCardProps {
  node: JsonCanvasNode;
  linkedNote?: NoteItem | null;
  selected: boolean;
  isEditing: boolean;
  isConnecting?: boolean;
  isSearchMatch?: boolean;
  isSearchActive?: boolean;
  zoom: number;
  onSelect: (e: React.PointerEvent) => void;
  onStartDrag: (e: React.PointerEvent) => void;
  onStartResize: (handle: ResizeHandle, e: React.PointerEvent) => void;
  onStartConnect: (side: JsonCanvasSide, e: React.PointerEvent) => void;
  onCompleteConnect: (side?: JsonCanvasSide) => void;
  onStartEdit: () => void;
  onStopEdit: () => void;
  onUpdateNode: (patch: Partial<JsonCanvasNode>, recordHistory?: boolean) => void;
  onPushHistorySnapshot?: () => void;
  onSaveLinkedNote?: (noteId: string, content: string) => void;
  onOpenContextMenu: (e: React.MouseEvent) => void;
  onOpenNote?: (note: NoteItem) => void;
  onOpenDocument?: (docId: string, unitIndex?: number) => void;
}

const ANCHORS: Array<{ side: JsonCanvasSide; cls: string }> = [
  { side: "top", cls: "left-1/2 -top-2 -translate-x-1/2" },
  { side: "right", cls: "-right-2 top-1/2 -translate-y-1/2" },
  { side: "bottom", cls: "left-1/2 -bottom-2 -translate-x-1/2" },
  { side: "left", cls: "-left-2 top-1/2 -translate-y-1/2" },
];

const RESIZE_HANDLES: Array<{ handle: ResizeHandle; cls: string }> = [
  { handle: "nw", cls: "-top-1.5 -left-1.5 h-3 w-3 cursor-nwse-resize" },
  { handle: "ne", cls: "-top-1.5 -right-1.5 h-3 w-3 cursor-nesw-resize" },
  { handle: "sw", cls: "-bottom-1.5 -left-1.5 h-3 w-3 cursor-nesw-resize" },
  { handle: "se", cls: "-bottom-1.5 -right-1.5 h-3 w-3 cursor-nwse-resize" },
  { handle: "n", cls: "-top-1 left-3 right-3 h-2 cursor-ns-resize" },
  { handle: "s", cls: "-bottom-1 left-3 right-3 h-2 cursor-ns-resize" },
  { handle: "w", cls: "-left-1 top-3 bottom-3 w-2 cursor-ew-resize" },
  { handle: "e", cls: "-right-1 top-3 bottom-3 w-2 cursor-ew-resize" },
];

function getPlainTextTitle(text?: string): string {
  const first = (text || "")
    .split(/\r?\n/)
    .map((l) => l.replace(/^#+\s*/, "").trim())
    .find(Boolean);
  return first ? first.slice(0, 60) : "";
}

export const CanvasNodeCard = memo(function CanvasNodeCard({
  node,
  linkedNote,
  selected,
  isEditing,
  isConnecting = false,
  isSearchMatch = false,
  isSearchActive = false,
  zoom,
  onSelect,
  onStartDrag,
  onStartResize,
  onStartConnect,
  onCompleteConnect,
  onStartEdit,
  onStopEdit,
  onUpdateNode,
  onPushHistorySnapshot,
  onSaveLinkedNote,
  onOpenContextMenu,
  onOpenNote,
  onOpenDocument,
}: CanvasNodeCardProps) {
  const { t } = useApp();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [noteDraft, setNoteDraft] = useState(linkedNote?.content ?? "");
  const noteSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noteDraftRef = useRef(noteDraft);
  noteDraftRef.current = noteDraft;
  const linkedNoteRef = useRef(linkedNote);
  linkedNoteRef.current = linkedNote;
  const onSaveLinkedNoteRef = useRef(onSaveLinkedNote);
  onSaveLinkedNoteRef.current = onSaveLinkedNote;
  const noteDirtyRef = useRef(false);
  const textEditSnapshottedRef = useRef(false);
  const groupLabelSnapshottedRef = useRef(false);

  useEffect(() => {
    if (!isEditing) {
      textEditSnapshottedRef.current = false;
      if (linkedNote && !noteDirtyRef.current) {
        setNoteDraft(linkedNote.content);
        noteDraftRef.current = linkedNote.content;
      }
    }
  }, [linkedNote, isEditing]);

  useEffect(() => {
    return () => {
      const hadPendingTimer = Boolean(noteSaveTimerRef.current);
      if (noteSaveTimerRef.current) {
        clearTimeout(noteSaveTimerRef.current);
        noteSaveTimerRef.current = null;
      }
      const ln = linkedNoteRef.current;
      if (
        ln &&
        onSaveLinkedNoteRef.current &&
        (hadPendingTimer || noteDirtyRef.current) &&
        noteDraftRef.current !== ln.content
      ) {
        noteDirtyRef.current = false;
        onSaveLinkedNoteRef.current(ln.id, noteDraftRef.current);
      }
    };
  }, []);

  const colorStyle = resolveCanvasColor(node.color);
  const isGroup = node.type === "group";
  const isImage = node.type === "file" && Boolean(node.pwAssetUrl);
  const isHighlight = node.type === "text" && Boolean(node.pwHighlightId);
  const isCollapsed = Boolean(node.pwCollapsed) && !isGroup;
  const isLocked = Boolean(node.pwLocked);
  const showHeader = isGroup || node.type !== "text" || isHighlight || isCollapsed;

  const effectiveHeight = isCollapsed ? CANVAS_COLLAPSED_HEIGHT : node.height;
  const baseZ = isGroup ? 1 : 10 + (node.pwZIndex ?? 0);
  const zIndex = isGroup ? baseZ : selected ? Math.max(25, baseZ + 15) : baseZ;

  // Keep anchor handles easy to click when zoomed out
  const handleScale = Math.max(0.9, Math.min(1.8, 1 / Math.max(0.35, zoom)));

  const insertFormat = (prefix: string, suffix = "") => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const val = el.value;
    const selectedText = val.slice(start, end);
    const next =
      val.slice(0, start) + prefix + selectedText + suffix + val.slice(end);
    if (node.type === "text") {
      if (!textEditSnapshottedRef.current) {
        textEditSnapshottedRef.current = true;
        onPushHistorySnapshot?.();
      }
      onUpdateNode({ text: next }, false);
    } else if (node.type === "file" && linkedNote) {
      if (noteSaveTimerRef.current) {
        clearTimeout(noteSaveTimerRef.current);
        noteSaveTimerRef.current = null;
      }
      noteDirtyRef.current = false;
      noteDraftRef.current = next;
      setNoteDraft(next);
      onSaveLinkedNote?.(linkedNote.id, next);
    }
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + prefix.length + selectedText.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleLinkedNoteChange = (nextVal: string) => {
    noteDraftRef.current = nextVal;
    setNoteDraft(nextVal);
    if (!linkedNote || !onSaveLinkedNote) return;
    noteDirtyRef.current = true;
    if (noteSaveTimerRef.current) clearTimeout(noteSaveTimerRef.current);
    const targetId = linkedNote.id;
    noteSaveTimerRef.current = setTimeout(() => {
      noteSaveTimerRef.current = null;
      noteDirtyRef.current = false;
      onSaveLinkedNoteRef.current?.(targetId, nextVal);
    }, 550);
  };

  const finishLinkedNoteEdit = () => {
    if (noteSaveTimerRef.current) {
      clearTimeout(noteSaveTimerRef.current);
      noteSaveTimerRef.current = null;
    }
    if (
      linkedNote &&
      onSaveLinkedNote &&
      (noteDirtyRef.current || noteDraft !== linkedNote.content)
    ) {
      noteDirtyRef.current = false;
      onSaveLinkedNote(linkedNote.id, noteDraft);
    }
    onStopEdit();
  };

  const highlightBarColor =
    isHighlight && node.pwHighlightColor
      ? HIGHLIGHT_COLOR_SWATCH[node.pwHighlightColor] ||
        HIGHLIGHT_COLOR_SWATCH.yellow
      : undefined;

  return (
    <div
      data-canvas-node={node.id}
      style={{
        left: node.x,
        top: node.y,
        width: node.width,
        height: effectiveHeight,
        backgroundColor: isGroup
          ? colorStyle?.bg ||
            "color-mix(in srgb, var(--bg-secondary) 55%, transparent)"
          : colorStyle?.bg || "var(--bg-elevated)",
        borderColor: isSearchActive
          ? "#f59e0b"
          : selected
            ? "var(--accent)"
            : colorStyle?.border || "var(--border-strong)",
        borderLeftWidth: highlightBarColor ? 4 : undefined,
        borderLeftColor: highlightBarColor || undefined,
        zIndex,
      }}
      onPointerDown={(e) => {
        if (e.button === 1) return; // allow middle-click pan to bubble
        e.stopPropagation();
        onSelect(e);
        if (e.button === 0 && !isEditing && !isLocked) {
          onStartDrag(e);
        }
      }}
      onPointerUp={(e) => {
        if (isConnecting) {
          e.stopPropagation();
          onCompleteConnect(undefined);
        }
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onOpenContextMenu(e);
      }}
      className={`group absolute flex flex-col rounded-xl border-[1.75px] transition-shadow ${
        isGroup ? "border-dashed" : ""
      } ${
        selected
          ? "shadow-lg ring-2 ring-[var(--accent)]/25"
          : isSearchMatch
            ? "shadow-md ring-2 ring-amber-400/50"
            : "shadow-sm hover:shadow-md"
      } ${isConnecting ? "hover:ring-2 hover:ring-[var(--accent)]" : ""} ${
        !isEditing && !isLocked ? "cursor-grab active:cursor-grabbing" : ""
      }`}
    >
      {/* Header (shown for Groups, Notes, Docs, Links, Highlights, Images, or Collapsed Text cards) */}
      {showHeader && (
        <div
          className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold select-none shrink-0 ${
            isCollapsed ? "" : isGroup ? "border-b border-dashed" : "border-b"
          }`}
          style={{
            borderColor: "var(--border-subtle)",
            color: colorStyle?.border || "var(--text-secondary)",
          }}
        >
          {!isGroup && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onUpdateNode({ pwCollapsed: !isCollapsed });
              }}
              className="rounded p-0.5 hover:bg-[var(--bg-hover)] cursor-pointer opacity-70 hover:opacity-100"
              title={isCollapsed ? t("canvasExpand") : t("canvasCollapse")}
            >
              {isCollapsed ? (
                <ChevronRight className="h-3 w-3" />
              ) : (
                <ChevronDown className="h-3 w-3" />
              )}
            </button>
          )}

          {isImage && <ImageIcon className="h-3.5 w-3.5 shrink-0" />}
          {node.type === "file" && !isImage && (
            <FileText className="h-3.5 w-3.5 shrink-0" />
          )}
          {node.type === "link" && node.pwDocId && (
            <BookOpen className="h-3.5 w-3.5 shrink-0" />
          )}
          {node.type === "link" && !node.pwDocId && (
            <Globe className="h-3.5 w-3.5 shrink-0" />
          )}
          {isHighlight && <Highlighter className="h-3.5 w-3.5 shrink-0" />}

          {isGroup ? (
            <input
              value={node.label || ""}
              onFocus={() => {
                groupLabelSnapshottedRef.current = false;
              }}
              onBlur={() => {
                groupLabelSnapshottedRef.current = false;
              }}
              onChange={(e) => {
                if (!groupLabelSnapshottedRef.current) {
                  groupLabelSnapshottedRef.current = true;
                  onPushHistorySnapshot?.();
                }
                onUpdateNode({ label: e.target.value }, false);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              placeholder="Group"
              className="w-full bg-transparent text-xs font-bold outline-none"
            />
          ) : node.type === "file" ? (
            <span className="flex-1 truncate">
              {isImage
                ? node.label || node.file || "Image"
                : linkedNote?.title || node.file || "Note"}
            </span>
          ) : node.type === "link" ? (
            <span className="flex-1 truncate">
              {node.label || node.url || "Link"}
            </span>
          ) : isHighlight ? (
            <span className="flex-1 truncate text-[11px]">
              {node.label || "Highlight"}
            </span>
          ) : (
            <span
              className="flex-1 truncate"
              style={{ color: "var(--text-primary)" }}
            >
              {getPlainTextTitle(node.text) || t("canvasAddText")}
            </span>
          )}

          {node.type === "file" && !isImage && linkedNote && !isCollapsed && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                if (isEditing) finishLinkedNoteEdit();
                else onStartEdit();
              }}
              className="rounded p-0.5 hover:bg-[var(--bg-hover)] cursor-pointer opacity-70 hover:opacity-100"
              title={isEditing ? t("canvasDoneEditing") : t("canvasEditCard")}
            >
              {isEditing ? (
                <Check className="h-3 w-3" style={{ color: "var(--accent)" }} />
              ) : (
                <Pencil className="h-3 w-3" />
              )}
            </button>
          )}

          {isLocked && (
            <Lock
              className="h-3 w-3 shrink-0 opacity-75"
              aria-label={t("canvasLock")}
            />
          )}
        </div>
      )}

      {/* Subtle lock badge for headerless text cards */}
      {!showHeader && isLocked && (
        <div
          className="pointer-events-none absolute right-2 top-2 opacity-60"
          style={{ color: "var(--text-muted)" }}
        >
          <Lock className="h-3 w-3" />
        </div>
      )}

      {/* Body */}
      {!isGroup && !isCollapsed && (
        <div
          data-canvas-scroll="true"
          className={`flex flex-1 min-h-0 flex-col overflow-y-auto text-xs ${
            isImage ? "p-1.5" : "p-3"
          }`}
          onDoubleClick={(e) => {
            e.stopPropagation();
            if (node.type === "text") {
              onStartEdit();
            } else if (node.type === "file" && !isImage && linkedNote) {
              onStartEdit();
            } else if (node.type === "link" && node.pwDocId) {
              onOpenDocument?.(node.pwDocId, node.pwUnitIndex);
            }
          }}
        >
          {node.type === "text" ? (
            isEditing ? (
              <div
                className="flex h-full flex-col gap-1.5"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <div
                  className="flex items-center gap-0.5 border-b pb-1 shrink-0"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <button
                    type="button"
                    onClick={() => insertFormat("**", "**")}
                    className="rounded p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
                    title={t("editorBold")}
                  >
                    <Bold className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertFormat("*", "*")}
                    className="rounded p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
                    title={t("editorItalic")}
                  >
                    <Italic className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertFormat("## ")}
                    className="rounded p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
                    title={t("editorHeading")}
                  >
                    <Heading2 className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertFormat("- [ ] ")}
                    className="rounded p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
                    title={t("editorChecklist")}
                  >
                    <CheckSquare className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertFormat("`", "`")}
                    className="rounded p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
                    title={t("editorCode")}
                  >
                    <Code className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onStopEdit()}
                    className="ml-auto inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent)",
                    }}
                  >
                    <Check className="h-3 w-3" />
                    <span>{t("canvasDoneEditing")}</span>
                  </button>
                </div>
                <textarea
                  ref={textareaRef}
                  autoFocus
                  value={node.text || ""}
                  onChange={(e) => {
                    if (!textEditSnapshottedRef.current) {
                      textEditSnapshottedRef.current = true;
                      onPushHistorySnapshot?.();
                    }
                    onUpdateNode({ text: e.target.value }, false);
                  }}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Escape" ||
                      ((e.ctrlKey || e.metaKey) && e.key === "Enter")
                    ) {
                      e.preventDefault();
                      onStopEdit();
                    }
                  }}
                  placeholder={t("canvasDoubleClickEdit")}
                  className="flex-1 w-full resize-none bg-transparent text-xs font-mono leading-relaxed outline-none"
                />
              </div>
            ) : node.text?.trim() ? (
              <div className="space-y-2 select-none">
                <NoteMarkdown
                  content={node.text}
                  enableObsidian
                  onOpenDocument={(id) => onOpenDocument?.(id)}
                  compact
                />
                {isHighlight && node.pwDocId && onOpenDocument && (
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() =>
                      onOpenDocument(node.pwDocId!, node.pwUnitIndex)
                    }
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-medium cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent)",
                    }}
                  >
                    <ExternalLink className="h-2.5 w-2.5" />
                    <span>{t("canvasOpenDocReader")}</span>
                  </button>
                )}
              </div>
            ) : (
              <p
                className="italic text-[11px] select-none"
                style={{ color: "var(--text-muted)" }}
              >
                {t("canvasDoubleClickEdit")}
              </p>
            )
          ) : isImage ? (
            <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-lg bg-black/5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={node.pwAssetUrl}
                alt={node.label || node.file || "Canvas image"}
                draggable={false}
                className="h-full w-full object-contain select-none"
              />
            </div>
          ) : node.type === "file" ? (
            linkedNote ? (
              isEditing ? (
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
                      if (
                        e.key === "Escape" ||
                        ((e.ctrlKey || e.metaKey) && e.key === "Enter")
                      ) {
                        e.preventDefault();
                        finishLinkedNoteEdit();
                      }
                    }}
                    onBlur={finishLinkedNoteEdit}
                    className="flex-1 w-full resize-none bg-transparent text-xs font-mono leading-relaxed outline-none"
                  />
                </div>
              ) : (
                <div className="select-none">
                  <NoteMarkdown
                    content={linkedNote.content}
                    enableObsidian
                    onOpenDocument={(id) => onOpenDocument?.(id)}
                    compact
                  />
                </div>
              )
            ) : (
              <p className="italic" style={{ color: "var(--text-muted)" }}>
                {node.file || "Unlinked note"}
              </p>
            )
          ) : (
            <div className="space-y-2 select-none">
              <p className="font-semibold leading-snug">
                {node.label || node.url}
              </p>
              {node.text && (
                <p
                  className="text-[11px] leading-relaxed"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {node.text}
                </p>
              )}
              {node.pwDocId && onOpenDocument ? (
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
                  <span>{t("canvasOpenDocReader")}</span>
                </button>
              ) : node.url && /^https?:\/\//i.test(node.url) ? (
                <a
                  href={node.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onPointerDown={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium hover:underline"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  <ExternalLink className="h-3 w-3 shrink-0" />
                  <span className="truncate max-w-[200px]">{node.url}</span>
                </a>
              ) : null}
              {node.type === "link" && !node.pwDocId && linkedNote && onOpenNote && (
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => onOpenNote(linkedNote)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer"
                >
                  <ExternalLink className="h-3 w-3" />
                  <span>{t("canvasOpenNoteTab")}</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* 4 Edge Connection Anchor Handles */}
      {!isEditing &&
        ANCHORS.map((a) => (
          <div
            key={a.side}
            onPointerDown={(e) => {
              e.stopPropagation();
              if (e.button === 0) onStartConnect(a.side, e);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              onCompleteConnect(a.side);
            }}
            className={`absolute ${a.cls} h-4 w-4 rounded-full border-2 transition-opacity cursor-crosshair z-30 ${
              isConnecting || selected
                ? "opacity-95"
                : "opacity-0 group-hover:opacity-100"
            }`}
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--accent)",
              transform: `scale(${handleScale})`,
            }}
            title={t("canvasConnectHint")}
          />
        ))}

      {/* 8-Direction Resize Handles when selected & unlocked & expanded */}
      {selected &&
        !isLocked &&
        !isEditing &&
        !isCollapsed &&
        RESIZE_HANDLES.map((rh) => {
          const isCorner = rh.handle.length === 2;
          return (
            <div
              key={rh.handle}
              onPointerDown={(e) => {
                e.stopPropagation();
                if (e.button === 0) onStartResize(rh.handle, e);
              }}
              className={`absolute ${rh.cls} z-20 ${
                isCorner
                  ? "rounded-full border bg-[var(--bg-elevated)] shadow-sm"
                  : ""
              }`}
              style={
                isCorner ? { borderColor: "var(--accent)" } : undefined
              }
            />
          );
        })}
    </div>
  );
});
