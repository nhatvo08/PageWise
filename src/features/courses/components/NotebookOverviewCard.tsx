"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  Loader2,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { generateCourseOverviewApi } from "../api";
import type { CourseDetail, CourseOverview } from "../schemas";

interface NotebookOverviewCardProps {
  course: CourseDetail;
  selectedDocIds: string[];
  onOverviewUpdated: (overview: CourseOverview) => void;
  onSelectPrompt: (prompt: string) => void;
}

export function NotebookOverviewCard({
  course,
  selectedDocIds,
  onOverviewUpdated,
  onSelectPrompt,
}: NotebookOverviewCardProps) {
  const { locale, t } = useApp();
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const overview = course.overview ?? null;
  const topWeakSpot = course.mastery.weakSpots[0];

  const handleGenerate = async (force = false) => {
    if (generating || course.documents.length === 0) return;
    setGenerating(true);
    setErrorMsg(null);
    try {
      const res = await generateCourseOverviewApi(course.id, {
        documentIds:
          selectedDocIds.length > 0
            ? selectedDocIds
            : course.documents.map((d) => d.id),
        locale,
        force,
      });
      onOverviewUpdated(res.overview);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to generate overview"
      );
    } finally {
      setGenerating(false);
    }
  };

  const fallbackStarters =
    locale === "vi"
      ? [
          "So sánh và tổng hợp các khái niệm cốt lõi giữa các nguồn tài liệu đang chọn.",
          "Lập dàn ý ôn thi trọng tâm kết nối toàn bộ giáo trình và bài giảng.",
          "Những khái niệm hoặc công thức nào dễ gây nhầm lẫn nhất khi làm bài?",
        ]
      : [
          "Compare and synthesize the core concepts across the selected sources.",
          "Build an exam study outline connecting all textbooks and slides.",
          "Which concepts or edge cases are most easily confused across these readings?",
        ];

  return (
    <div
      className="rounded-2xl border p-4 sm:p-5 space-y-4"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
            style={{ backgroundColor: course.color }}
          >
            <BookOpen className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold leading-snug truncate">
              {course.title}
            </h2>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              {selectedDocIds.length}/{course.documents.length}{" "}
              {t("nbSourcesSelected")}
              {course.description ? ` · ${course.description}` : ""}
            </p>
          </div>
        </div>

        {course.documents.length > 0 && (
          <button
            type="button"
            disabled={generating}
            onClick={() => void handleGenerate(Boolean(overview))}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            {generating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : overview ? (
              <RefreshCw className="h-3.5 w-3.5" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>
              {overview ? t("nbRefreshOverview") : t("nbGenerateOverview")}
            </span>
          </button>
        )}
      </div>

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

      {overview ? (
        <div className="space-y-3">
          <p
            className="text-xs sm:text-[13px] leading-relaxed"
            style={{ color: "var(--text-secondary)" }}
          >
            {overview.summary}
          </p>

          {overview.themes.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {overview.themes.map((theme) => (
                <button
                  key={theme}
                  type="button"
                  onClick={() =>
                    onSelectPrompt(
                      locale === "vi"
                        ? `Phân tích sâu chủ đề "${theme}" dựa trên toàn bộ nguồn tài liệu đang chọn, kèm trích dẫn cụ thể.`
                        : `Deep-dive into "${theme}" across all selected sources with exact citations.`
                    )
                  }
                  className="rounded-full border px-2.5 py-1 text-[11px] font-medium cursor-pointer hover:opacity-80"
                  style={{
                    backgroundColor: "var(--bg-secondary)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {theme}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          {locale === "vi"
            ? "Mọi câu trả lời đều bám sát các nguồn bạn tích chọn bên cột trái và đi kèm trích dẫn số [1], [2] để kiểm chứng tức thì tại chỗ."
            : "Every response is strictly grounded in your checked sources on the left, with inline [1], [2] citations you can inspect in place."}
        </p>
      )}

      {course.documents.length > 0 && (
        <div className="space-y-2 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {(overview?.suggestedQuestions?.length
              ? overview.suggestedQuestions
              : fallbackStarters
            ).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => onSelectPrompt(q)}
                className="rounded-xl border px-3 py-2 text-left text-xs leading-snug cursor-pointer transition-colors hover:opacity-85"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {q}
              </button>
            ))}
          </div>

          {topWeakSpot && (
            <button
              type="button"
              onClick={() =>
                onSelectPrompt(
                  locale === "vi"
                    ? `Mình đang yếu ở phần "${topWeakSpot.documentTitle} · ${topWeakSpot.unitLabel}"${topWeakSpot.missedTopics.length ? ` (đặc biệt: ${topWeakSpot.missedTopics.slice(0, 2).join(", ")})` : ""}. Hãy giải thích lại thật trực quan và cho 2 câu kiểm tra nhanh!`
                    : `I have a weak spot in "${topWeakSpot.documentTitle} · ${topWeakSpot.unitLabel}"${topWeakSpot.missedTopics.length ? ` (especially: ${topWeakSpot.missedTopics.slice(0, 2).join(", ")})` : ""}. Re-explain intuitively and give me 2 quick check questions!`
                )
              }
              className="flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs cursor-pointer hover:opacity-90"
              style={{
                backgroundColor: "rgba(217, 119, 6, 0.08)",
                borderColor: "rgba(217, 119, 6, 0.35)",
                color: "var(--text-primary)",
              }}
            >
              <AlertTriangle
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: "#d97706" }}
              />
              <span className="truncate">
                {locale === "vi"
                  ? `Gỡ lỗ hổng ưu tiên: ${topWeakSpot.documentTitle} · ${topWeakSpot.unitLabel}`
                  : `Fix priority weak spot: ${topWeakSpot.documentTitle} · ${topWeakSpot.unitLabel}`}
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
