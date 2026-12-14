"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Layers,
  RotateCw,
  CheckCircle2,
  Download,
  BookOpen,
  Loader2,
  Trash2,
  Lightbulb,
  Brain,
  AlertCircle,
} from "lucide-react";
import { TopNav } from "@/components/layout/TopNav";
import { useApp } from "@/components/providers/AppProvider";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import {
  formatClozeBack,
  formatClozeFront,
  hasClozeSyntax,
} from "@/lib/learning/cloze";
import type { FlashcardItem } from "@/components/studio/FlashcardsPanel";
import type { FsrsRatingKey } from "@/lib/learning/fsrs";

export default function GlobalFlashcardsPage() {
  const { t, locale } = useApp();
  const [cards, setCards] = useState<FlashcardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [flipped, setFlipped] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [typedRecall, setTypedRecall] = useState("");
  const [assistLoading, setAssistLoading] = useState<
    "hint" | "grade_recall" | null
  >(null);
  const [aiHint, setAiHint] = useState<{
    hint: string;
    mnemonic: string;
  } | null>(null);
  const [recallEval, setRecallEval] = useState<{
    score: number;
    suggestedRating: FsrsRatingKey;
    feedback: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadCards = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/flashcards");
      if (res.ok) {
        const data = await res.json();
        setCards(data.flashcards || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCards();
  }, [loadCards]);

  const dueCards = cards.filter((c) => c.isDue);
  const currentCard = dueCards[0] || null;
  const isCloze =
    currentCard &&
    (currentCard.cardType === "cloze" || hasClozeSyntax(currentCard.front));

  const resetAssist = () => {
    setTypedRecall("");
    setAiHint(null);
    setRecallEval(null);
    setErrorMsg(null);
  };

  const handleRate = async (rating: FsrsRatingKey) => {
    if (!currentCard || submitting) return;
    setSubmitting(true);
    try {
      await fetch(`/api/flashcards/${currentCard.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating }),
      });
      setFlipped(false);
      resetAssist();
      await loadCards();
    } finally {
      setSubmitting(false);
    }
  };

  const handleAiAssist = async (action: "hint" | "grade_recall") => {
    if (!currentCard) return;
    setAssistLoading(action);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/flashcards/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          front: currentCard.front,
          back: currentCard.back,
          cardType: isCloze ? "cloze" : "qa",
          userAnswer: typedRecall,
          locale,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "AI assist failed");
      if (action === "hint") {
        setAiHint({ hint: data.hint || "", mnemonic: data.mnemonic || "" });
      } else {
        setRecallEval({
          score: data.score ?? 0,
          suggestedRating: data.suggestedRating || "good",
          feedback: data.feedback || "",
        });
        setFlipped(true);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "AI assist failed");
    } finally {
      setAssistLoading(null);
    }
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/flashcards/${id}`, { method: "DELETE" });
    await loadCards();
  };

  return (
    <div className="min-h-screen flex flex-col">
      <TopNav />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <Layers className="h-6 w-6" style={{ color: "var(--accent)" }} />
              <span>{t("navFlashcards")} (FSRS + AI Active Recall)</span>
            </h1>
            <p className="mt-1 text-sm" style={{ color: "var(--text-secondary)" }}>
              {dueCards.length} {t("dueCount")} · {cards.length} {t("cardsCount")}
            </p>
          </div>

          <a
            href="/api/export?format=anki"
            download
            className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium hover:opacity-80"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <Download className="h-4 w-4" />
            <span>{t("exportAnki")}</span>
          </a>
        </div>

        {errorMsg && (
          <div
            className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Review Deck */}
        <section
          className="rounded-2xl border p-6 sm:p-8"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {loading ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : currentCard ? (
            <div className="space-y-6">
              <div
                className="flex items-center justify-between text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                <Link
                  href={`/reader/${currentCard.documentId}`}
                  className="inline-flex items-center gap-1.5 font-medium hover:underline"
                  style={{ color: "var(--accent)" }}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>
                    {currentCard.documentTitle} · {currentCard.unitLabel}
                  </span>
                </Link>
                <span>
                  {isCloze ? "Cloze · " : ""}
                  {dueCards.length} {t("dueCount")}
                </span>
              </div>

              <div className="min-h-[150px] flex flex-col justify-center space-y-5 py-2">
                <div className="text-lg font-semibold leading-snug">
                  <NoteMarkdown
                    content={
                      isCloze
                        ? flipped
                          ? formatClozeBack(currentCard.front)
                          : formatClozeFront(currentCard.front)
                        : currentCard.front
                    }
                  />
                </div>

                {aiHint && (
                  <div
                    className="rounded-xl border p-3 text-xs space-y-1"
                    style={{
                      backgroundColor: "var(--bg-secondary)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div
                      className="font-semibold flex items-center gap-1.5"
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
                        className="italic"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        💡 {aiHint.mnemonic}
                      </p>
                    )}
                  </div>
                )}

                {flipped && (
                  <div
                    className="border-t pt-5 text-base leading-relaxed"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <NoteMarkdown content={currentCard.back} />
                  </div>
                )}

                {recallEval && (
                  <div
                    className="rounded-xl border p-3 text-xs space-y-1"
                    style={{
                      backgroundColor:
                        recallEval.score >= 0.7
                          ? "var(--accent-soft)"
                          : "var(--danger-soft)",
                      borderColor:
                        recallEval.score >= 0.7
                          ? "var(--accent)"
                          : "var(--danger)",
                    }}
                  >
                    <div className="flex items-center justify-between font-semibold">
                      <span className="flex items-center gap-1.5">
                        <Brain className="h-3.5 w-3.5" />
                        <span>
                          AI Recall ({Math.round(recallEval.score * 100)}%)
                        </span>
                      </span>
                      <span className="uppercase">
                        {locale === "vi" ? "Gợi ý: " : "Suggested: "}
                        {recallEval.suggestedRating}
                      </span>
                    </div>
                    <p>{recallEval.feedback}</p>
                  </div>
                )}
              </div>

              {!flipped ? (
                <div className="space-y-3">
                  <textarea
                    rows={2}
                    value={typedRecall}
                    onChange={(e) => setTypedRecall(e.target.value)}
                    placeholder={
                      locale === "vi"
                        ? "(Tùy chọn) Gõ nhanh câu trả lời bạn nhớ để AI chấm & gợi ý mức FSRS..."
                        : "(Optional) Type your recalled answer for AI grading & FSRS suggestion..."
                    }
                    className="w-full rounded-xl border px-3 py-2 text-sm outline-none"
                    style={{
                      backgroundColor: "var(--bg-primary)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={assistLoading !== null}
                      onClick={() => handleAiAssist("hint")}
                      className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm font-medium cursor-pointer disabled:opacity-50"
                      style={{
                        backgroundColor: "var(--bg-primary)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      {assistLoading === "hint" ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Lightbulb className="h-4 w-4" />
                      )}
                      <span>{locale === "vi" ? "Gợi ý / Mẹo nhớ AI" : "AI Hint"}</span>
                    </button>

                    {typedRecall.trim() && (
                      <button
                        type="button"
                        disabled={assistLoading !== null}
                        onClick={() => handleAiAssist("grade_recall")}
                        className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-50"
                        style={{
                          backgroundColor: "var(--accent-soft)",
                          borderColor: "var(--accent)",
                          color: "var(--accent)",
                        }}
                      >
                        {assistLoading === "grade_recall" ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Brain className="h-4 w-4" />
                        )}
                        <span>{locale === "vi" ? "AI Chấm Active Recall" : "AI Grade Recall"}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setFlipped(true)}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl py-2.5 px-4 text-sm font-semibold cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-foreground)",
                      }}
                    >
                      <RotateCw className="h-4 w-4" />
                      <span>{t("showAnswer")}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-4 gap-3">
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
                        disabled={submitting}
                        onClick={() => handleRate(btn.key)}
                        className="rounded-xl border py-3 px-2 text-center cursor-pointer transition-opacity hover:opacity-85"
                        style={{
                          borderColor: btn.color,
                          borderWidth: recommended ? "2px" : "1px",
                          color: btn.color,
                          backgroundColor: recommended
                            ? `color-mix(in srgb, ${btn.color} 12%, var(--bg-primary))`
                            : "var(--bg-primary)",
                        }}
                      >
                        <div className="text-sm font-bold">
                          {recommended ? "★ " : ""}
                          {btn.label}
                        </div>
                        <div className="text-xs opacity-80">
                          {currentCard.nextIntervals?.[btn.key]}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="py-12 text-center space-y-2">
              <CheckCircle2
                className="mx-auto h-10 w-10"
                style={{ color: "var(--accent)" }}
              />
              <p className="text-base font-semibold">{t("allCaughtUp")}</p>
            </div>
          )}
        </section>

        {/* All Cards Table */}
        {cards.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-sm font-semibold">
              All Cards ({cards.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {cards.map((c) => {
                const cloze = c.cardType === "cloze" || hasClozeSyntax(c.front);
                return (
                  <div
                    key={c.id}
                    className="rounded-xl border p-4 space-y-2"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-sm font-semibold leading-snug flex-1 min-w-0">
                        <NoteMarkdown
                          content={cloze ? formatClozeBack(c.front) : c.front}
                          compact
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDelete(c.id)}
                        className="p-1 cursor-pointer shrink-0"
                        style={{ color: "var(--danger)" }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div
                      className="line-clamp-3"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <NoteMarkdown content={c.back} compact />
                    </div>
                    <div
                      className="flex items-center justify-between pt-1 text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <span className="truncate max-w-[200px]">
                        {c.documentTitle}
                      </span>
                      <span>
                        {c.isDue ? "Due" : `Reps: ${c.reps}`}
                        {c.lapses > 0 ? ` · Lapses: ${c.lapses}` : ""}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
