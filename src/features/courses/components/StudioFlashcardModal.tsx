"use client";

import React, { useState } from "react";
import { Check, Layers, Loader2, Sparkles, Trash2, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { commitCourseFlashcardsApi, previewCourseFlashcardsApi } from "../api";
import type { CourseFlashcardDraft } from "../schemas";

interface StudioFlashcardModalProps {
  open: boolean;
  courseId: string;
  selectedDocIds: string[];
  onClose: () => void;
  onCommitted: (createdCount: number) => void;
}

export function StudioFlashcardModal({
  open,
  courseId,
  selectedDocIds,
  onClose,
  onCommitted,
}: StudioFlashcardModalProps) {
  const { locale, t } = useApp();
  const [count, setCount] = useState(8);
  const [cardStyle, setCardStyle] = useState<"mixed" | "qa" | "cloze">("mixed");
  const [focusWeakSpots, setFocusWeakSpots] = useState(true);
  const [drafts, setDrafts] = useState<CourseFlashcardDraft[]>([]);
  const [loading, setLoading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleGenerate = async () => {
    if (loading) return;
    if (selectedDocIds.length === 0) {
      setErrorMsg(
        locale === "vi"
          ? "Hãy chọn ít nhất một nguồn tài liệu trước."
          : "Select at least one source first."
      );
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await previewCourseFlashcardsApi(courseId, {
        count,
        cardStyle,
        focusWeakSpots,
        documentIds: selectedDocIds,
        locale,
      });
      setDrafts(res.cards);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to generate flashcards"
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCommit = async () => {
    if (drafts.length === 0 || committing) return;
    setCommitting(true);
    setErrorMsg(null);
    try {
      const res = await commitCourseFlashcardsApi(courseId, drafts);
      setDrafts([]);
      onCommitted(res.createdCount);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save flashcards"
      );
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(15, 23, 42, 0.58)" }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !loading && !committing) onClose();
      }}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
      >
        <div
          className="flex items-center justify-between border-b px-4 py-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 text-sm font-bold">
            <Layers className="h-4 w-4" style={{ color: "var(--accent)" }} />
            <span>{t("nbToolFlashcards")}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Controls */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 text-xs"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="rounded-lg border px-2 py-1.5 outline-none"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {[6, 8, 12, 15].map((n) => (
                <option key={n} value={n}>
                  {n} {locale === "vi" ? "thẻ" : "cards"}
                </option>
              ))}
            </select>

            <select
              value={cardStyle}
              onChange={(e) =>
                setCardStyle(e.target.value as "mixed" | "qa" | "cloze")
              }
              className="rounded-lg border px-2 py-1.5 outline-none"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <option value="mixed">{locale === "vi" ? "Hỗn hợp (Q&A + Cloze)" : "Mixed (Q&A + Cloze)"}</option>
              <option value="qa">Q&A</option>
              <option value="cloze">Cloze (Điền khuyết)</option>
            </select>

            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={focusWeakSpots}
                onChange={(e) => setFocusWeakSpots(e.target.checked)}
              />
              <span>
                {locale === "vi" ? "Ưu tiên lỗ hổng" : "Prioritize weak spots"}
              </span>
            </label>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void handleGenerate()}
            className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 font-semibold cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>{locale === "vi" ? "Sinh thẻ đề xuất" : "Generate Cards"}</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {errorMsg && (
            <div
              className="rounded-xl px-3 py-2 text-xs"
              style={{
                backgroundColor: "var(--danger-soft)",
                color: "var(--danger)",
              }}
            >
              {errorMsg}
            </div>
          )}

          {drafts.length === 0 ? (
            <p
              className="py-12 text-center text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              {locale === "vi"
                ? `AI sẽ tạo thẻ ghi nhớ FSRS từ ${selectedDocIds.length} nguồn đang chọn. Bạn có thể xem trước, chỉnh sửa rồi lưu trực tiếp vào lịch ôn tập lặp lại ngắt quãng.`
                : `AI will synthesize FSRS flashcards across ${selectedDocIds.length} selected sources. Review and edit cards before adding them to your spaced-repetition queue.`}
            </p>
          ) : (
            drafts.map((card, idx) => (
              <div
                key={idx}
                className="rounded-xl border p-3 space-y-2 text-xs"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[10px]">
                    <span
                      className="rounded px-1.5 py-0.5 font-bold uppercase"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent)",
                      }}
                    >
                      {card.cardType}
                    </span>
                    <span style={{ color: "var(--text-muted)" }}>
                      {card.documentTitle} · {card.unitLabel}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDrafts((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="p-1 opacity-60 hover:opacity-100 cursor-pointer"
                    style={{ color: "var(--danger)" }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <textarea
                  rows={2}
                  value={card.front}
                  onChange={(e) =>
                    setDrafts((prev) =>
                      prev.map((c, i) =>
                        i === idx ? { ...c, front: e.target.value } : c
                      )
                    )
                  }
                  className="w-full rounded-lg border px-2.5 py-1.5 font-medium outline-none"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
                <textarea
                  rows={2}
                  value={card.back}
                  onChange={(e) =>
                    setDrafts((prev) =>
                      prev.map((c, i) =>
                        i === idx ? { ...c, back: e.target.value } : c
                      )
                    )
                  }
                  className="w-full rounded-lg border px-2.5 py-1.5 outline-none"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div
          className="flex items-center justify-between border-t px-4 py-3 text-xs"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <span style={{ color: "var(--text-muted)" }}>
            {drafts.length} {locale === "vi" ? "thẻ sẵn sàng lưu" : "cards ready"}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border px-3.5 py-1.5 cursor-pointer"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {t("cancel")}
            </button>
            <button
              type="button"
              disabled={drafts.length === 0 || committing}
              onClick={() => void handleCommit()}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 font-semibold cursor-pointer disabled:opacity-40"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {committing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              <span>
                {locale === "vi"
                  ? `Thêm ${drafts.length} thẻ vào lịch FSRS`
                  : `Add ${drafts.length} Cards to FSRS`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
