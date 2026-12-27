"use client";

import { Brain, Zap } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { Button } from "@/components/ui";
import type { LearningMode } from "@/contracts";

export const COURSE_COLORS = [
  "#2563eb",
  "#7c3aed",
  "#059669",
  "#d97706",
  "#dc2626",
  "#0891b2",
];

export interface CourseFormCardProps {
  editing: boolean;
  title: string;
  description: string;
  color: string;
  examDate: string;
  learningMode: LearningMode;
  saving: boolean;
  onTitleChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onColorChange: (value: string) => void;
  onExamDateChange: (value: string) => void;
  onLearningModeChange: (value: LearningMode) => void;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function CourseFormCard({
  editing,
  title,
  description,
  color,
  examDate,
  learningMode,
  saving,
  onTitleChange,
  onDescriptionChange,
  onColorChange,
  onExamDateChange,
  onLearningModeChange,
  onCancel,
  onSubmit,
}: CourseFormCardProps) {
  const { t, locale } = useApp();

  return (
    <form
      onSubmit={onSubmit}
      className="rounded-2xl border border-border-subtle bg-bg-elevated p-5 space-y-4"
    >
      <div className="text-sm font-bold">
        {editing ? t("nbEditCourse") : t("createCourseBtn")}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <input
          required
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          placeholder={
            locale === "vi"
              ? "Tên môn học / notebook (VD: Hệ điều hành, Machine Learning)..."
              : "Notebook / course title (e.g. Machine Learning, OS)..."
          }
          className="rounded-xl border border-border-subtle bg-bg-primary px-3.5 py-2 text-sm outline-none focus:border-accent"
        />

        <input
          type="date"
          value={examDate}
          onChange={(e) => onExamDateChange(e.target.value)}
          className="rounded-xl border border-border-subtle bg-bg-primary px-3.5 py-2 text-sm outline-none focus:border-accent"
        />
      </div>

      {/* Dual Learning Mode Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {(["deep_mastery", "exam_cram"] as const).map((mode) => {
          const active = learningMode === mode;
          const isCram = mode === "exam_cram";
          return (
            <button
              key={mode}
              type="button"
              onClick={() => onLearningModeChange(mode)}
              aria-pressed={active}
              className="flex items-start gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer"
              style={{
                backgroundColor: active
                  ? isCram
                    ? "rgba(217, 119, 6, 0.12)"
                    : "var(--accent-soft)"
                  : "var(--bg-primary)",
                borderColor: active
                  ? isCram
                    ? "#d97706"
                    : "var(--accent)"
                  : "var(--border-subtle)",
              }}
            >
              {isCram ? (
                <Zap className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: "#d97706" }} />
              ) : (
                <Brain className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-text-primary">
                  {isCram ? t("learnModeCram") : t("learnModeDeep")}
                </div>
                <div className="text-[11px] text-text-secondary line-clamp-1">
                  {isCram ? t("learnModeCramDesc") : t("learnModeDeepDesc")}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <textarea
        rows={2}
        value={description}
        onChange={(e) => onDescriptionChange(e.target.value)}
        placeholder={
          locale === "vi"
            ? "Mục tiêu học tập / mô tả môn học (tùy chọn)..."
            : "Learning goals or description (optional)..."
        }
        className="w-full rounded-xl border border-border-subtle bg-bg-primary px-3.5 py-2 text-xs outline-none focus:border-accent"
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {COURSE_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onColorChange(c)}
              className="h-6 w-6 rounded-full cursor-pointer transition-transform"
              style={{
                backgroundColor: c,
                transform: color === c ? "scale(1.18)" : undefined,
                outline:
                  color === c ? "2px solid var(--text-primary)" : undefined,
                outlineOffset: "2px",
              }}
            />
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={onCancel}>
            {t("cancel")}
          </Button>
          <Button type="submit" variant="primary" size="sm" loading={saving}>
            {t("save")}
          </Button>
        </div>
      </div>
    </form>
  );
}
