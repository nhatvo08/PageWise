"use client";

import { ArrowUpRight, Check, Loader2, Pencil, X } from "lucide-react";
import type { JsonCanvasData } from "@/contracts";
import { translations, type Locale } from "@/lib/i18n/translations";
import type { NoteAction, NoteActionResult } from "../note-actions";
import { MarkdownDiffView } from "./MarkdownDiffView";

type TranslationDict = (typeof translations)[Locale];

export const SAFE_CREATE_KINDS = new Set<NoteAction["kind"]>([
  "create_note",
  "daily_note",
  "create_folder",
  "create_canvas",
]);

const DELETE_KINDS = new Set<NoteAction["kind"]>([
  "delete_note",
  "delete_folder",
  "delete_canvas",
]);

function targetUrl(target: NoteActionResult): string {
  if (target.deleted || target.type === "folder") return "/notes";
  return `/notes?${target.type}Id=${encodeURIComponent(target.id)}`;
}

export function getInitialDraftTitle(data: NoteAction): string {
  return data.kind === "update_note" ? data.changes.title ?? data.title : data.title;
}

export function getInitialDraftBody(data: NoteAction): string {
  if (data.kind === "create_note" || data.kind === "daily_note") return data.contentMarkdown;
  if (data.kind === "update_note") {
    return data.replace?.after ?? data.append ?? data.changes.content ?? "";
  }
  return "";
}

export function isNoteActionEditable(data: NoteAction): boolean {
  if (data.kind === "create_note" || data.kind === "daily_note") return true;
  if (data.kind === "update_note") {
    return Boolean(data.replace || data.append || data.changes.content || data.changes.title);
  }
  return false;
}

export function getNoteActionTitle(kind: NoteAction["kind"], t: TranslationDict): string {
  const titles: Record<NoteAction["kind"], string> = {
    create_note: t.noteDraft,
    update_note: t.noteEdit,
    delete_note: t.noteDeleteNote,
    daily_note: t.noteJournal,
    create_folder: t.noteFolderDraft,
    update_folder: t.noteUpdateFolder,
    delete_folder: t.noteDeleteFolder,
    create_canvas: t.noteCanvasDraft,
    update_canvas: t.noteUpdateCanvas,
    delete_canvas: t.noteDeleteCanvas,
  };
  return titles[kind];
}

function collectNoteInfoDetails(
  data: Extract<NoteAction, { kind: "create_note" | "update_note" }>,
  t: TranslationDict
): string[] {
  const isUpdate = data.kind === "update_note";
  const info = isUpdate ? data.changes : data;
  const items: string[] = [];

  if (data.kind === "update_note" && data.changes.title) {
    items.push(`${t.noteReviewTitle} · ${data.changes.title}`);
  }
  if (data.kind === "update_note" && data.changes.updateIncomingLinks) items.push(t.noteReviewLink);
  if (info.category) items.push(`${t.noteReviewCategory} · ${info.category}`);
  if (info.isPinned !== undefined) {
    items.push(info.isPinned ? t.noteReviewPinned : t.noteReviewUnpinned);
  }
  if (info.tags && (info.tags.length > 0 || isUpdate)) {
    items.push(`${t.noteReviewTags} · ${info.tags.join(", ") || t.noteReviewNone}`);
  }
  if (info.aliases) {
    items.push(`${t.noteReviewAliases} · ${info.aliases.join(", ") || t.noteReviewNone}`);
  }
  if (info.properties && (Object.keys(info.properties).length > 0 || isUpdate)) {
    const propsText = Object.entries(info.properties)
      .map(([k, v]) => `${k} = ${v}`)
      .join(", ");
    items.push(`${t.noteReviewProperties} · ${propsText || t.noteReviewNone}`);
  }
  if (info.folderId !== undefined) {
    items.push(`${t.noteReviewFolder} · ${info.folderId ?? t.noteReviewRoot}`);
  }
  if (info.documentId !== undefined) {
    items.push(`${t.noteReviewSource} · ${info.documentId ?? t.noteReviewNone}`);
  }
  if (info.unitIndex || (isUpdate && info.unitIndex === null)) {
    items.push(`${t.noteReviewUnit} · ${info.unitIndex ?? t.noteReviewNone}`);
  }
  return items;
}

