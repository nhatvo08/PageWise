"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  GitCompare,
  Layers,
  Loader2,
  MessageSquare,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import type { ResolvedEmbedNote } from "@/components/shared/RichMarkdown";
import { computeLineDiff, summarizeLineDiff } from "../lib/text-diff";
import type { NoteAiResultState } from "../schemas";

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

  const isSelectionResult =
    aiResult?.action === "rewrite_selection" ||
    aiResult?.action === "explain_selection" ||
    aiResult?.action === "summarize_selection";

  const canDiff = Boolean(
    aiResult &&
      (aiResult.action === "refine" ||
        aiResult.action === "summarize" ||
        aiResult.action === "rewrite_selection") &&
      (isSelectionResult
        ? aiResult.selectedText?.trim()
        : originalContent.trim())
  );

  const diffData = useMemo(() => {
    if (!canDiff || !aiResult) return null;
    const base = isSelectionResult
      ? aiResult.selectedText || ""
      : originalContent;
    const lines = computeLineDiff(base, aiResult.markdown);
    return { lines, summary: summarizeLineDiff(lines) };
  }, [canDiff, aiResult, isSelectionResult, originalContent]);

  const resultTitle = (() => {
    if (!aiResult) return "";
    switch (aiResult.action) {
      case "feynman_check":
        return t("aiFeynmanCheck");
      case "draft_from_unit":
        return t("aiDraftNoteFromUnit");
      case "refine":
        return t("aiRefineNote");
      case "synthesize_highlights":
        return t("aiSynthesizeHighlights");
      case "rewrite_selection":
        return t("editorAiRewrite");
      case "explain_selection":
        return t("editorAiExplain");
      case "summarize_selection":
        return t("editorAiSummarize");
      default:
        return t("aiSummarizeNote");
    }
  })();

  return (
    <>
      {undoReplaceAvailable && onUndoReplace && (
        <div
          className="flex items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-xs"
          style={{
            backgroundColor: "var(--accent-soft)",
            borderColor: "var(--accent)",
            color: "var(--accent)",
          }}
        >
          <span>
            {locale === "vi"
              ? "Đã thay thế nội dung từ AI (có thể nhấn Ctrl+Z hoặc Hoàn tác)."
              : "Applied AI replacement (press Ctrl+Z or Undo to revert)."}
          </span>
          <button
            type="button"
            onClick={onUndoReplace}
            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold cursor-pointer hover:opacity-85"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            <RotateCcw className="h-3 w-3" />
            <span>{t("undoDelete")}</span>
          </button>
        </div>
      )}

      {aiError && (
        <div
          className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs"
          style={{
            backgroundColor: "var(--danger-soft)",
            color: "var(--danger)",
          }}
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{aiError}</span>
          </div>
          <button
            type="button"
            onClick={onDismissError}
            className="cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {aiFlashcardMsg && (
        <div
          className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-medium"
          style={{
            backgroundColor: "var(--accent-soft)",
            borderColor: "var(--accent)",
            color: "var(--accent)",
          }}
        >
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 shrink-0" />
            <span>{aiFlashcardMsg}</span>
          </div>
          <button
            type="button"
            onClick={onDismissFlashcardMsg}
            className="cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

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
                <span
                  className="rounded-full px-2 py-0.5 text-[11px] font-bold"
                  style={{
                    backgroundColor:
                      aiResult.score >= 80
                        ? "rgba(22, 163, 74, 0.16)"
                        : aiResult.score >= 55
                          ? "rgba(217, 119, 6, 0.18)"
                          : "var(--danger-soft)",
                    color:
                      aiResult.score >= 80
                        ? "#16a34a"
                        : aiResult.score >= 55
                          ? "#d97706"
                          : "var(--danger)",
                  }}
                >
                  {t("feynmanScoreLabel")}: {aiResult.score}/100
                </span>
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
                  <span>
                    {viewMode === "diff"
                      ? locale === "vi"
                        ? "Xem trước"
                        : "Preview"
                      : locale === "vi"
                        ? `Diff (+${diffData.summary.added}/-${diffData.summary.removed})`
                        : `Diff (+${diffData.summary.added}/-${diffData.summary.removed})`}
                  </span>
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
            <div
              className="rounded-lg border overflow-x-auto max-h-60 overflow-y-auto font-mono text-[11px] leading-relaxed"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {diffData.lines.map((line, i) => (
                <div
                  key={i}
                  className="px-2.5 py-0.5 whitespace-pre-wrap break-words"
                  style={{
                    backgroundColor:
                      line.kind === "added"
                        ? "rgba(22, 163, 74, 0.13)"
                        : line.kind === "removed"
                          ? "rgba(220, 38, 38, 0.12)"
                          : "transparent",
                    color:
                      line.kind === "added"
                        ? "#15803d"
                        : line.kind === "removed"
                          ? "#b91c1c"
                          : "var(--text-secondary)",
                  }}
                >
                  <span className="inline-block w-4 select-none opacity-70">
                    {line.kind === "added"
                      ? "+"
                      : line.kind === "removed"
                        ? "-"
                        : " "}
                  </span>
                  <span>{line.text || " "}</span>
                </div>
              ))}
            </div>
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
              <div
                className="flex flex-wrap items-center gap-1.5 rounded-lg border px-2.5 py-2"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {onCreateGapFlashcards && (
                  <button
                    type="button"
                    disabled={creatingGapCards}
                    onClick={() => onCreateGapFlashcards(aiResult.markdown)}
                    className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer hover:opacity-85 disabled:opacity-50"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--accent)",
                      color: "var(--accent)",
                    }}
                  >
                    {creatingGapCards ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Layers className="h-3 w-3" />
                    )}
                    <span>{t("feynmanGapsToFlashcards")}</span>
                  </button>
                )}
                {onSocraticDrillGaps && (
                  <button
                    type="button"
                    onClick={() => onSocraticDrillGaps(aiResult.markdown)}
                    className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer hover:opacity-90"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-foreground)",
                    }}
                  >
                    <MessageSquare className="h-3 w-3" />
                    <span>{t("feynmanSocraticDrill")}</span>
                  </button>
                )}
              </div>
            )}

          <div className="flex flex-wrap justify-end gap-1.5">
            <button
              type="button"
              onClick={onDismissResult}
              className="rounded-lg border px-2.5 py-1 text-xs cursor-pointer"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {t("aiDismissResult")}
            </button>
            <button
              type="button"
              onClick={() => onAppendResult(aiResult)}
              className="rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--accent)",
                color: "var(--accent)",
              }}
            >
              {t("aiAppendResult")}
            </button>
            {isSelectionResult && aiResult.selectedText && onReplaceSelection ? (
              <button
                type="button"
                onClick={() =>
                  onReplaceSelection(aiResult.selectedText!, aiResult.markdown)
                }
                className="rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
              >
                {locale === "vi" ? "Thay thế đoạn chọn" : "Replace selection"}
              </button>
            ) : (
              aiResult.action !== "feynman_check" && (
                <button
                  type="button"
                  onClick={() => {
                    if (aiResult.sourceContent !== undefined && aiResult.sourceContent !== originalContent &&
                        !window.confirm(t("noteReplaceChanged"))) return;
                    onReplaceResult(aiResult.markdown);
                  }}
                  className="rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-foreground)",
                  }}
                >
                  {t("aiReplaceResult")}
                </button>
              )
            )}
          </div>
        </div>
      )}
    </>
  );
}
