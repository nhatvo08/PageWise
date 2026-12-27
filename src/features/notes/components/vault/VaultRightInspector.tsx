"use client";

import { useEffect, useMemo, useState } from "react";
import { Link2, ArrowUpRight, ListTree, Share2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type {
  BacklinkMention,
  NoteItem,
  OutgoingLinkSummary,
  UnlinkedMention,
} from "@/contracts";
import { fetchNoteBacklinksApi } from "../../api";
import { extractHeadings } from "@/lib/notes/wikilink-parser";
import {
  BacklinksTabPanel,
  OutgoingLinksTabPanel,
  OutlineTabPanel,
} from "./VaultRightInspectorParts";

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

  const handleLinkMention = async (
    sourceNoteId: string,
    matchedTerm: string,
    targetTitle: string
  ) => {
    setLinkingId(sourceNoteId);
    try {
      await onLinkUnlinkedMention(sourceNoteId, matchedTerm, targetTitle);
    } finally {
      setLinkingId(null);
    }
  };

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
            <BacklinksTabPanel
              t={t}
              loading={loading}
              linked={linked}
              unlinked={unlinked}
              activeNoteTitle={activeNote.title}
              linkingId={linkingId}
              onLinkMention={handleLinkMention}
              onOpenNoteById={onOpenNoteById}
            />
          )}

          {tab === "outgoing" && (
            <OutgoingLinksTabPanel
              t={t}
              outgoing={outgoing}
              activeNote={activeNote}
              onOpenNoteById={onOpenNoteById}
              onOpenWikiLink={onOpenWikiLink}
              onOpenDocument={onOpenDocument}
              onNavigateUnit={onNavigateUnit}
            />
          )}

          {tab === "outline" && (
            <OutlineTabPanel
              t={t}
              headings={headings}
              onJumpToHeadingLine={onJumpToHeadingLine}
            />
          )}
        </div>
      )}
    </div>
  );
}
