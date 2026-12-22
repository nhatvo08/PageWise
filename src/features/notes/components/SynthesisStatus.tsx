"use client";

import Link from "next/link";
import {
  Layers, Loader2, Copy, Check, X, AlertCircle, StickyNote, ArrowRight, Maximize2,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { RichMarkdown } from "@/components/shared/RichMarkdown";

interface SynthesisStatusProps {
  error: string | null;
  setError: React.Dispatch<React.SetStateAction<string | null>>;
  createdCardsCount: number | null;
  locale: "vi" | "en";
  markdownResult: string | null;
  isSidebar: boolean;
  setResultModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  handleCopyMarkdown: () => void;
  copied: boolean;
  t: ReturnType<typeof useApp>["t"];
  savingNote: boolean;
  savedNoteMsg: boolean;
  handleSaveSynthesisToNote: () => Promise<void>;
  setMarkdownResult: React.Dispatch<React.SetStateAction<string | null>>;
  onOpenWikiLink: ((targetTitle: string, heading?: string) => void) | undefined;
  onOpenDocument: ((docId: string) => void) | undefined;
  onClickTag: ((tag: string) => void) | undefined;
}

export function SynthesisStatus({
  error, setError, createdCardsCount, locale, markdownResult, isSidebar, setResultModalOpen,
  handleCopyMarkdown, copied, t, savingNote, savedNoteMsg, handleSaveSynthesisToNote,
  setMarkdownResult, onOpenWikiLink, onOpenDocument, onClickTag,
}: SynthesisStatusProps) {
  return (
    <>
      {error && (
        <div
          className="flex items-start justify-between gap-2 rounded-xl px-2.5 py-2 text-xs"
          style={{
            backgroundColor: "var(--danger-soft)",
            color: "var(--danger)",
          }}
        >
          <div className="flex min-w-0 items-start gap-1.5">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="break-words">{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="shrink-0 cursor-pointer hover:opacity-75"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {createdCardsCount !== null && (
        <div
          className="rounded-xl border p-2.5 text-xs font-medium space-y-2"
          style={{
            backgroundColor: "var(--accent-soft)",
            borderColor: "var(--accent)",
            color: "var(--accent)",
          }}
        >
          <div className="flex items-start gap-1.5">
            <Layers className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="leading-relaxed">
              {locale === "vi"
                ? `Đã tạo ${createdCardsCount} thẻ Flashcard ôn tập xen kẽ từ các nguồn đã chọn!`
                : `Created ${createdCardsCount} interleaved flashcards from your selected sources!`}
            </span>
          </div>
          <Link
            href="/flashcards"
            className="inline-flex w-full items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold hover:opacity-90"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            <span>{locale === "vi" ? "Ôn tập ngay" : "Review now"}</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      )}

      {markdownResult && (
        <div
          className="rounded-xl border p-2.5 space-y-2 min-w-0"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div
            className="flex flex-wrap items-center justify-between gap-1.5 border-b pb-2"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <span
              className="text-[11px] font-bold truncate"
              style={{ color: "var(--accent)" }}
            >
              {locale === "vi" ? "Kết quả tổng hợp AI" : "AI Synthesis Result"}
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {isSidebar && (
                <button
                  type="button"
                  onClick={() => setResultModalOpen(true)}
                  className="rounded-md border p-1 cursor-pointer hover:opacity-80"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                  title={locale === "vi" ? "Mở xem toàn màn hình" : "Expand preview"}
                >
                  <Maximize2 className="h-3 w-3" />
                </button>
              )}
              <button
                type="button"
                onClick={handleCopyMarkdown}
                className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer hover:opacity-80"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                {copied ? (
                  <Check className="h-3 w-3 text-green-600" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                <span>{copied ? t("copied") : t("copyMarkdown")}</span>
              </button>
              <button
                type="button"
                disabled={savingNote || savedNoteMsg}
                onClick={() => void handleSaveSynthesisToNote()}
                className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer disabled:opacity-60 hover:opacity-85"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  borderColor: "var(--accent)",
                  color: "var(--accent)",
                }}
              >
                {savingNote ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : savedNoteMsg ? (
                  <Check className="h-3 w-3" />
                ) : (
                  <StickyNote className="h-3 w-3" />
                )}
                <span>{savedNoteMsg ? t("savedToNote") : t("saveToNote")}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMarkdownResult(null);
                  setResultModalOpen(false);
                }}
                className="rounded p-0.5 cursor-pointer opacity-70 hover:opacity-100"
                aria-label={t("aiDismissResult")}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="reader-prose text-xs leading-relaxed max-h-[420px] overflow-y-auto overflow-x-auto pr-1 break-words">
            <RichMarkdown
              content={markdownResult}
              enableRichBlocks
              enableObsidian
              enableUnitLinks
              onOpenWikiLink={onOpenWikiLink}
              onOpenDocument={onOpenDocument}
              onClickTag={onClickTag}
              bare
            />
          </div>
        </div>
      )}
    </>
  );
}
