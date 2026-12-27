"use client";

import {
  AlertCircle,
  Layers,
  Loader2,
  MessageSquare,
  RotateCcw,
  X,
} from "lucide-react";
import type { useApp } from "@/components/providers/AppProvider";
import type { Locale, TranslationKey } from "@/lib/i18n/translations";
import type { DiffLine } from "../lib/text-diff";
import type { NoteAiResultState } from "../schemas";

type Translator = ReturnType<typeof useApp>["t"];

const RESULT_TITLE_KEYS: Partial<
  Record<NoteAiResultState["action"], TranslationKey>
> = {
  feynman_check: "aiFeynmanCheck",
  draft_from_unit: "aiDraftNoteFromUnit",
  refine: "aiRefineNote",
  synthesize_highlights: "aiSynthesizeHighlights",
  rewrite_selection: "editorAiRewrite",
  explain_selection: "editorAiExplain",
  summarize_selection: "editorAiSummarize",
};

export function getAiResultTitle(
  aiResult: NoteAiResultState | null,
  t: Translator
): string {
  if (!aiResult) return "";
  const key = RESULT_TITLE_KEYS[aiResult.action] ?? "aiSummarizeNote";
  return t(key);
}

export function NoteAiStatusBanners({
  undoReplaceAvailable,
  onUndoReplace,
  aiError,
  onDismissError,
  aiFlashcardMsg,
  onDismissFlashcardMsg,
  locale,
  t,
}: {
  undoReplaceAvailable: boolean;
  onUndoReplace?: () => void;
  aiError: string | null;
  onDismissError: () => void;
  aiFlashcardMsg: string | null;
  onDismissFlashcardMsg: () => void;
  locale: Locale;
  t: Translator;
}) {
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
    </>
  );
}

export function NoteAiScoreBadge({
  score,
  label,
}: {
  score: number;
  label: string;
}) {
  const style =
    score >= 80
      ? { backgroundColor: "rgba(22, 163, 74, 0.16)", color: "#16a34a" }
      : score >= 55
        ? { backgroundColor: "rgba(217, 119, 6, 0.18)", color: "#d97706" }
        : { backgroundColor: "var(--danger-soft)", color: "var(--danger)" };

  return (
    <span
      className="rounded-full px-2 py-0.5 text-[11px] font-bold"
      style={style}
    >
      {label}: {score}/100
    </span>
  );
}

const DIFF_LINE_STYLES: Record<
  DiffLine["kind"],
  { backgroundColor: string; color: string; prefix: string }
> = {
  added: {
    backgroundColor: "rgba(22, 163, 74, 0.13)",
    color: "#15803d",
    prefix: "+",
  },
  removed: {
    backgroundColor: "rgba(220, 38, 38, 0.12)",
    color: "#b91c1c",
    prefix: "-",
  },
  unchanged: {
    backgroundColor: "transparent",
    color: "var(--text-secondary)",
    prefix: " ",
  },
};

export function NoteAiDiffView({ lines }: { lines: DiffLine[] }) {
  return (
    <div
      className="rounded-lg border overflow-x-auto max-h-60 overflow-y-auto font-mono text-[11px] leading-relaxed"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {lines.map((line, i) => {
        const entry = DIFF_LINE_STYLES[line.kind];
        return (
          <div
            key={i}
            className="px-2.5 py-0.5 whitespace-pre-wrap break-words"
            style={{
              backgroundColor: entry.backgroundColor,
              color: entry.color,
            }}
          >
            <span className="inline-block w-4 select-none opacity-70">
              {entry.prefix}
            </span>
            <span>{line.text || " "}</span>
          </div>
        );
      })}
    </div>
  );
}

export function NoteAiFeynmanActions({
  markdown,
  creatingGapCards,
  onCreateGapFlashcards,
  onSocraticDrillGaps,
  t,
}: {
  markdown: string;
  creatingGapCards: boolean;
  onCreateGapFlashcards?: (feedbackMarkdown: string) => void;
  onSocraticDrillGaps?: (feedbackMarkdown: string) => void;
  t: Translator;
}) {
  return (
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
          onClick={() => onCreateGapFlashcards(markdown)}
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
          onClick={() => onSocraticDrillGaps(markdown)}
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
  );
}

export function NoteAiResultFooter({
  aiResult,
  isSelectionResult,
  originalContent,
  locale,
  t,
  onDismissResult,
  onAppendResult,
  onReplaceResult,
  onReplaceSelection,
}: {
  aiResult: NoteAiResultState;
  isSelectionResult: boolean;
  originalContent: string;
  locale: Locale;
  t: Translator;
  onDismissResult: () => void;
  onAppendResult: (result: NoteAiResultState) => void;
  onReplaceResult: (markdown: string) => void;
  onReplaceSelection?: (selectedText: string, markdown: string) => void;
}) {
  const handleReplaceWhole = () => {
    if (
      aiResult.sourceContent !== undefined &&
      aiResult.sourceContent !== originalContent &&
      !window.confirm(t("noteReplaceChanged"))
    ) {
      return;
    }
    onReplaceResult(aiResult.markdown);
  };

  return (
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
            onClick={handleReplaceWhole}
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
  );
}
