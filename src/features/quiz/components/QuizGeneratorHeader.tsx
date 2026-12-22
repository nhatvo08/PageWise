"use client";

import { Loader2, Sparkles } from "lucide-react";
import { quizScoreLabel } from "../score";
import { useApp } from "@/components/providers/AppProvider";
import type { BloomLevel } from "@/contracts";
import type { QuizItem } from "../types";

interface QuizGeneratorHeaderProps {
  currentUnit: number;
  currentUnitLabel?: string;
  totalUnits: number;
  quizScope: "unit" | "range" | "book" | "notes" | "mistakes";
  rangeStart: number;
  rangeEnd: number;
  bloomLevel: BloomLevel;
  quizType: "mcq" | "open" | "mixed";
  count: number;
  generating: boolean;
  quizzes: QuizItem[];
  activeQuizId: string;
  onScopeChange: (v: "unit" | "range" | "book" | "notes" | "mistakes") => void;
  onRangeStartChange: (v: number) => void;
  onRangeEndChange: (v: number) => void;
  onBloomChange: (v: BloomLevel) => void;
  onQuizTypeChange: (v: "mcq" | "open" | "mixed") => void;
  onCountChange: (v: number) => void;
  onGenerate: () => void;
  onSelectQuiz: (id: string) => void;
}

export function QuizGeneratorHeader({
  currentUnit,
  currentUnitLabel,
  totalUnits,
  quizScope,
  rangeStart,
  rangeEnd,
  bloomLevel,
  quizType,
  count,
  generating,
  quizzes,
  activeQuizId,
  onScopeChange,
  onRangeStartChange,
  onRangeEndChange,
  onBloomChange,
  onQuizTypeChange,
  onCountChange,
  onGenerate,
  onSelectQuiz,
}: QuizGeneratorHeaderProps) {
  const { t, locale } = useApp();

  return (
    <div
      className="border-b p-3 space-y-2 shrink-0"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <select
          value={quizScope}
          onChange={(e) =>
            onScopeChange(
              e.target.value as "unit" | "range" | "book" | "notes" | "mistakes"
            )
          }
          className="rounded-lg border px-2 py-1 outline-none max-w-[175px]"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <option value="unit">
            {currentUnitLabel || `${t("scopeCurrentUnit")} (${currentUnit})`}
          </option>
          {totalUnits > 1 && (
            <option value="range">
              {locale === "vi" ? "Khoảng mục (A → B)" : "Unit range (A → B)"}
            </option>
          )}
          <option value="book">{t("scopeWholeBook")}</option>
          <option value="notes">{t("quizScopeNotes")}</option>
          <option value="mistakes">
            {locale === "vi"
              ? "🎯 Ôn lỗ hổng / Câu từng sai"
              : "🎯 Weak Spots / Past Mistakes"}
          </option>
        </select>

        <select
          value={bloomLevel}
          onChange={(e) => onBloomChange(e.target.value as BloomLevel)}
          className="rounded-lg border px-2 py-1 outline-none"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
          title="Bloom's Taxonomy Level"
        >
          <option value="adaptive_mix">
            {locale === "vi" ? "Đa tầng Bloom (Gợi ý)" : "Adaptive Bloom (Mix)"}
          </option>
          <option value="understand">
            {locale === "vi" ? "Nhớ & Hiểu" : "Understand"}
          </option>
          <option value="apply">
            {locale === "vi" ? "Vận dụng & Phân tích" : "Apply & Analyze"}
          </option>
          <option value="case_study">
            {locale === "vi" ? "Tình huống thực tế" : "Case Study"}
          </option>
        </select>

        <select
          value={quizType}
          onChange={(e) =>
            onQuizTypeChange(e.target.value as "mcq" | "open" | "mixed")
          }
          className="rounded-lg border px-2 py-1 outline-none"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <option value="mixed">{t("quizTypeMixed")}</option>
          <option value="mcq">{t("quizTypeMcq")}</option>
          <option value="open">{t("quizTypeOpen")}</option>
        </select>

        <select
          value={count}
          onChange={(e) => onCountChange(Number(e.target.value))}
          className="rounded-lg border px-2 py-1 outline-none"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {Array.from({ length: 11 }, (_, i) => i + 2).map((n) => (
            <option key={n} value={n}>
              {n} {locale === "vi" ? "câu" : "Q"}
            </option>
          ))}
        </select>

        <button
          type="button"
          disabled={generating}
          onClick={onGenerate}
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-50"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          {generating ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          <span>{t("quizGenerate")}</span>
        </button>
      </div>

      {quizScope === "range" && totalUnits > 1 && (
        <div className="flex items-center gap-2 text-xs">
          <span style={{ color: "var(--text-muted)" }}>
            {locale === "vi" ? "Từ mục:" : "From:"}
          </span>
          <input
            type="number"
            min={1}
            max={totalUnits}
            value={rangeStart}
            onChange={(e) => {
              const nextStart = Math.max(
                1,
                Math.min(totalUnits, Number(e.target.value) || 1)
              );
              onRangeStartChange(nextStart);
              if (rangeEnd < nextStart) onRangeEndChange(nextStart);
            }}
            className="w-16 rounded-md border px-2 py-0.5 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          />
          <span style={{ color: "var(--text-muted)" }}>→</span>
          <input
            type="number"
            min={rangeStart}
            max={totalUnits}
            value={rangeEnd}
            onChange={(e) =>
              onRangeEndChange(
                Math.max(
                  rangeStart,
                  Math.min(totalUnits, Number(e.target.value) || rangeStart)
                )
              )
            }
            className="w-16 rounded-md border px-2 py-0.5 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          />
          <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            / {totalUnits}
          </span>
        </div>
      )}

      {quizzes.length > 0 && (
        <select
          value={activeQuizId}
          onChange={(e) => onSelectQuiz(e.target.value)}
          className="w-full rounded-lg border px-2.5 py-1 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {quizzes.map((q) => (
            <option key={q.id} value={q.id}>
              {q.title} ({q.scopeLabel})
              {q.latestAttempt
                ? ` — ${quizScoreLabel(q.latestAttempt, t)}`
                : ""}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
