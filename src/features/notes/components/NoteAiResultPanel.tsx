"use client";

import { useState } from "react";
import { AlertCircle, Layers, Sparkles, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import type { NoteAiResultState } from "../schemas";

interface NoteAiResultPanelProps {
  aiError: string | null;
  aiFlashcardMsg: string | null;
  aiResult: NoteAiResultState | null;
  originalContent: string;
  onDismissError: () => void;
  onDismissFlashcardMsg: () => void;
  onDismissResult: () => void;
  onAppendResult: (result: NoteAiResultState) => void;
  onReplaceResult: (markdown: string) => void;
  onNavigate: (unitIndex: number) => void;
}

export function NoteAiResultPanel({
  aiError,
  aiFlashcardMsg,
  aiResult,
  originalContent,
  onDismissError,
  onDismissFlashcardMsg,
  onDismissResult,
  onAppendResult,
  onReplaceResult,
  onNavigate,
}: NoteAiResultPanelProps) {
  const { t, locale } = useApp();
  const [compareOriginal, setCompareOriginal] = useState(false);

  return (
    <>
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
          className="rounded-xl border p-3.5 space-y-3"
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
              <span className="text-xs font-bold">
                {aiResult.action === "feynman_check"
                  ? t("aiFeynmanCheck")
                  : aiResult.action === "draft_from_unit"
                    ? t("aiDraftNoteFromUnit")
                    : aiResult.action === "refine"
                      ? t("aiRefineNote")
                      : t("aiSummarizeNote")}
              </span>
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
              {(aiResult.action === "refine" ||
                aiResult.action === "summarize") &&
                originalContent.trim() && (
                  <button
                    type="button"
                    onClick={() => setCompareOriginal((v) => !v)}
                    className="rounded-md border px-2 py-0.5 text-[10px] font-medium cursor-pointer"
                    style={{
                      backgroundColor: compareOriginal
                        ? "var(--accent-soft)"
                        : "var(--bg-elevated)",
                      borderColor: compareOriginal
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                      color: compareOriginal
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                    }}
                  >
                    {locale === "vi" ? "So sánh bản gốc" : "Compare original"}
                  </button>
                )}
              <button
                type="button"
                onClick={onDismissResult}
                className="p-1 cursor-pointer hover:opacity-70"
                style={{ color: "var(--text-muted)" }}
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

          <div
            className={`grid gap-2.5 ${
              compareOriginal ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"
            }`}
          >
            {compareOriginal && (
              <div
                className="rounded-lg border p-3 space-y-1.5"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div
                  className="text-[10px] font-bold uppercase"
                  style={{ color: "var(--text-muted)" }}
                >
                  {locale === "vi" ? "Bản gốc hiện tại" : "Current Original"}
                </div>
                <NoteMarkdown
                  content={originalContent}
                  onNavigate={onNavigate}
                  compact
                />
              </div>
            )}
            <div
              className="rounded-lg border p-3 space-y-1.5"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {compareOriginal && (
                <div
                  className="text-[10px] font-bold uppercase"
                  style={{ color: "var(--accent)" }}
                >
                  {locale === "vi" ? "Đề xuất từ AI" : "AI Suggestion"}
                </div>
              )}
              <NoteMarkdown
                content={aiResult.markdown}
                onNavigate={onNavigate}
                compact
              />
            </div>
          </div>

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
            {aiResult.action !== "feynman_check" && (
              <button
                type="button"
                onClick={() => onReplaceResult(aiResult.markdown)}
                className="rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
              >
                {t("aiReplaceResult")}
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
