"use client";

import { Loader2, Sparkles, Zap, PenLine, ArrowUpCircle } from "lucide-react";
import { quizScoreLabel } from "../score";
import { useApp } from "@/components/providers/AppProvider";
import { usePreferences } from "@/features/settings";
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
  upgrading?: boolean;
  quizzes: QuizItem[];
  activeQuizId: string;
  activeQuiz?: QuizItem | null;
  onScopeChange: (v: "unit" | "range" | "book" | "notes" | "mistakes") => void;
  onRangeStartChange: (v: number) => void;
  onRangeEndChange: (v: number) => void;
  onBloomChange: (v: BloomLevel) => void;
  onQuizTypeChange: (v: "mcq" | "open" | "mixed") => void;
  onCountChange: (v: number) => void;
  onGenerate: () => void;
  onGenerateOffline: () => void;
  onOpenManualBuilder: () => void;
  onUpgradeQuiz?: () => void;
  onSelectQuiz: (id: string) => void;
}

function QuizRangeAndSelectorRows({
  locale,
  t,
  quizScope,
  totalUnits,
  rangeStart,
  rangeEnd,
  quizzes,
  activeQuizId,
  canUpgradeActive,
  upgrading,
  generating,
  onRangeStartChange,
  onRangeEndChange,
  onSelectQuiz,
  onUpgradeQuiz,
}: {
  locale: "vi" | "en";
  t: ReturnType<typeof useApp>["t"];
  quizScope: QuizGeneratorHeaderProps["quizScope"];
  totalUnits: number;
  rangeStart: number;
  rangeEnd: number;
  quizzes: QuizItem[];
  activeQuizId: string;
  canUpgradeActive: boolean;
  upgrading?: boolean;
  generating: boolean;
  onRangeStartChange: (v: number) => void;
  onRangeEndChange: (v: number) => void;
  onSelectQuiz: (id: string) => void;
  onUpgradeQuiz?: () => void;
}) {
  return (
    <>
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
              const nextStart = Math.max(1, Math.min(totalUnits, Number(e.target.value) || 1));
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
                Math.max(rangeStart, Math.min(totalUnits, Number(e.target.value) || rangeStart))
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
        <div className="flex items-center gap-1.5">
          <select
            value={activeQuizId}
            onChange={(e) => onSelectQuiz(e.target.value)}
            className="flex-1 min-w-0 rounded-lg border px-2.5 py-1 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {quizzes.map((q) => (
              <option key={q.id} value={q.id}>
                {q.sourceType === "deterministic"
                  ? "[0-AI] "
                  : q.sourceType === "manual"
                    ? `[${t("sourceManual")}] `
                    : q.sourceType === "ai_upgraded"
                      ? `[${t("sourceAiUpgraded")}] `
                      : ""}
                {q.title} ({q.scopeLabel})
                {q.latestAttempt ? ` — ${quizScoreLabel(q.latestAttempt, t)}` : ""}
              </option>
            ))}
          </select>

          {canUpgradeActive && onUpgradeQuiz && (
            <button
              type="button"
              disabled={upgrading || generating}
              onClick={onUpgradeQuiz}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold shrink-0 cursor-pointer disabled:opacity-50 hover:opacity-90"
              style={{
                backgroundColor: "var(--accent-soft)",
                borderColor: "var(--accent)",
                color: "var(--accent)",
              }}
              title={t("quizAiUpgradeHint")}
            >
              {upgrading ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <ArrowUpCircle className="h-3 w-3" />
              )}
              <span>{t("quizAiUpgradeBtn")}</span>
            </button>
          )}
        </div>
      )}
    </>
  );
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
  upgrading,
  quizzes,
  activeQuizId,
  activeQuiz,
  onScopeChange,
  onRangeStartChange,
  onRangeEndChange,
  onBloomChange,
  onQuizTypeChange,
  onCountChange,
  onGenerate,
  onGenerateOffline,
  onOpenManualBuilder,
  onUpgradeQuiz,
  onSelectQuiz,
}: QuizGeneratorHeaderProps) {
  const { t, locale } = useApp();
  const { selfStudyFocusMode } = usePreferences();
  const canUpgradeActive =
    !selfStudyFocusMode &&
    Boolean(onUpgradeQuiz) &&
    (activeQuiz?.sourceType === "deterministic" || activeQuiz?.sourceType === "manual");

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

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={generating}
            onClick={onGenerateOffline}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-50 hover:opacity-90"
            style={{
              backgroundColor: "rgba(16, 185, 129, 0.12)",
              borderColor: "rgba(16, 185, 129, 0.4)",
              color: "#059669",
            }}
            title={t("quizGenerateOfflineHint")}
          >
            {generating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Zap className="h-3.5 w-3.5" />
            )}
            <span>{t("quizGenerateOffline")}</span>
          </button>

          <button
            type="button"
            disabled={generating}
            onClick={onOpenManualBuilder}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-50 hover:opacity-85"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
            title={t("quizManualBuilderTitle")}
          >
            <PenLine className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t("quizManualBtn")}</span>
          </button>

          {!selfStudyFocusMode && (
            <button
              type="button"
              disabled={generating}
              onClick={onGenerate}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-50"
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
          )}
        </div>
      </div>

      <QuizRangeAndSelectorRows
        locale={locale}
        t={t}
        quizScope={quizScope}
        totalUnits={totalUnits}
        rangeStart={rangeStart}
        rangeEnd={rangeEnd}
        quizzes={quizzes}
        activeQuizId={activeQuizId}
        canUpgradeActive={canUpgradeActive}
        upgrading={upgrading}
        generating={generating}
        onRangeStartChange={onRangeStartChange}
        onRangeEndChange={onRangeEndChange}
        onSelectQuiz={onSelectQuiz}
        onUpgradeQuiz={onUpgradeQuiz}
      />
    </div>
  );
}
