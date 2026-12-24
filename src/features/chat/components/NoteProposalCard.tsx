"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, Loader2, Pencil, StickyNote, X } from "lucide-react";
import { notifyVaultChange } from "@/features/notes";
import { translations, type Locale } from "@/lib/i18n/translations";
import { ApiClientError, apiFetch } from "@/shared/api/http-client";
import type { NoteAction, NoteActionResult } from "../note-actions";
import type { ChatActionCardPart } from "../types";
import { MarkdownDiffView } from "./MarkdownDiffView";

interface Props {
  part: ChatActionCardPart;
  data: NoteAction;
  messageId: string;
  locale: Locale;
  streaming?: boolean;
  autoApproveSafeWrites?: boolean;
  onOpenNote?: (noteId: string) => void;
}

const SAFE_CREATE_KINDS = new Set<NoteAction["kind"]>([
  "create_note",
  "daily_note",
  "create_folder",
  "create_canvas",
]);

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

export function NoteProposalCard({
  part,
  data,
  messageId,
  locale,
  streaming,
  autoApproveSafeWrites,
  onOpenNote,
}: Props) {
  const t = translations[locale];
  const [saved, setSaved] = useState(part.savedTarget);
  const [dismissed, setDismissed] = useState(part.status === "dismissed");
  const [saving, setSaving] = useState(false);
  const [dismissing, setDismissing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const autoApprovedRef = useRef(false);

  const [draftTitle, setDraftTitle] = useState(
    data.kind === "update_note" ? data.changes.title ?? data.title : data.title
  );
  const [draftBody, setDraftBody] = useState(() => {
    if (data.kind === "create_note" || data.kind === "daily_note") return data.contentMarkdown;
    if (data.kind === "update_note") {
      if (data.replace) return data.replace.after;
      if (data.append) return data.append;
      if (data.changes.content) return data.changes.content;
    }
    return "";
  });

  useEffect(() => {
    if (part.savedTarget) setSaved(part.savedTarget);
    if (part.status === "dismissed") setDismissed(true);
  }, [part.savedTarget, part.status]);

  const target = saved ?? part.savedTarget;
  const isEditable =
    data.kind === "create_note" ||
    data.kind === "daily_note" ||
    (data.kind === "update_note" &&
      Boolean(data.replace || data.append || data.changes.content || data.changes.title));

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

  const buildEdits = useCallback(() => {
    const edits: Record<string, string> = {};
    if (data.kind === "create_note") {
      if (draftTitle.trim() && draftTitle.trim() !== data.title) edits.title = draftTitle.trim();
      if (draftBody && draftBody !== data.contentMarkdown) edits.contentMarkdown = draftBody;
    } else if (data.kind === "daily_note") {
      if (draftBody && draftBody !== data.contentMarkdown) edits.contentMarkdown = draftBody;
    } else if (data.kind === "update_note") {
      const origTitle = data.changes.title ?? data.title;
      if (draftTitle.trim() && draftTitle.trim() !== origTitle) edits.title = draftTitle.trim();
      if (data.replace && draftBody !== data.replace.after) edits.replaceAfter = draftBody;
      else if (data.append && draftBody && draftBody !== data.append) edits.append = draftBody;
      else if (data.changes.content && draftBody && draftBody !== data.changes.content) edits.content = draftBody;
    }
    return Object.keys(edits).length > 0 ? edits : undefined;
  }, [data, draftBody, draftTitle]);

  const approve = useCallback(async () => {
    if (saving || target || dismissed || streaming) return;
    setSaving(true);
    setError("");
    try {
      const edits = buildEdits();
      const result = await apiFetch<{ target: NoteActionResult }>("/api/chat/note-actions", {
        method: "POST",
        body: { messageId, cardId: part.id, locale, ...(edits ? { edits } : {}) },
      });
      setSaved(result.target);
      setEditing(false);
      notifyVaultChange();
    } catch (err) {
      setError(err instanceof ApiClientError
        ? err.status === 404 ? t.noteReviewMissing : err.message
        : t.noteReviewError);
    } finally {
      setSaving(false);
    }
  }, [buildEdits, dismissed, locale, messageId, part.id, saving, streaming, t.noteReviewError, t.noteReviewMissing, target]);

  const dismiss = async () => {
    if (dismissing || saving || target || dismissed || streaming) return;
    setDismissing(true);
    setError("");
    try {
      await apiFetch("/api/chat/action-cards", {
        method: "POST",
        body: { messageId, cardId: part.id, action: "dismiss" },
      });
      setDismissed(true);
      setEditing(false);
    } catch {
      setError(locale === "vi" ? "Không thể bỏ qua đề xuất này." : "Failed to dismiss proposal.");
    } finally {
      setDismissing(false);
    }
  };

  useEffect(() => {
    if (
      autoApproveSafeWrites &&
      !streaming &&
      !target &&
      !dismissed &&
      !saving &&
      !editing &&
      !autoApprovedRef.current &&
      SAFE_CREATE_KINDS.has(data.kind)
    ) {
      autoApprovedRef.current = true;
      void approve();
    }
  }, [approve, autoApproveSafeWrites, data.kind, dismissed, editing, saving, streaming, target]);

  if (dismissed) {
    return (
      <div
        className="my-2 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px]"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-secondary)",
          color: "var(--text-muted)",
        }}
      >
        <StickyNote className="size-3 shrink-0 opacity-70" />
        <span className="truncate">{title}: {data.title}</span>
        <span>·</span>
        <span>{locale === "vi" ? "Đã bỏ qua" : "Dismissed"}</span>
      </div>
    );
  }

  const showDiff =
    !editing &&
    data.kind === "update_note" &&
    Boolean(data.replace || data.append);

  const body =
    data.kind === "create_note" || data.kind === "daily_note"
      ? draftBody
      : data.kind === "update_note" && data.changes.content
        ? draftBody
        : preview(data, locale);

  return (
    <section className="my-3 min-w-0 space-y-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] p-3 text-xs [overflow-wrap:anywhere]">
      <div className="flex items-center gap-1.5 font-semibold text-[var(--accent)]">
        <StickyNote className="size-4 shrink-0" />{title}
        <span className="ml-auto text-[11px]" role="status">
          {target ? t.noteReviewSaved : t.notePending}
        </span>
      </div>

      {editing ? (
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
      ) : (
        <>
          <div className="text-sm font-semibold">{draftTitle || data.title}</div>
          {data.kind === "create_note" && data.fromReply && !target && <div>{t.noteReplyDraft}</div>}
          {data.kind === "update_note" && (
            <div className="flex flex-wrap gap-2 font-medium">
              {data.append ? t.noteAppend : data.replace ? t.notePassage : data.changes.content ? t.noteRewrite : null}
              {!target &&
                (onOpenNote ? (
                  <button
                    type="button"
                    onClick={() => onOpenNote(data.noteId)}
                    className="underline cursor-pointer"
                  >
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
      )}

      {error && <div role="alert" className="text-[var(--danger)]">{error}</div>}

      {target ? (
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
              {target.deleted
                ? t.noteReviewOpenVault
                : target.type === "note"
                  ? t.noteReviewOpen
                  : target.type === "canvas"
                    ? t.noteReviewOpenCanvas
                    : t.noteReviewOpenVault}
              <ArrowUpRight className="size-3.5" />
            </a>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void approve()}
            disabled={saving || dismissing || streaming}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 font-semibold text-[var(--accent-foreground)] disabled:opacity-60"
          >
            {saving && <Loader2 className="size-3.5 animate-spin" />}
            {streaming
              ? t.noteReviewWorking
              : data.kind === "create_note"
                ? t.noteReviewSave
                : data.kind === "delete_note" || data.kind === "delete_folder" || data.kind === "delete_canvas"
                  ? t.noteReviewDeleteAction
                  : t.noteReviewApply}
          </button>

          {isEditable && !streaming && (
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              disabled={saving || dismissing}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium hover:opacity-90 disabled:opacity-50"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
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
              onClick={() => void dismiss()}
              disabled={saving || dismissing}
              className="ml-auto inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1.5 font-medium opacity-75 hover:opacity-100 disabled:opacity-40"
              style={{ color: "var(--text-muted)" }}
            >
              <X className="size-3.5" />
              {locale === "vi" ? "Bỏ qua" : "Dismiss"}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