export function buildNoteActionDetails(data: NoteAction, t: TranslationDict): string[] {
  if (data.kind === "create_note" || data.kind === "update_note") {
    return collectNoteInfoDetails(data, t);
  }
  if (data.kind === "create_folder") {
    return data.parentId ? [`${t.noteReviewFolder} · ${data.parentId}`] : [];
  }
  if (data.kind === "update_folder") {
    const items: string[] = [];
    if (data.changes.name) items.push(`${t.noteReviewTitle} · ${data.changes.name}`);
    if (data.changes.parentId !== undefined) {
      items.push(`${t.noteReviewFolder} · ${data.changes.parentId ?? t.noteReviewRoot}`);
    }
    return items;
  }
  if (data.kind === "create_canvas") {
    return data.folderId !== undefined
      ? [`${t.noteReviewFolder} · ${data.folderId ?? t.noteReviewRoot}`]
      : [];
  }
  if (data.kind === "update_canvas") {
    const items: string[] = [];
    if (data.changes.title) items.push(`${t.noteReviewTitle} · ${data.changes.title}`);
    if (data.changes.folderId !== undefined) {
      items.push(`${t.noteReviewFolder} · ${data.changes.folderId ?? t.noteReviewRoot}`);
    }
    if (data.changes.data) {
      items.push(`${data.changes.data.nodes.length} cards · ${data.changes.data.edges.length} links`);
    }
    return items;
  }
  if (DELETE_KINDS.has(data.kind)) {
    return [t.noteReviewDelete];
  }
  return [];
}

export function buildNoteActionEdits(
  data: NoteAction,
  draftTitle: string,
  draftBody: string
): Record<string, string> | undefined {
  const edits: Record<string, string> = {};
  const trimmedTitle = draftTitle.trim();

  if (data.kind === "create_note") {
    if (trimmedTitle && trimmedTitle !== data.title) edits.title = trimmedTitle;
    if (draftBody && draftBody !== data.contentMarkdown) edits.contentMarkdown = draftBody;
  } else if (data.kind === "daily_note") {
    if (draftBody && draftBody !== data.contentMarkdown) edits.contentMarkdown = draftBody;
  } else if (data.kind === "update_note") {
    const origTitle = data.changes.title ?? data.title;
    if (trimmedTitle && trimmedTitle !== origTitle) edits.title = trimmedTitle;
    if (data.replace && draftBody !== data.replace.after) edits.replaceAfter = draftBody;
    else if (data.append && draftBody && draftBody !== data.append) edits.append = draftBody;
    else if (data.changes.content && draftBody && draftBody !== data.changes.content) {
      edits.content = draftBody;
    }
  }
  return Object.keys(edits).length > 0 ? edits : undefined;
}

function formatCanvasPreview(canvas: JsonCanvasData): string {
  return [
    ...canvas.nodes.map((n) => `${n.id}. ${n.text || n.label || ""}`),
    ...canvas.edges.map((e) => `${e.fromNode} → ${e.toNode}  ${e.label || ""}`),
  ].join("\n");
}

function getPreviewText(data: NoteAction, locale: Locale): string {
  const t = translations[locale];
  if (data.kind === "create_canvas") {
    return formatCanvasPreview(data.data);
  }
  if (data.kind === "update_canvas") {
    return data.changes.data ? formatCanvasPreview(data.changes.data) : "";
  }
  if (data.kind === "create_folder") return data.parentId || t.noteReviewRoot;
  if (data.kind === "update_folder") {
    return data.changes.parentId !== undefined ? data.changes.parentId ?? t.noteReviewRoot : "";
  }
  if (data.kind === "daily_note" || data.kind === "create_note") return data.contentMarkdown;
  if (data.kind !== "update_note") return "";
  if (data.replace) return `− ${data.replace.before}\n\n+ ${data.replace.after}`;
  return data.append || data.changes.content || "";
}

export function NoteProposalEditFields({
  data, draftTitle, setDraftTitle, draftBody, setDraftBody,
}: {
  data: NoteAction;
  draftTitle: string;
  setDraftTitle: (v: string) => void;
  draftBody: string;
  setDraftBody: (v: string) => void;
}) {
  return (
    <div className="space-y-2">
      {(data.kind === "create_note" || data.kind === "update_note") && (
        <input
          type="text"
          value={draftTitle}
          onChange={(e) => setDraftTitle(e.target.value)}
          className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-semibold outline-none"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        />
      )}
      <textarea
        rows={6}
        value={draftBody}
        onChange={(e) => setDraftBody(e.target.value)}
        className="w-full rounded-lg border px-2.5 py-2 font-mono text-[11.5px] leading-relaxed outline-none"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
      />
    </div>
  );
}

