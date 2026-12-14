"use client";

import {
  Brain,
  CheckCircle2,
  Lightbulb,
  Loader2,
  MapPin,
  MessageSquare,
  RotateCw,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import {
  formatClozeBack,
  formatClozeFront,
  hasClozeSyntax,
} from "@/lib/learning/cloze";
import type { FsrsRatingKey } from "@/lib/learning/fsrs";
import type { FlashcardItem } from "../types";

interface FlashcardReviewSessionProps {
  dueCount: number;
  card: FlashcardItem | null;
  flipped: boolean;
  submittingRating: boolean;
  typedRecall: string;
  assistLoading: "hint" | "grade_recall" | null;
  aiHint: { hint: string; mnemonic: string } | null;
  recallEval: {
    score: number;
    suggestedRating: FsrsRatingKey;
    feedback: string;
  } | null;
  onTypedRecallChange: (v: string) => void;
  onFlip: () => void;
  onRate: (rating: FsrsRatingKey) => void;
  onAiAssist: (action: "hint" | "grade_recall") => void;
  onNavigate?: (unitIndex: number) => void;
  onAskTutor?: (prompt: string, unitIndex: number) => void;
}

export function FlashcardReviewSession({
  dueCount,
  card,
  flipped,
  submittingRating,
  typedRecall,
  assistLoading,
  aiHint,
  recallEval,
  onTypedRecallChange,
  onFlip,
  onRate,
  onAiAssist,
  onNavigate,
  onAskTutor,
}: FlashcardReviewSessionProps) {
  const { t, locale } = useApp();

  if (!card) {
    return (
      <div className="py-10 text-center space-y-2">
        <CheckCircle2
          className="mx-auto h-8 w-8"
          style={{ color: "var(--accent)" }}
        />
        <p className="text-sm font-medium">{t("allCaughtUp")}</p>
      </div>
    );
  }

  const isCloze = card.cardType === "cloze" || hasClozeSyntax(card.front);

  return (
    <div
      className="rounded-2xl border p-4 space-y-4 shadow-xs"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
      }}
    >
      <div
        className="flex items-center justify-between text-xs"
        style={{ color: "var(--text-muted)" }}
      >
        <span className="flex items-center gap-1.5">
          <span>
            FSRS · {dueCount} {t("dueCount")}
          </span>
          {isCloze && (
            <span
              className="rounded px-1.5 py-0.5 text-[10px] font-bold"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              CLOZE
            </span>
          )}
        </span>
        {onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate(card.unitIndex)}
            className="inline-flex items-center gap-1 cursor-pointer"
            style={{ color: "var(--accent)" }}
          >
            <MapPin className="h-3 w-3" />
            <span>{card.unitLabel}</span>
          </button>
        )}
      </div>

      <div className="min-h-[110px] flex flex-col justify-center space-y-3">
        <div className="text-sm font-semibold leading-snug">
          <NoteMarkdown
            content={
              isCloze
                ? flipped
                  ? formatClozeBack(card.front)
                  : formatClozeFront(card.front)
                : card.front
            }
            onNavigate={onNavigate}
          />
        </div>

        {aiHint && (
          <div
            className="rounded-xl border p-2.5 text-xs space-y-1"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div
              className="font-semibold flex items-center gap-1"
              style={{ color: "var(--accent)" }}
            >
              <Lightbulb className="h-3.5 w-3.5" />
              <span>
                {locale === "vi" ? "Gợi ý & Mẹo nhớ AI" : "AI Hint & Mnemonic"}
              </span>
            </div>
            <p>{aiHint.hint}</p>
            {aiHint.mnemonic && (
              <p
                className="italic text-[11px]"
                style={{ color: "var(--text-secondary)" }}
              >
                💡 {aiHint.mnemonic}
              </p>
            )}
          </div>
        )}

        {flipped && (
          <div
            className="border-t pt-3 text-sm leading-relaxed"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <NoteMarkdown content={card.back} onNavigate={onNavigate} />
          </div>
        )}

        {recallEval && (
          <div
            className="rounded-xl border p-2.5 text-xs space-y-1"
            style={{
              backgroundColor:
                recallEval.score >= 0.7
                  ? "var(--accent-soft)"
                  : "var(--danger-soft)",
              borderColor:
                recallEval.score >= 0.7 ? "var(--accent)" : "var(--danger)",
            }}
          >
            <div className="flex items-center justify-between font-semibold">
              <span className="flex items-center gap-1">
                <Brain className="h-3.5 w-3.5" />
                <span>
                  {locale === "vi"
                    ? `AI đánh giá Active Recall (${Math.round(recallEval.score * 100)}%)`
                    : `AI Recall Check (${Math.round(recallEval.score * 100)}%)`}
                </span>
              </span>
              <span className="uppercase text-[10px]">
                {locale === "vi" ? "Gợi ý: " : "Suggested: "}
                {recallEval.suggestedRating}
              </span>
            </div>
            <p style={{ color: "var(--text-primary)" }}>{recallEval.feedback}</p>
          </div>
        )}
      </div>

      {!flipped ? (
        <div className="space-y-2.5">
          <textarea
            rows={2}
            value={typedRecall}
            onChange={(e) => onTypedRecallChange(e.target.value)}
            placeholder={
              locale === "vi"
                ? "(Tùy chọn) Gõ nhanh những gì bạn nhớ để AI chấm & gợi ý mức FSRS..."
                : "(Optional) Type what you recall for AI grading & FSRS suggestion..."
            }
            className="w-full rounded-xl border px-2.5 py-2 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          />

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={assistLoading !== null}
              onClick={() => onAiAssist("hint")}
              className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-medium cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              {assistLoading === "hint" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Lightbulb className="h-3.5 w-3.5" />
              )}
              <span>{locale === "vi" ? "Gợi ý AI" : "AI Hint"}</span>
            </button>

            {typedRecall.trim() && (
              <button
                type="button"
                disabled={assistLoading !== null}
                onClick={() => onAiAssist("grade_recall")}
                className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  borderColor: "var(--accent)",
                  color: "var(--accent)",
                }}
              >
                {assistLoading === "grade_recall" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Brain className="h-3.5 w-3.5" />
                )}
                <span>{locale === "vi" ? "AI Chấm" : "AI Check"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onFlip}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl py-2 px-3 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span>{t("showAnswer")}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="grid grid-cols-4 gap-2">
            {(
              [
                { key: "again", label: t("rateAgain"), color: "#dc2626" },
                { key: "hard", label: t("rateHard"), color: "#d97706" },
                { key: "good", label: t("rateGood"), color: "#16a34a" },
                { key: "easy", label: t("rateEasy"), color: "#2563eb" },
              ] as const
            ).map((btn) => {
              const recommended = recallEval?.suggestedRating === btn.key;
              return (
                <button
                  key={btn.key}
                  type="button"
                  disabled={submittingRating}
                  onClick={() => onRate(btn.key)}
                  className="rounded-xl border py-2 px-1 text-center cursor-pointer transition-all hover:opacity-85"
                  style={{
                    borderColor: btn.color,
                    borderWidth: recommended ? "2px" : "1px",
                    color: btn.color,
                    backgroundColor: recommended
                      ? `color-mix(in srgb, ${btn.color} 12%, var(--bg-primary))`
                      : "var(--bg-primary)",
                  }}
                >
                  <div className="text-xs font-bold">
                    {recommended ? "★ " : ""}
                    {btn.label}
                  </div>
                  <div className="text-[10px] opacity-80">
                    {card.nextIntervals?.[btn.key]}
                  </div>
                </button>
              );
            })}
          </div>

          {onAskTutor && (
            <button
              type="button"
              onClick={() => {
                const prompt =
                  locale === "vi"
                    ? `Mình đang ôn thẻ Flashcard này (${card.unitLabel}) nhưng muốn hiểu bản chất sâu hơn:\n- **Mặt trước:** ${card.front}\n- **Mặt sau:** ${card.back}\n\nHãy giải thích rõ mối liên hệ với tài liệu và cho 1 ví dụ dễ nhớ.`
                    : `I'm reviewing this flashcard (${card.unitLabel}) and want deeper understanding:\n- **Front:** ${card.front}\n- **Back:** ${card.back}\n\nExplain how it connects to the document and give a memorable example.`;
                onAskTutor(prompt, card.unitIndex);
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[11px] font-medium cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <MessageSquare className="h-3 w-3" />
              <span>
                {locale === "vi"
                  ? "Hỏi Gia sư AI giải thích sâu hơn về thẻ này"
                  : "Ask AI Tutor to explain deeper"}
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
