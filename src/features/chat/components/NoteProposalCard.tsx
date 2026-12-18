"use client";

import { useState } from "react";
import { ArrowUpRight, Check, Loader2, StickyNote } from "lucide-react";
import { notifyVaultChange } from "@/features/notes";
import { translations, type Locale } from "@/lib/i18n/translations";
import { ApiClientError, apiFetch } from "@/shared/api/http-client";
import type { NoteAction, NoteActionResult } from "../note-actions";
import type { ChatActionCardPart } from "../types";

interface Props {
  part: ChatActionCardPart;
  data: NoteAction;
  messageId: string;
  locale: Locale;
  streaming?: boolean;
}

function targetUrl(target: NoteActionResult) {
  if (target.deleted || target.type === "folder") return "/notes";
  return `/notes?${target.type}Id=${encodeURIComponent(target.id)}`;
}

function preview(data: NoteAction, locale: Locale) {
  const t = translations[locale];
  if (data.kind === "create_canvas") {
    return [
      ...data.data.nodes.map((n) => n.id + ". " + n.text),
      ...data.data.edges.map((e) => `${e.fromNode} → ${e.toNode}  ${e.label || ""}`),
    ].join("\n");
  }
  if (data.kind === "update_canvas") {
    if (!data.changes.data) return "";
    return [
      ...data.changes.data.nodes.map((n) => n.id + ". " + (n.text || n.label || "")),
      ...data.changes.data.edges.map((e) => `${e.fromNode} → ${e.toNode}  ${e.label || ""}`),
    ].join("\n");
  }
  if (data.kind === "create_folder") return data.parentId || t.noteReviewRoot;
  if (data.kind === "update_folder") {
    return data.changes.parentId !== undefined
      ? data.changes.parentId ?? t.noteReviewRoot
      : "";
  }
  if (data.kind === "daily_note" || data.kind === "create_note") {
    return data.contentMarkdown;
  }
  if (data.kind === "delete_note" || data.kind === "delete_folder" || data.kind === "delete_canvas") {
    return "";
  }
  if (data.replace) return "− " + data.replace.before + "\n\n+ " + data.replace.after;
  return data.append || data.changes.content || "";
}

