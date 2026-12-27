"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { StickyNote } from "lucide-react";
import { notifyVaultChange } from "@/features/notes";
import { translations, type Locale } from "@/lib/i18n/translations";
import { ApiClientError, apiFetch } from "@/shared/api/http-client";
import type { NoteAction, NoteActionResult } from "../note-actions";
import type { ChatActionCardPart } from "../types";
import {
  SAFE_CREATE_KINDS,
  buildNoteActionDetails,
  buildNoteActionEdits,
  getInitialDraftBody,
  getInitialDraftTitle,
  getNoteActionTitle,
  isNoteActionEditable,
  NoteProposalEditFields,
  NoteProposalFooter,
  NoteProposalPreviewBody,
} from "./NoteProposalCardParts";

interface Props {
  part: ChatActionCardPart;
  data: NoteAction;
  messageId: string;
  locale: Locale;
  streaming?: boolean;
  autoApproveSafeWrites?: boolean;
  onOpenNote?: (noteId: string) => void;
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

  const [draftTitle, setDraftTitle] = useState(() => getInitialDraftTitle(data));
  const [draftBody, setDraftBody] = useState(() => getInitialDraftBody(data));

  useEffect(() => {
    if (part.savedTarget) setSaved(part.savedTarget);
    if (part.status === "dismissed") setDismissed(true);
  }, [part.savedTarget, part.status]);

  const target = saved ?? part.savedTarget;
  const isEditable = isNoteActionEditable(data);
  const title = getNoteActionTitle(data.kind, t);
  const details = buildNoteActionDetails(data, t);

  const approve = useCallback(async () => {
    if (saving || target || dismissed || streaming) return;
    setSaving(true);
    setError("");
    try {
      const edits = buildNoteActionEdits(data, draftTitle, draftBody);
      const result = await apiFetch<{ target: NoteActionResult }>("/api/chat/note-actions", {
        method: "POST",
        body: { messageId, cardId: part.id, locale, ...(edits ? { edits } : {}) },
      });
      setSaved(result.target);
      setEditing(false);
      notifyVaultChange();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.status === 404
            ? t.noteReviewMissing
            : err.message
          : t.noteReviewError
      );
    } finally {
      setSaving(false);
    }
  }, [
    data, dismissed, draftBody, draftTitle, locale, messageId, part.id,
    saving, streaming, t.noteReviewError, t.noteReviewMissing, target,
  ]);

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

  return (
    <section className="my-3 min-w-0 space-y-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] p-3 text-xs [overflow-wrap:anywhere]">
      <div className="flex items-center gap-1.5 font-semibold text-[var(--accent)]">
        <StickyNote className="size-4 shrink-0" />
        {title}
        <span className="ml-auto text-[11px]" role="status">
          {target ? t.noteReviewSaved : t.notePending}
        </span>
      </div>

      {editing ? (
        <NoteProposalEditFields
          data={data}
          draftTitle={draftTitle}
          setDraftTitle={setDraftTitle}
          draftBody={draftBody}
          setDraftBody={setDraftBody}
        />
      ) : (
        <NoteProposalPreviewBody
          data={data}
          draftTitle={draftTitle}
          draftBody={draftBody}
          target={target}
          details={details}
          locale={locale}
          t={t}
          onOpenNote={onOpenNote}
        />
      )}

      {error && (
        <div role="alert" className="text-[var(--danger)]">
          {error}
        </div>
      )}

      <NoteProposalFooter
        data={data}
        target={target}
        t={t}
        locale={locale}
        saving={saving}
        dismissing={dismissing}
        streaming={streaming}
        editing={editing}
        isEditable={isEditable}
        onOpenNote={onOpenNote}
        onApprove={() => void approve()}
        onToggleEdit={() => setEditing((v) => !v)}
        onDismiss={() => void dismiss()}
      />
    </section>
  );
}
