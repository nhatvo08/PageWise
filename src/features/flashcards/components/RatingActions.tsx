"use client";

import { Brain, Lightbulb, Loader2, MessageSquare, RotateCw } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { FsrsRatingKey } from "@/lib/learning/fsrs";
import type { FlashcardItem } from "../types";

interface RatingActionsProps {
  flipped: boolean;
  typedRecall: string;
  onTypedRecallChange: (v: string) => void;
  locale: "vi" | "en";
  assistLoading: 'hint' | 'grade_recall' | 'rewrite_leech' | null;
  onAiAssist: (action: 'hint' | 'grade_recall') => void;
  onFlip: () => void;
  t: ReturnType<typeof useApp>["t"];
  recallEval: { score: number; suggestedRating: FsrsRatingKey; feedback: string; } | null;
  submittingRating: boolean;
  onRate: (rating: FsrsRatingKey) => void;
  card: FlashcardItem;
  onAskTutor: ((prompt: string, unitIndex: number) => void) | undefined;
}

export function RatingActions({
  flipped, typedRecall, onTypedRecallChange, locale, assistLoading, onAiAssist, onFlip, t,
  recallEval, submittingRating, onRate, card, onAskTutor,
}: RatingActionsProps) {
  return (
    <>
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
              title="Shortcut: H"
            >
              {assistLoading === "hint" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Lightbulb className="h-3.5 w-3.5" />
              )}
              <span>{locale === "vi" ? "Gợi ý AI (H)" : "AI Hint (H)"}</span>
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
              title="Shortcut: Space"
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span>{t("showAnswer")} (Space)</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="grid grid-cols-4 gap-2">
            {(
              [
                { key: "again", num: "1", label: t("rateAgain"), color: "#dc2626" },
                { key: "hard", num: "2", label: t("rateHard"), color: "#d97706" },
                { key: "good", num: "3", label: t("rateGood"), color: "#16a34a" },
                { key: "easy", num: "4", label: t("rateEasy"), color: "#2563eb" },
              ] as const
            ).map((btn) => {
              const recommended = recallEval?.suggestedRating === btn.key;
              return (
                <button
                  key={btn.key}
                  type="button"
                  disabled={submittingRating}
                  onClick={() => onRate(btn.key)}
                  className="rounded-xl border py-2 px-1 text-center cursor-pointer transition-all hover:opacity-85 disabled:opacity-50"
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
                    [{btn.num}] {card.nextIntervals?.[btn.key]}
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
    </>
  );
}