export function NoteProposalCard({ part, data, messageId, locale, streaming }: Props) {
  const t = translations[locale];
  const [saved, setSaved] = useState(part.savedTarget);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const target = saved ?? part.savedTarget;
  const title = {
    create_note: t.noteDraft, update_note: t.noteEdit, delete_note: t.noteDeleteNote,
    daily_note: t.noteJournal, create_folder: t.noteFolderDraft,
    update_folder: t.noteUpdateFolder, delete_folder: t.noteDeleteFolder,
    create_canvas: t.noteCanvasDraft, update_canvas: t.noteUpdateCanvas,
    delete_canvas: t.noteDeleteCanvas,
  }[data.kind];
  const info =
    data.kind === "update_note"
      ? data.changes
      : data.kind === "create_note"
        ? data
        : null;
  const folderId =
    data.kind === "create_canvas" || data.kind === "update_canvas"
      ? data.kind === "update_canvas"
        ? data.changes.folderId
        : data.folderId
      : info?.folderId;
  const details = [
    info && data.kind === "update_note" && info.title && t.noteReviewTitle + " · " + info.title,
    data.kind === "update_note" && data.changes.updateIncomingLinks && t.noteReviewLink,
    info?.category && t.noteReviewCategory + " · " + info.category,
    info?.isPinned !== undefined && (info.isPinned ? t.noteReviewPinned : t.noteReviewUnpinned),
    info?.tags && (info.tags.length || data.kind === "update_note") && t.noteReviewTags + " · " + (info.tags.join(", ") || t.noteReviewNone),
    info?.aliases && t.noteReviewAliases + " · " + (info.aliases.join(", ") || t.noteReviewNone),
    info?.properties && (Object.keys(info.properties).length || data.kind === "update_note") &&
      t.noteReviewProperties + " · " + (Object.entries(info.properties).map(([k, v]) => k + " = " + v).join(", ") || t.noteReviewNone),
    folderId !== undefined && t.noteReviewFolder + " · " + (folderId ?? t.noteReviewRoot),
    info?.documentId !== undefined && t.noteReviewSource + " · " + (info.documentId ?? t.noteReviewNone),
    info && (info.unitIndex || (data.kind === "update_note" && info.unitIndex === null)) &&
      t.noteReviewUnit + " · " + (info.unitIndex ?? t.noteReviewNone),
    data.kind === "create_folder" && data.parentId && t.noteReviewFolder + " · " + data.parentId,
    data.kind === "update_folder" && data.changes.name && t.noteReviewTitle + " · " + data.changes.name,
    data.kind === "update_folder" && data.changes.parentId !== undefined &&
      t.noteReviewFolder + " · " + (data.changes.parentId ?? t.noteReviewRoot),
    data.kind === "update_canvas" && data.changes.title && t.noteReviewTitle + " · " + data.changes.title,
    data.kind === "update_canvas" && data.changes.folderId !== undefined &&
      t.noteReviewFolder + " · " + (data.changes.folderId ?? t.noteReviewRoot),
    data.kind === "update_canvas" && data.changes.data &&
      `${data.changes.data.nodes.length} cards · ${data.changes.data.edges.length} links`,
    (data.kind === "delete_note" || data.kind === "delete_folder" || data.kind === "delete_canvas") &&
      t.noteReviewDelete,
  ].filter(Boolean);
  const body = preview(data, locale);

  async function approve() {
    if (saving || target || streaming) return;
    setSaving(true);
    setError("");
    try {
      const result = await apiFetch<{ target: NoteActionResult }>("/api/chat/note-actions", {
        method: "POST", body: { messageId, cardId: part.id, locale },
      });
      setSaved(result.target);
      notifyVaultChange();
    } catch (err) {
      setError(err instanceof ApiClientError
        ? err.status === 404 ? t.noteReviewMissing : err.message
        : t.noteReviewError);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="my-3 min-w-0 space-y-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] p-3 text-xs [overflow-wrap:anywhere]">
      <div className="flex items-center gap-1.5 font-semibold text-[var(--accent)]">
        <StickyNote className="size-4 shrink-0" />{title}
        <span className="ml-auto text-[11px]" role="status">
          {target ? t.noteReviewSaved : t.notePending}
        </span>
      </div>
      <div className="text-sm font-semibold">{data.title}</div>
      {data.kind === "create_note" && data.fromReply && !target && <div>{t.noteReplyDraft}</div>}
      {data.kind === "update_note" && (
        <div className="flex flex-wrap gap-2 font-medium">
          {data.append ? t.noteAppend : data.replace ? t.notePassage : data.changes.content ? t.noteRewrite : null}
          {!target && <a className="underline" target="_blank" rel="noopener noreferrer"
            href={targetUrl({ type: "note", id: data.noteId })}>{t.noteReviewCurrent}</a>}
        </div>
      )}
      {data.kind === "update_canvas" && !target && (
        <div className="flex flex-wrap gap-2 font-medium">
          <a className="underline" target="_blank" rel="noopener noreferrer"
            href={targetUrl({ type: "canvas", id: data.canvasId })}>{t.noteReviewCurrent}</a>
        </div>
      )}
      {details.length > 0 && <div className="text-[var(--text-secondary)]">{details.join("  ·  ")}</div>}
      {body && <div className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg bg-[var(--bg-secondary)] p-2 leading-relaxed">{body}</div>}
      {error && <div role="alert" className="text-[var(--danger)]">{error}</div>}
      {target ? (
        <a className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline"
          href={targetUrl(target)} target="_blank" rel="noopener noreferrer">
          <Check className="size-3.5" />
          {target.deleted
            ? t.noteReviewOpenVault
            : target.type === "note"
              ? t.noteReviewOpen
              : target.type === "canvas"
                ? t.noteReviewOpenCanvas
                : t.noteReviewOpenVault}
          <ArrowUpRight className="size-3.5" />
        </a>
      ) : (
        <button type="button" onClick={() => void approve()} disabled={saving || streaming}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 font-semibold text-[var(--accent-foreground)] disabled:opacity-60">
          {saving && <Loader2 className="size-3.5 animate-spin" />}
          {streaming
            ? t.noteReviewWorking
            : data.kind === "create_note"
              ? t.noteReviewSave
              : data.kind === "delete_note" || data.kind === "delete_folder" || data.kind === "delete_canvas"
                ? t.noteReviewDeleteAction
                : t.noteReviewApply}
        </button>
      )}
    </section>
  );
}
