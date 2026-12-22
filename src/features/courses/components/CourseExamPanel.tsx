"use client";

import { usePreferences, usePreferenceDefault } from "@/features/settings";
import React, { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Sparkles,
  XCircle,
} from "lucide-react";
import { useStudyTime } from "@/shared/useStudyTime";
import { useApp } from "@/components/providers/AppProvider";
import type { BloomLevel } from "@/contracts";
import { useExamSessions } from "../hooks/useExamSessions";

import type { CrossDocCitation } from "../schemas";

interface CourseExamPanelProps {
  courseId: string;
  selectedDocIds: string[];
  hasDocuments: boolean;
  active?: boolean;
  onSubmitted?: () => void;
  onInspectCitation?: (citation: CrossDocCitation) => void;
}

export function CourseExamPanel({
  courseId,
  selectedDocIds,
  hasDocuments,
  onSubmitted,
  onInspectCitation,
  active = true,
}: CourseExamPanelProps) {
  const { locale, t } = useApp();
  const [count, setCount] = useState(6);
  const [quizType, setQuizType] = usePreferenceDefault<"mixed" | "mcq" | "open">(usePreferences().questionType);
  const [bloomLevel, setBloomLevel] = useState<BloomLevel>("adaptive_mix");
  const [focusWeakSpots, setFocusWeakSpots] = usePreferenceDefault(usePreferences().examWeakSpots);
  const {
    sessions, selected, select, loading, generate, submit, answer, exam,
    answers, submitted, errorMsg, setErrorMsg,
  } = useExamSessions(courseId, onSubmitted);

  const [focused, setFocused] = useState<{ session: string; question: string }>();
  const currentQuestion = exam?.questions.find(q => focused?.session === selected && q.id === focused.question)
    ?? exam?.questions.find(q => !answers[q.id]?.trim()) ?? exam?.questions.at(-1);
  useStudyTime(active && !submitted ? currentQuestion?.sourceDocumentId : undefined);

  const handleGenerate = async () => {
    if (!hasDocuments || loading) return;
    if (selectedDocIds.length === 0) {
      setErrorMsg(
        locale === "vi"
          ? "Hãy chọn ít nhất một tài liệu trong môn học trước khi tạo đề thi."
          : "Select at least one document from this course before generating an exam."
      );
      return;
    }
    await generate({ count, quizType, bloomLevel, focusWeakSpots, documentIds: selectedDocIds, locale });
  };

  const mcqTotal =
    exam?.questions.filter((q) => q.type === "mcq").length ?? 0;
  const mcqCorrect =
    exam?.questions.filter(
      (q) =>
        q.type === "mcq" &&
        answers[q.id] === q.correctAnswer
    ).length ?? 0;

  return (
    <div
      className="rounded-2xl border p-4 sm:p-5 space-y-4"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ClipboardCheck
            className="h-4 w-4"
            style={{ color: "var(--accent)" }}
          />
          <h2 className="text-sm font-bold">{t("courseTabExam")}</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
            className="rounded-lg border px-2 py-1 outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {[4, 6, 8, 10, 12].map((n) => (
              <option key={n} value={n}>
                {n} {locale === "vi" ? "câu" : "Qs"}
              </option>
            ))}
          </select>

          <select
            value={quizType}
            onChange={(e) =>
              setQuizType(e.target.value as "mixed" | "mcq" | "open")
            }
            className="rounded-lg border px-2 py-1 outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <option value="mixed">{locale === "vi" ? "Hỗn hợp" : "Mixed"}</option>
            <option value="mcq">MCQ</option>
            <option value="open">{locale === "vi" ? "Tự luận" : "Open"}</option>
          </select>

          <select
            value={bloomLevel}
            onChange={(e) => setBloomLevel(e.target.value as BloomLevel)}
            className="rounded-lg border px-2 py-1 outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <option value="adaptive_mix">Adaptive Mix</option>
            <option value="understand">Understand</option>
            <option value="apply">Apply</option>
            <option value="case_study">Case Study</option>
          </select>

          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={focusWeakSpots}
              onChange={(e) => setFocusWeakSpots(e.target.checked)}
            />
            <span>{locale === "vi" ? "Ưu tiên lỗ hổng" : "Focus weak spots"}</span>
          </label>

          <button
            type="button"
            disabled={!hasDocuments || loading}
            onClick={() => void handleGenerate()}
            className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 font-semibold cursor-pointer disabled:opacity-40"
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
            <span>{locale === "vi" ? "Tạo đề thi môn" : "Generate Exam"}</span>
          </button>
        </div>
      </div>

      {sessions.length > 0 && (
        <div className="space-y-2 text-xs">
          <label className="block font-semibold" htmlFor="exam-history">{t("courseHistory")}</label>
          <select id="exam-history" className="w-full rounded-lg border p-2 bg-[var(--bg-primary)]"
            value={selected} disabled={loading} onChange={e => select(e.target.value)}>
            {sessions.map(session => (
              <option key={session.id} value={session.id}>
                {session.submittedAt ? t("examSubmitted") : t("examDraft")} · {session.exam.title} · {new Date(session.createdAt).toLocaleString(locale)}
              </option>
            ))}
          </select>
          <p>{submitted ? t("examSelfCheck") : t("examLocal")}</p>
        </div>
      )}
      {errorMsg && (
        <div
          className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs"
          style={{
            backgroundColor: "var(--danger-soft)",
            color: "var(--danger)",
          }}
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {!exam ? (
        <p
          className="py-10 text-center text-xs"
          style={{ color: "var(--text-secondary)" }}
        >
          {locale === "vi"
            ? "AI sẽ tổng hợp câu hỏi so sánh, vận dụng và tình huống từ tất cả tài liệu trong môn học (ưu tiên các phần bạn còn yếu)."
            : "AI synthesizes cross-document questions across all readings in this course, prioritizing weak spots."}
        </p>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold">{exam.title}</h3>
            {submitted && mcqTotal > 0 && (
              <span
                className="rounded-lg px-2.5 py-1 text-xs font-bold"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                MCQ: {mcqCorrect}/{mcqTotal}
              </span>
            )}
          </div>

          {exam.questions.map((q, idx) => {
            const userAns = answers[q.id] || "";
            const isMcqCorrect =
              submitted &&
              q.type === "mcq" &&
              userAns === q.correctAnswer;

            return (
              <div
                key={q.id}
                onFocus={() => setFocused({ session: selected, question: q.id })}
                onPointerDown={() => setFocused({ session: selected, question: q.id })}
                className="rounded-xl border p-4 space-y-2.5 text-xs"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-sm">
                    {idx + 1}. {q.question}
                  </span>
                  {q.sourceDocumentId ? (
                    onInspectCitation ? (
                      <button
                        type="button"
                        onClick={() =>
                          onInspectCitation({
                            documentId: q.sourceDocumentId,
                            documentTitle: q.sourceDocumentTitle,
                            unitIndex: q.unitIndex,
                            unitLabel: q.unitLabel,
                            heading: "",
                            snippet: q.question,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium cursor-pointer hover:underline"
                        style={{
                          backgroundColor: "var(--accent-soft)",
                          color: "var(--accent)",
                        }}
                      >
                        <BookOpen className="h-3 w-3" />
                        <span>
                          {q.sourceDocumentTitle} · {q.unitLabel}
                        </span>
                      </button>
                    ) : (
                      <Link
                        href={`/reader/${q.sourceDocumentId}?unit=${q.unitIndex}`}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium hover:underline"
                        style={{
                          backgroundColor: "var(--accent-soft)",
                          color: "var(--accent)",
                        }}
                      >
                        <BookOpen className="h-3 w-3" />
                        <span>
                          {q.sourceDocumentTitle} · {q.unitLabel}
                        </span>
                      </Link>
                    )
                  ) : (
                    <span>{t("examUnverified")}</span>
                  )}
                </div>

                {q.type === "mcq" && q.options ? (
                  <div className="space-y-1.5">
                    {q.options.map((opt) => {
                      const selected = userAns === opt;
                      return (
                        <label
                          key={opt}
                          className="flex items-center gap-2 rounded-lg border px-3 py-2 cursor-pointer"
                          style={{
                            borderColor: selected
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                            backgroundColor: selected
                              ? "var(--accent-soft)"
                              : "var(--bg-elevated)",
                          }}
                        >
                          <input
                            type="radio"
                            name={q.id}
                            checked={selected}
                            disabled={submitted || loading}
                            onChange={() =>
                              answer(q.id, opt)
                            }
                          />
                          <span>{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <textarea
                    rows={3}
                    maxLength={20000}
                    value={userAns}
                    disabled={submitted || loading}
                    onChange={(e) =>
                      answer(q.id, e.target.value)
                    }
                    placeholder={
                      locale === "vi"
                        ? "Nhập câu trả lời của bạn..."
                        : "Type your answer..."
                    }
                    className="w-full rounded-lg border p-2.5 text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                )}

                {submitted && (
                  <div
                    className="rounded-lg border p-2.5 space-y-1"
                    style={{
                      backgroundColor: "var(--bg-secondary)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-center gap-1.5 font-semibold">
                      {q.type === "mcq" ? (
                        isMcqCorrect ? (
                          <CheckCircle2
                            className="h-3.5 w-3.5"
                            style={{ color: "#15803d" }}
                          />
                        ) : (
                          <XCircle
                            className="h-3.5 w-3.5"
                            style={{ color: "var(--danger)" }}
                          />
                        )
                      ) : null}
                      <span>
                        {locale === "vi" ? "Đáp án chuẩn:" : "Reference Answer:"}{" "}
                        {q.correctAnswer}
                      </span>
                    </div>
                    {q.explanation && (
                      <p style={{ color: "var(--text-secondary)" }}>
                        {q.explanation}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {!submitted && (
            <button
              type="button"
              disabled={loading}
              onClick={() => void submit()}
              className="rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {locale === "vi"
                ? "Nộp bài & xem đáp án"
                : "Submit & Reveal Answers"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
