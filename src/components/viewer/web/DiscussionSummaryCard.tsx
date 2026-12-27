"use client";

import React, { useMemo, useState } from "react";
import { Check, Loader2, RefreshCw, Sparkles, StickyNote, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
import { apiFetch } from "@/shared/api/http-client";

interface DiscussionSummaryCardProps {
  documentId?: string;
  documentTitle?: string;
  markdown: string;
  loading: boolean;
  error: string | null;
  onRegenerate: () => void;
  onClose: () => void;
  onNavigateUnit?: (unitIndex: number) => void;
}

function linkifyUnitCitations(md: string): string {
  // Turn inline [#3] into clickable [[unit:3|#3]] pills rendered by RichMarkdown
  return md.replace(/\[#(\d+)\]/g, (_m, num: string) => `[[unit:${num}|#${num}]]`);
}

export function DiscussionSummaryCard({
  documentId,
  documentTitle,
  markdown,
  loading,
  error,
  onRegenerate,
  onClose,
  onNavigateUnit,
}: DiscussionSummaryCardProps) {
  const { t } = useApp();
  const [savingNote, setSavingNote] = useState(false);
  const [savedNote, setSavedNote] = useState(false);

  const enrichedMarkdown = useMemo(() => linkifyUnitCitations(markdown), [markdown]);

  const handleSaveAsNote = async () => {
    if (!markdown || savingNote || savedNote) return;
    setSavingNote(true);
    try {
      await apiFetch("/api/notes", {
        method: "POST",
        body: {
          documentId: documentId || null,
          title: `${t("webDiscussionSummaryTitle")}: ${documentTitle || ""}`.trim().slice(0, 200),
          content: markdown,
          category: "summary",
          tags: ["discussion-summary", "web"],
        },
      });
      setSavedNote(true);
    } catch {
      // non-fatal
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <section
      className="mb-6 rounded-2xl border p-4 font-sans shadow-xs"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--accent)",
      }}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-2.5">
        <div className="flex items-center gap-2 text-sm font-semibold text-accent">
          <Sparkles className="h-4 w-4" />
          <span>{t("webDiscussionSummaryTitle")}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {markdown && !loading && (
            <>
              <button
                type="button"
                onClick={handleSaveAsNote}
                disabled={savingNote || savedNote}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border-subtle bg-bg-secondary px-2.5 py-1 text-xs font-medium text-text-secondary hover:border-accent hover:text-accent disabled:opacity-60"
              >
                {savedNote ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <StickyNote className="h-3.5 w-3.5" />}
                <span>{savedNote ? t("saved") : t("webSaveSummaryNote")}</span>
              </button>
              <button
                type="button"
                onClick={onRegenerate}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border-subtle bg-bg-secondary px-2.5 py-1 text-xs font-medium text-text-secondary hover:border-accent hover:text-accent"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{t("webRegenerateSummary")}</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1 text-text-muted hover:bg-bg-secondary hover:text-text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-6 text-xs text-text-secondary">
          <Loader2 className="h-4 w-4 animate-spin text-accent" />
          <span>{t("webSummarizingDiscussion")}</span>
        </div>
      ) : error ? (
        <p className="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">{error}</p>
      ) : (
        <div className="text-sm leading-relaxed">
          <RichMarkdown
            content={enrichedMarkdown}
            enableUnitLinks
            onNavigateUnit={onNavigateUnit}
          />
        </div>
      )}
    </section>
  );
}
