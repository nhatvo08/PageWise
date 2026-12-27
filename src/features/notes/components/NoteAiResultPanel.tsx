"use client";

import { useEffect, useMemo, useState } from "react";
import { GitCompare, Sparkles, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import type { ResolvedEmbedNote } from "@/components/shared/RichMarkdown";
import { computeLineDiff, summarizeLineDiff } from "../lib/text-diff";
import type { NoteAiResultState } from "../schemas";
import {
  getAiResultTitle,
  NoteAiDiffView,
  NoteAiFeynmanActions,
  NoteAiResultFooter,
  NoteAiScoreBadge,
  NoteAiStatusBanners,
} from "./NoteAiResultPanelParts";

interface NoteAiResultPanelProps {
  aiError: string | null;
  aiFlashcardMsg: string | null;
  aiResult: NoteAiResultState | null;
  originalContent: string;
  creatingGapCards?: boolean;
  undoReplaceAvailable?: boolean;
  onUndoReplace?: () => void;
  onDismissError: () => void;
  onDismissFlashcardMsg: () => void;
  onDismissResult: () => void;
  onAppendResult: (result: NoteAiResultState) => void;
  onReplaceResult: (markdown: string) => void;
  onReplaceSelection?: (selectedText: string, markdown: string) => void;
  onCreateGapFlashcards?: (feedbackMarkdown: string) => void;
  onSocraticDrillGaps?: (feedbackMarkdown: string) => void;
  onNavigate: (unitIndex: number) => void;
  resolveNote?: (title: string) => ResolvedEmbedNote | null;
  onOpenWikiLink?: (targetTitle: string, heading?: string) => void;
  onOpenDocument?: (docId: string) => void;
  onClickTag?: (tag: string) => void;
}

const SELECTION_ACTIONS = new Set<NoteAiResultState["action"]>([
  "rewrite_selection",
  "explain_selection",
  "summarize_selection",
]);

const DIFFABLE_ACTIONS = new Set<NoteAiResultState["action"]>([
  "refine",
  "summarize",
  "rewrite_selection",
]);

export function NoteAiResultPanel({
  aiError,
  aiFlashcardMsg,
  aiResult,
  originalContent,
  creatingGapCards = false,
  undoReplaceAvailable = false,
  onUndoReplace,
  onDismissError,
  onDismissFlashcardMsg,
  onDismissResult,
  onAppendResult,
  onReplaceResult,
  onReplaceSelection,
  onCreateGapFlashcards,
  onSocraticDrillGaps,
  onNavigate,
  resolveNote,
  onOpenWikiLink,
  onOpenDocument,
  onClickTag,
}: NoteAiResultPanelProps) {
  const { t, locale } = useApp();
  const [viewMode, setViewMode] = useState<"preview" | "diff">("preview");

  useEffect(() => {
    setViewMode("preview");
  }, [aiResult]);

  const isSelectionResult = aiResult ? SELECTION_ACTIONS.has(aiResult.action) : false;
  const diffSource = isSelectionResult ? aiResult?.selectedText : originalContent;
  const canDiff = Boolean(
    aiResult && DIFFABLE_ACTIONS.has(aiResult.action) && diffSource?.trim()
  );

  const diffData = useMemo(() => {
    if (!canDiff || !aiResult) return null;
    const base = isSelectionResult ? aiResult.selectedText || "" : originalContent;
    const lines = computeLineDiff(base, aiResult.markdown);
    return { lines, summary: summarizeLineDiff(lines) };
  }, [canDiff, aiResult, isSelectionResult, originalContent]);

  const resultTitle = getAiResultTitle(aiResult, t);
  const diffToggleLabel =
    viewMode === "diff"
      ? locale === "vi"
        ? "Xem trước"
        : "Preview"
      : diffData
        ? `Diff (+${diffData.summary.added}/-${diffData.summary.removed})`
        : "";

  return (
    <>
      <NoteAiStatusBanners
        undoReplaceAvailable={undoReplaceAvailable}
        onUndoReplace={onUndoReplace}
        aiError={aiError}
        onDismissError={onDismissError}
        aiFlashcardMsg={aiFlashcardMsg}
        onDismissFlashcardMsg={onDismissFlashcardMsg}
        locale={locale}
        t={t}
      />

      {aiResult && (
        <div
          className="rounded-xl border p-3 space-y-2.5"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--accent)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles
                className="h-4 w-4 shrink-0"
                style={{ color: "var(--accent)" }}
              />
              <span className="text-xs font-bold">{resultTitle}</span>
              {typeof aiResult.score === "number" && (
                <NoteAiScoreBadge
                  score={aiResult.score}
                  label={t("feynmanScoreLabel")}
                />
              )}
            </div>

            <div className="flex items-center gap-1">
              {canDiff && diffData && (
                <button
                  type="button"
                  onClick={() =>
                    setViewMode((v) => (v === "preview" ? "diff" : "preview"))
                  }
                  className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-medium cursor-pointer"
                  style={{
                    backgroundColor:
                      viewMode === "diff"
                        ? "var(--accent-soft)"
                        : "var(--bg-elevated)",
                    borderColor:
                      viewMode === "diff"
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                    color:
                      viewMode === "diff"
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                  }}
                >
                  <GitCompare className="h-3 w-3" />
                  <span>{diffToggleLabel}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onDismissResult}
                className="p-1 cursor-pointer hover:opacity-70"
                style={{ color: "var(--text-muted)" }}
                aria-label={t("aiDismissResult")}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {aiResult.verdict && (
            <p
              className="text-xs font-medium italic"
              style={{ color: "var(--text-secondary)" }}
            >
              {aiResult.verdict}
            </p>
          )}

          {viewMode === "diff" && diffData ? (
            <NoteAiDiffView lines={diffData.lines} />
          ) : (
            <div
              className="rounded-lg border p-3"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <NoteMarkdown
                content={aiResult.markdown}
                onNavigate={onNavigate}
                resolveNote={resolveNote}
                onOpenWikiLink={onOpenWikiLink}
                onOpenDocument={onOpenDocument}
                onClickTag={onClickTag}
                compact
              />
            </div>
          )}

          {aiResult.action === "feynman_check" &&
            (onCreateGapFlashcards || onSocraticDrillGaps) && (
              <NoteAiFeynmanActions
                markdown={aiResult.markdown}
                creatingGapCards={creatingGapCards}
                onCreateGapFlashcards={onCreateGapFlashcards}
                onSocraticDrillGaps={onSocraticDrillGaps}
                t={t}
              />
            )}

          <NoteAiResultFooter
            aiResult={aiResult}
            isSelectionResult={isSelectionResult}
            originalContent={originalContent}
            locale={locale}
            t={t}
            onDismissResult={onDismissResult}
            onAppendResult={onAppendResult}
            onReplaceResult={onReplaceResult}
            onReplaceSelection={onReplaceSelection}
          />
        </div>
      )}
    </>
  );
}
