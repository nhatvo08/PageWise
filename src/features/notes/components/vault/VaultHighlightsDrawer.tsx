"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Highlighter, PlusCircle, ExternalLink, Search } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { HighlightItem } from "@/contracts";
import { HIGHLIGHT_COLOR_SWATCH } from "../HighlightCard";
import type { VaultDocSummary } from "../../hooks/useVaultState";

interface VaultHighlightsDrawerProps {
  highlights: HighlightItem[];
  documents: VaultDocSummary[];
  hasActiveNote: boolean;
  onInsertHighlight: (hl: HighlightItem) => void;
}

export function VaultHighlightsDrawer({
  highlights,
  documents,
  hasActiveNote,
  onInsertHighlight,
}: VaultHighlightsDrawerProps) {
  const { t } = useApp();
  const [docId, setDocId] = useState("all");
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return highlights.filter((h) => {
      if (docId !== "all" && h.documentId !== docId) return false;
      if (ql) {
        return `${h.selectedText} ${h.note} ${h.documentTitle || ""}`
          .toLowerCase()
          .includes(ql);
      }
      return true;
    });
  }, [highlights, docId, q]);

  return (
    <div className="flex h-full flex-col">
      <div
        className="border-b p-2.5 space-y-2 shrink-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div
          className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5"
          style={{ color: "var(--text-muted)" }}
        >
          <Highlighter className="h-3.5 w-3.5" />
          <span>
            {t("vaultHighlights")} ({filtered.length})
          </span>
        </div>

        <select
          aria-label={t("vaultHighlights")}
          value={docId}
          onChange={(e) => setDocId(e.target.value)}
          className="w-full min-w-0 truncate rounded-lg border px-2 py-1 text-[11px] outline-none cursor-pointer"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        >
          <option value="all">{t("allDocuments")}</option>
          {documents.map((d) => (
            <option key={d.id} value={d.id}>
              {d.title}
            </option>
          ))}
        </select>

        <div
          className="flex items-center gap-1.5 rounded-lg border px-2 py-1"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <Search
            className="h-3 w-3 shrink-0"
            style={{ color: "var(--text-muted)" }}
          />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("searchNotesPlaceholder")}
            className="w-full bg-transparent text-xs outline-none"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {filtered.length === 0 ? (
          <p
            className="px-2 py-6 text-center text-xs"
            style={{ color: "var(--text-muted)" }}
          >
            {t("notesEmpty")}
          </p>
        ) : (
          filtered.map((hl) => (
            <div
              key={hl.id}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData("application/x-pw-highlight", hl.id);
                e.dataTransfer.effectAllowed = "copy";
              }}
              className="rounded-xl border p-2.5 space-y-1.5 text-xs cursor-grab active:cursor-grabbing"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                borderLeftWidth: "3px",
                borderLeftColor:
                  HIGHLIGHT_COLOR_SWATCH[hl.color] || HIGHLIGHT_COLOR_SWATCH.yellow,
              }}
            >
              <p className="line-clamp-4 leading-relaxed">
                &ldquo;{hl.selectedText}&rdquo;
              </p>
              {hl.note && (
                <p
                  className="text-[11px] italic"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {hl.note}
                </p>
              )}
              <div className="flex items-center justify-between gap-1 pt-1">
                <Link
                  href={`/reader/${hl.documentId}?unit=${hl.unitIndex}`}
                  className="inline-flex items-center gap-1 truncate text-[10px] hover:underline"
                  style={{ color: "var(--text-muted)" }}
                >
                  <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                  <span className="truncate">
                    {hl.documentTitle || hl.unitLabel}
                  </span>
                </Link>
                <button
                  type="button"
                  disabled={!hasActiveNote}
                  onClick={() => onInsertHighlight(hl)}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer disabled:opacity-40 hover:opacity-85 shrink-0"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                  title={
                    hasActiveNote
                      ? t("vaultInsertHighlight")
                      : t("vaultInsertHighlightNoNote")
                  }
                >
                  <PlusCircle className="h-3 w-3" />
                  <span>{t("vaultInsertHighlight")}</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
