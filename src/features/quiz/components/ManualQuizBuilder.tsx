"use client";

import { useState } from "react";
import { Plus, Trash2, Check, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { QuizQuestion } from "../types";

interface ManualQuizBuilderProps {
  documentId: string;
  currentUnit: number;
  currentUnitLabel?: string;
  onCreated: (quizId: string) => void;
  onCancel: () => void;
}

interface DraftQuestion {
  type: "mcq" | "open";
  question: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
}

function emptyDraft(): DraftQuestion {
  return {
    type: "mcq",
    question: "",
    options: ["", "", "", ""],
    correctAnswer: "",
    explanation: "",
  };
}

export function ManualQuizBuilder({
  documentId,
  currentUnit,
  currentUnitLabel,
  onCreated,
  onCancel,
}: ManualQuizBuilderProps) {
  const { t, locale } = useApp();
  const [title, setTitle] = useState(
    locale === "vi"
      ? `Quiz tự soạn — ${currentUnitLabel || `Mục ${currentUnit}`}`
      : `Manual Quiz — ${currentUnitLabel || `Unit ${currentUnit}`}`
  );
  const [drafts, setDrafts] = useState<DraftQuestion[]>([emptyDraft()]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateDraft = (idx: number, patch: Partial<DraftQuestion>) => {
    setDrafts((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const handleSave = async () => {
    setError(null);
    const validQuestions: Array<Partial<QuizQuestion>> = [];
    for (let i = 0; i < drafts.length; i++) {
      const d = drafts[i];
      if (!d.question.trim()) continue;
      if (d.type === "mcq") {
        const cleanOpts = d.options.map((o) => o.trim()).filter(Boolean);
        if (cleanOpts.length < 2) {
          setError(
            locale === "vi"
              ? `Câu ${i + 1}: cần ít nhất 2 phương án.`
              : `Question ${i + 1}: add at least 2 options.`
          );
          return;
        }
        const answer = d.correctAnswer.trim() || cleanOpts[0];
        validQuestions.push({
          type: "mcq",
          question: d.question.trim(),
          options: cleanOpts,
          correctAnswer: answer,
          explanation: d.explanation.trim(),
          unitIndex: currentUnit,
          unitLabel: currentUnitLabel || `Unit ${currentUnit}`,
        });
      } else {
        if (!d.correctAnswer.trim()) {
          setError(
            locale === "vi"
              ? `Câu ${i + 1}: cần nhập đáp án mẫu để tự chấm.`
              : `Question ${i + 1}: reference answer is required.`
          );
          return;
        }
        validQuestions.push({
          type: "open",
          question: d.question.trim(),
          correctAnswer: d.correctAnswer.trim(),
          explanation: d.explanation.trim(),
          unitIndex: currentUnit,
          unitLabel: currentUnitLabel || `Unit ${currentUnit}`,
        });
      }
    }

    if (validQuestions.length === 0) {
      setError(
        locale === "vi"
          ? "Hãy nhập ít nhất 1 câu hỏi."
          : "Enter at least 1 question."
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/quizzes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "manual",
          documentId,
          title: title.trim() || "Manual Quiz",
          scopeLabel: currentUnitLabel || `Unit ${currentUnit}`,
          questions: validQuestions,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to save manual quiz");
      }
      onCreated(data.quiz.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="rounded-xl border p-3.5 space-y-3"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold">{t("quizManualBuilderTitle")}</h3>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md p-1 cursor-pointer hover:opacity-75"
          style={{ color: "var(--text-muted)" }}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={t("quizManualTitlePlaceholder")}
        className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      />

      {error && (
        <p
          className="rounded-lg px-2.5 py-1.5 text-xs"
          style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger)" }}
        >
          {error}
        </p>
      )}

      <div className="space-y-3">
        {drafts.map((d, idx) => (
          <div
            key={idx}
            className="rounded-lg border p-2.5 space-y-2"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold">#{idx + 1}</span>
              <div className="flex items-center gap-1.5">
                <select
                  value={d.type}
                  onChange={(e) =>
                    updateDraft(idx, {
                      type: e.target.value as "mcq" | "open",
                    })
                  }
                  className="rounded-md border px-2 py-0.5 text-[11px]"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <option value="mcq">{t("quizTypeMcq")}</option>
                  <option value="open">{t("quizTypeOpen")}</option>
                </select>
                {drafts.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setDrafts((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="rounded-md p-1 cursor-pointer"
                    style={{ color: "var(--danger)" }}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            <textarea
              rows={2}
              value={d.question}
              onChange={(e) => updateDraft(idx, { question: e.target.value })}
              placeholder={t("quizManualQuestionPlaceholder")}
              className="w-full rounded-md border px-2 py-1.5 text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            />

            {d.type === "mcq" ? (
              <div className="space-y-1.5">
                {d.options.map((opt, oi) => (
                  <div key={oi} className="flex items-center gap-1.5">
                    <input
                      type="radio"
                      name={`man-correct-${idx}`}
                      checked={Boolean(opt.trim()) && d.correctAnswer === opt}
                      onChange={() => updateDraft(idx, { correctAnswer: opt })}
                      title={t("quizManualCorrectOption")}
                    />
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) => {
                        const val = e.target.value;
                        const nextOpts = [...d.options];
                        const wasCorrect = d.correctAnswer === nextOpts[oi];
                        nextOpts[oi] = val;
                        updateDraft(idx, {
                          options: nextOpts,
                          ...(wasCorrect ? { correctAnswer: val } : {}),
                        });
                      }}
                      placeholder={`${locale === "vi" ? "Phương án" : "Option"} ${String.fromCharCode(65 + oi)}`}
                      className="flex-1 rounded-md border px-2 py-1 text-xs outline-none"
                      style={{
                        backgroundColor: "var(--bg-primary)",
                        borderColor: "var(--border-subtle)",
                      }}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <textarea
                rows={2}
                value={d.correctAnswer}
                onChange={(e) =>
                  updateDraft(idx, { correctAnswer: e.target.value })
                }
                placeholder={t("quizManualReferencePlaceholder")}
                className="w-full rounded-md border px-2 py-1.5 text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            )}

            <input
              type="text"
              value={d.explanation}
              onChange={(e) => updateDraft(idx, { explanation: e.target.value })}
              placeholder={t("quizManualExplanationPlaceholder")}
              className="w-full rounded-md border px-2 py-1 text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={() => setDrafts((prev) => [...prev, emptyDraft()])}
          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{t("quizManualAddQuestion")}</span>
        </button>

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          <Check className="h-3.5 w-3.5" />
          <span>{t("quizManualSave")}</span>
        </button>
      </div>
    </div>
  );
}