export function NoteProposalPreviewBody({
  data, draftTitle, draftBody, target, details, locale, t, onOpenNote,
}: {
  data: NoteAction;
  draftTitle: string;
  draftBody: string;
  target: NoteActionResult | undefined;
  details: string[];
  locale: Locale;
  t: TranslationDict;
  onOpenNote?: (noteId: string) => void;
}) {
  const showDiff = data.kind === "update_note" && Boolean(data.replace || data.append);
  const body =
    data.kind === "create_note" || data.kind === "daily_note"
      ? draftBody
      : data.kind === "update_note" && data.changes.content
        ? draftBody
        : getPreviewText(data, locale);

  const updateNoteModeLabel =
    data.kind === "update_note"
      ? data.append
        ? t.noteAppend
        : data.replace
          ? t.notePassage
          : data.changes.content
            ? t.noteRewrite
            : null
      : null;

  return (
    <>
      <div className="text-sm font-semibold">{draftTitle || data.title}</div>
      {data.kind === "create_note" && data.fromReply && !target && <div>{t.noteReplyDraft}</div>}
      {data.kind === "update_note" && (
        <div className="flex flex-wrap gap-2 font-medium">
          {updateNoteModeLabel}
          {!target &&
            (onOpenNote ? (
              <button type="button" onClick={() => onOpenNote(data.noteId)} className="underline cursor-pointer">
                {t.noteReviewCurrent}
              </button>
            ) : (
              <a
                className="underline"
                target="_blank"
                rel="noopener noreferrer"
                href={targetUrl({ type: "note", id: data.noteId })}
              >
                {t.noteReviewCurrent}
              </a>
            ))}
        </div>
      )}
      {data.kind === "update_canvas" && !target && (
        <div className="flex flex-wrap gap-2 font-medium">
          <a
            className="underline"
            target="_blank"
            rel="noopener noreferrer"
            href={targetUrl({ type: "canvas", id: data.canvasId })}
          >
            {t.noteReviewCurrent}
          </a>
        </div>
      )}
      {details.length > 0 && <div className="text-[var(--text-secondary)]">{details.join("  ·  ")}</div>}
      {showDiff && data.kind === "update_note" ? (
        <MarkdownDiffView
          before={data.replace ? data.replace.before : ""}
          after={draftBody}
          locale={locale}
        />
      ) : (
        body && (
          <div className="max-h-64 overflow-y-auto pw-chat-scroll-subtle whitespace-pre-wrap rounded-lg bg-[var(--bg-secondary)] p-2 leading-relaxed">
            {body}
          </div>
        )
      )}
    </>
  );
}

export function NoteProposalFooter({
  data, target, t, locale, saving, dismissing, streaming, editing, isEditable,
  onOpenNote, onApprove, onToggleEdit, onDismiss,
}: {
  data: NoteAction;
  target: NoteActionResult | undefined;
  t: TranslationDict;
  locale: Locale;
  saving: boolean;
  dismissing: boolean;
  streaming?: boolean;
  editing: boolean;
  isEditable: boolean;
  onOpenNote?: (noteId: string) => void;
  onApprove: () => void;
  onToggleEdit: () => void;
  onDismiss: () => void;
}) {
  if (target) {
    const savedLinkLabel = target.deleted
      ? t.noteReviewOpenVault
      : target.type === "note"
        ? t.noteReviewOpen
        : target.type === "canvas"
          ? t.noteReviewOpenCanvas
          : t.noteReviewOpenVault;

    return (
      <div className="flex flex-wrap items-center gap-3">
        {onOpenNote && target.type === "note" && !target.deleted ? (
          <button
            type="button"
            onClick={() => onOpenNote(target.id)}
            className="inline-flex cursor-pointer items-center gap-1 font-semibold text-[var(--accent)] hover:underline"
          >
            <Check className="size-3.5" />
            {t.noteReviewOpen}
          </button>
        ) : (
          <a
            className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline"
            href={targetUrl(target)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Check className="size-3.5" />
            {savedLinkLabel}
            <ArrowUpRight className="size-3.5" />
          </a>
        )}
      </div>
    );
  }

  const approveLabel = streaming
    ? t.noteReviewWorking
    : data.kind === "create_note"
      ? t.noteReviewSave
      : DELETE_KINDS.has(data.kind)
        ? t.noteReviewDeleteAction
        : t.noteReviewApply;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={onApprove}
        disabled={saving || dismissing || streaming}
        className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 font-semibold text-[var(--accent-foreground)] disabled:opacity-60"
      >
        {saving && <Loader2 className="size-3.5 animate-spin" />}
        {approveLabel}
      </button>

      {isEditable && !streaming && (
        <button
          type="button"
          onClick={onToggleEdit}
          disabled={saving || dismissing}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium hover:opacity-90 disabled:opacity-50"
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
        >
          <Pencil className="size-3" />
          {editing
            ? locale === "vi" ? "Xem trước" : "Preview"
            : locale === "vi" ? "Chỉnh sửa" : "Edit"}
        </button>
      )}

      {!streaming && (
        <button
          type="button"
          onClick={onDismiss}
          disabled={saving || dismissing}
          className="ml-auto inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1.5 font-medium opacity-75 hover:opacity-100 disabled:opacity-40"
          style={{ color: "var(--text-muted)" }}
        >
          <X className="size-3.5" />
          {locale === "vi" ? "Bỏ qua" : "Dismiss"}
        </button>
      )}
    </div>
  );
}
