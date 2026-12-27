"use client";

import {
  FileText,
  BookOpen,
  Sparkles,
  Loader2,
  MapPin,
} from "lucide-react";
import type {
  BacklinkMention,
  NoteItem,
  OutgoingLinkSummary,
  UnlinkedMention,
} from "@/contracts";
import type { TranslationKey } from "@/lib/i18n/translations";

type TranslateFn = (key: TranslationKey) => string;

interface HeadingEntry {
  level: number;
  text: string;
  slug: string;
  line: number;
}

function resolveUnitIndex(o: OutgoingLinkSummary): number | null {
  const headingUnit = o.targetHeading ? Number(o.targetHeading) : NaN;
  if (Number.isInteger(headingUnit) && headingUnit > 0) {
    return headingUnit;
  }
  const numMatch = /\d+/.exec(o.targetTitle || o.alias || "");
  if (!numMatch) return null;
  const parsed = parseInt(numMatch[0], 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function OutgoingLinkIcon({ link }: { link: OutgoingLinkSummary }) {
  if (link.linkType === "unit_ref") {
    return <MapPin className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />;
  }
  if (link.linkType === "doc_ref") {
    return <BookOpen className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />;
  }
  if (link.isResolved) {
    return <FileText className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />;
  }
  return <Sparkles className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--text-muted)" }} />;
}

export function BacklinksTabPanel({
  t,
  loading,
  linked,
  unlinked,
  activeNoteTitle,
  linkingId,
  onLinkMention,
  onOpenNoteById,
}: {
  t: TranslateFn;
  loading: boolean;
  linked: BacklinkMention[];
  unlinked: UnlinkedMention[];
  activeNoteTitle: string;
  linkingId: string | null;
  onLinkMention: (sourceNoteId: string, matchedTerm: string, targetTitle: string) => Promise<void>;
  onOpenNoteById: (noteId: string) => void;
}) {
  return (
    <>
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h4
            className="text-[11px] font-bold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            {t("vaultLinkedMentions")} ({linked.length})
          </h4>
          {loading && <Loader2 className="h-3 w-3 animate-spin" />}
        </div>
        {linked.length === 0 ? (
          <p className="text-xs italic" style={{ color: "var(--text-muted)" }}>
            {t("vaultNoBacklinks")}
          </p>
        ) : (
          <div className="space-y-1.5">
            {linked.map((m) => (
              <button
                key={m.linkId}
                type="button"
                onClick={() => onOpenNoteById(m.sourceNoteId)}
                className="w-full rounded-xl border p-2 text-left transition-colors hover:border-[var(--accent)] cursor-pointer space-y-1"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <FileText
                    className="h-3 w-3 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                  <span className="truncate">{m.sourceTitle}</span>
                </div>
                {m.contextSnippet && (
                  <p
                    className="text-[11px] line-clamp-2"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {m.contextSnippet}
                  </p>
                )}
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h4
          className="text-[11px] font-bold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {t("vaultUnlinkedMentions")} ({unlinked.length})
        </h4>
        {unlinked.length === 0 ? (
          <p className="text-xs italic" style={{ color: "var(--text-muted)" }}>
            —
          </p>
        ) : (
          <div className="space-y-1.5">
            {unlinked.map((u) => (
              <div
                key={u.sourceNoteId}
                className="rounded-xl border p-2 space-y-1.5"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenNoteById(u.sourceNoteId)}
                    className="truncate text-xs font-semibold hover:underline cursor-pointer"
                  >
                    {u.sourceTitle}
                  </button>
                  <button
                    type="button"
                    disabled={linkingId === u.sourceNoteId}
                    onClick={() =>
                      void onLinkMention(u.sourceNoteId, u.matchedTerm, activeNoteTitle)
                    }
                    className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer hover:opacity-85 shrink-0"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent)",
                    }}
                  >
                    {t("vaultLinkNow")}
                  </button>
                </div>
                <p
                  className="text-[11px] line-clamp-2"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {u.contextSnippet}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

export function OutgoingLinksTabPanel({
  t,
  outgoing,
  activeNote,
  onOpenNoteById,
  onOpenWikiLink,
  onOpenDocument,
  onNavigateUnit,
}: {
  t: TranslateFn;
  outgoing: OutgoingLinkSummary[];
  activeNote: NoteItem;
  onOpenNoteById: (noteId: string) => void;
  onOpenWikiLink: (targetTitle: string, heading?: string) => void;
  onOpenDocument: (docId: string) => void;
  onNavigateUnit?: (docId: string, unitIndex: number) => void;
}) {
  const handleOutgoingClick = (o: OutgoingLinkSummary) => {
    if (o.linkType === "unit_ref") {
      const docId = o.targetDocId || activeNote.documentId;
      if (!docId) return;
      const unitIdx = resolveUnitIndex(o);
      if (unitIdx !== null && onNavigateUnit) {
        onNavigateUnit(docId, unitIdx);
      } else {
        onOpenDocument(docId);
      }
      return;
    }
    if (o.linkType === "doc_ref") {
      if (o.targetDocId) onOpenDocument(o.targetDocId);
      return;
    }
    if (o.targetNoteId && !o.targetHeading) {
      onOpenNoteById(o.targetNoteId);
    } else {
      onOpenWikiLink(o.targetTitle, o.targetHeading || undefined);
    }
  };

  return (
    <section className="space-y-2">
      <h4
        className="text-[11px] font-bold uppercase tracking-wider"
        style={{ color: "var(--text-muted)" }}
      >
        {t("vaultOutgoingLinks")} ({outgoing.length})
      </h4>
      {outgoing.length === 0 ? (
        <p className="text-xs italic" style={{ color: "var(--text-muted)" }}>
          {t("vaultNoOutgoing")}
        </p>
      ) : (
        <div className="space-y-1">
          {outgoing.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => handleOutgoingClick(o)}
              className="flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs cursor-pointer hover:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                borderStyle: o.isResolved ? "solid" : "dashed",
              }}
            >
              <OutgoingLinkIcon link={o} />
              <span
                className="flex-1 truncate"
                style={{
                  color: o.isResolved ? "var(--text-primary)" : "var(--text-muted)",
                }}
              >
                {o.targetTitle}
                {o.targetHeading && o.linkType !== "unit_ref"
                  ? ` › ${o.targetHeading}`
                  : ""}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

export function OutlineTabPanel({
  t,
  headings,
  onJumpToHeadingLine,
}: {
  t: TranslateFn;
  headings: HeadingEntry[];
  onJumpToHeadingLine: (line: number, slug?: string) => void;
}) {
  return (
    <section className="space-y-1">
      <h4
        className="mb-2 text-[11px] font-bold uppercase tracking-wider"
        style={{ color: "var(--text-muted)" }}
      >
        {t("vaultOutline")}
      </h4>
      {headings.length === 0 ? (
        <p className="text-xs italic" style={{ color: "var(--text-muted)" }}>
          {t("vaultNoOutline")}
        </p>
      ) : (
        headings.map((h) => (
          <button
            key={`${h.slug}-${h.line}`}
            type="button"
            onClick={() => onJumpToHeadingLine(h.line, h.slug)}
            className="block w-full truncate rounded-md py-1 text-left text-xs cursor-pointer hover:bg-[var(--bg-hover)]"
            style={{
              paddingLeft: `${(h.level - 1) * 12 + 8}px`,
              paddingRight: "8px",
              color:
                h.level === 1 ? "var(--text-primary)" : "var(--text-secondary)",
              fontWeight: h.level <= 2 ? 600 : 400,
            }}
          >
            {h.text}
          </button>
        ))
      )}
    </section>
  );
}
