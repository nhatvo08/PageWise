"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Link2,
  ArrowUpRight,
  ListTree,
  Share2,
  FileText,
  BookOpen,
  Sparkles,
  Loader2,
  MapPin,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type {
  BacklinkMention,
  NoteItem,
  OutgoingLinkSummary,
  UnlinkedMention,
} from "@/contracts";
import { fetchNoteBacklinksApi } from "../../api";
import { extractHeadings } from "../../wikilink-parser";

type InspectorTab = "backlinks" | "outgoing" | "outline" | "graph";

interface VaultRightInspectorProps {
  activeNote: NoteItem | null;
  liveContent?: string;
  refreshSignal: number;
  onOpenNoteById: (noteId: string) => void;
  onOpenWikiLink: (targetTitle: string, heading?: string) => void;
  onOpenDocument: (docId: string) => void;
  onNavigateUnit?: (docId: string, unitIndex: number) => void;
  onLinkUnlinkedMention: (sourceNoteId: string, matchedTerm: string, targetTitle: string) => Promise<void>;
  onJumpToHeadingLine: (line: number, slug?: string) => void;
  renderLocalGraph?: (noteId: string) => React.ReactNode;
}

export function VaultRightInspector({
  activeNote,
  liveContent,
  refreshSignal,
  onOpenNoteById,
  onOpenWikiLink,
  onOpenDocument,
  onNavigateUnit,
  onLinkUnlinkedMention,
  onJumpToHeadingLine,
  renderLocalGraph,
}: VaultRightInspectorProps) {
  const { t } = useApp();
  const [tab, setTab] = useState<InspectorTab>("backlinks");
  const [loading, setLoading] = useState(false);
  const [linked, setLinked] = useState<BacklinkMention[]>([]);
  const [unlinked, setUnlinked] = useState<UnlinkedMention[]>([]);
  const [outgoing, setOutgoing] = useState<OutgoingLinkSummary[]>([]);
  const [linkingId, setLinkingId] = useState<string | null>(null);

  const activeNoteId = activeNote?.id ?? null;
  const activeUpdatedAt = activeNote?.updatedAt ?? 0;

  useEffect(() => {
    if (!activeNoteId) {
      setLinked([]);
      setUnlinked([]);
      setOutgoing([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchNoteBacklinksApi(activeNoteId)
      .then((res) => {
        if (cancelled) return;
        setLinked(res.linkedMentions || []);
        setUnlinked(res.unlinkedMentions || []);
        setOutgoing(res.outgoingLinks || []);
      })
      .catch(() => {
        if (cancelled) return;
        setLinked([]);
        setUnlinked([]);
        setOutgoing([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeNoteId, activeUpdatedAt, refreshSignal]);

  const effectiveContent = liveContent ?? activeNote?.content ?? "";
  const headings = useMemo(
    () => (activeNote ? extractHeadings(effectiveContent) : []),
    [activeNote, effectiveContent]
  );

  const tabs: Array<{ id: InspectorTab; icon: typeof Link2; label: string; badge?: number }> = [
    { id: "backlinks", icon: Link2, label: t("vaultBacklinks"), badge: linked.length },
    { id: "outgoing", icon: ArrowUpRight, label: t("vaultOutgoingLinks"), badge: outgoing.length },
    { id: "outline", icon: ListTree, label: t("vaultOutline"), badge: headings.length },
    { id: "graph", icon: Share2, label: t("vaultLocalGraph") },
  ];

  return (
    <div className="flex h-full flex-col">
      <div
        className="grid grid-cols-4 border-b p-1 shrink-0"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {tabs.map((tb) => {
          const Icon = tb.icon;
          const active = tab === tb.id;
          return (
            <button
              key={tb.id}
              type="button"
              onClick={() => setTab(tb.id)}
              className="flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-medium cursor-pointer transition-colors"
              style={{
                backgroundColor: active ? "var(--bg-elevated)" : "transparent",
                color: active ? "var(--accent)" : "var(--text-secondary)",
              }}
              title={tb.label}
            >
              <Icon className="h-3.5 w-3.5" />
              {tb.badge !== undefined && tb.badge > 0 && (
                <span className="text-[10px] font-bold">{tb.badge}</span>
              )}
            </button>
          );
        })}
      </div>

      {!activeNote ? (
        <div
          className="flex-1 p-4 text-center text-xs"
          style={{ color: "var(--text-muted)" }}
        >
          {t("vaultEmptyStateDesc")}
        </div>
      ) : tab === "graph" ? (
        <div className="flex-1 min-h-0 overflow-hidden">
          {renderLocalGraph ? (
            renderLocalGraph(activeNote.id)
          ) : (
            <div
              className="p-4 text-center text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              {t("vaultLocalGraph")}
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {tab === "backlinks" && (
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
                  <p
                    className="text-xs italic"
                    style={{ color: "var(--text-muted)" }}
                  >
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
                  <p
                    className="text-xs italic"
                    style={{ color: "var(--text-muted)" }}
                  >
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
                            onClick={async () => {
                              setLinkingId(u.sourceNoteId);
                              try {
                                await onLinkUnlinkedMention(
                                  u.sourceNoteId,
                                  u.matchedTerm,
                                  activeNote.title
                                );
                              } finally {
                                setLinkingId(null);
                              }
                            }}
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
          )}

          {tab === "outgoing" && (
            <section className="space-y-2">
              <h4
                className="text-[11px] font-bold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                {t("vaultOutgoingLinks")} ({outgoing.length})
              </h4>
              {outgoing.length === 0 ? (
                <p
                  className="text-xs italic"
                  style={{ color: "var(--text-muted)" }}
                >
                  {t("vaultNoOutgoing")}
                </p>
              ) : (
                <div className="space-y-1">
                  {outgoing.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => {
                        if (o.linkType === "unit_ref") {
                          const docId = o.targetDocId || activeNote?.documentId;
                          if (!docId) return;
                          const headingUnit = o.targetHeading
                            ? Number(o.targetHeading)
                            : NaN;
                          let unitIdx: number | null =
                            Number.isInteger(headingUnit) && headingUnit > 0
                              ? headingUnit
                              : null;
                          if (unitIdx === null) {
                            const numMatch = /\d+/.exec(
                              o.targetTitle || o.alias || ""
                            );
                            if (numMatch) {
                              const parsed = parseInt(numMatch[0], 10);
                              if (Number.isInteger(parsed) && parsed > 0) {
                                unitIdx = parsed;
                              }
                            }
                          }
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
                      }}
                      className="flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs cursor-pointer hover:border-[var(--accent)]"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-subtle)",
                        borderStyle: o.isResolved ? "solid" : "dashed",
                      }}
                    >
                      {o.linkType === "unit_ref" ? (
                        <MapPin
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: "var(--accent)" }}
                        />
                      ) : o.linkType === "doc_ref" ? (
                        <BookOpen
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: "var(--accent)" }}
                        />
                      ) : o.isResolved ? (
                        <FileText
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: "var(--accent)" }}
                        />
                      ) : (
                        <Sparkles
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        />
                      )}
                      <span
                        className="flex-1 truncate"
                        style={{
                          color: o.isResolved
                            ? "var(--text-primary)"
                            : "var(--text-muted)",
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
          )}

          {tab === "outline" && (
            <section className="space-y-1">
              <h4
                className="mb-2 text-[11px] font-bold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                {t("vaultOutline")}
              </h4>
              {headings.length === 0 ? (
                <p
                  className="text-xs italic"
                  style={{ color: "var(--text-muted)" }}
                >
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
                        h.level === 1
                          ? "var(--text-primary)"
                          : "var(--text-secondary)",
                      fontWeight: h.level <= 2 ? 600 : 400,
                    }}
                  >
                    {h.text}
                  </button>
                ))
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
