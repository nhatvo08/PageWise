"use client";

import Link from "next/link";
import {
  BookOpen,
  Brain,
  Calendar,
  Edit3,
  FolderKanban,
  Layers,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Zap,
} from "lucide-react";
import { CardLimitSummary } from "@/components/shared/CardLimitSummary";
import { Button, EmptyState } from "@/components/ui";
import type { CourseListItem } from "@/features/courses";
import type { Locale, TranslationKey } from "@/lib/i18n/translations";

function computeDaysUntil(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const target = new Date(`${dateStr}T00:00:00`).getTime();
  if (Number.isNaN(target)) return null;
  const today = new Date();
  const todayStart = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  ).getTime();
  return Math.ceil((target - todayStart) / 86_400_000);
}

function CourseCardItem({
  course,
  locale,
  t,
  onEdit,
  onDelete,
}: {
  course: CourseListItem;
  locale: Locale;
  t: (key: TranslationKey) => string;
  onEdit: (course: CourseListItem) => void;
  onDelete: (id: string) => void;
}) {
  const daysLeft = computeDaysUntil(course.examDate);
  return (
    <div
      className="group relative flex flex-col rounded-2xl border border-border-subtle bg-bg-elevated p-5 space-y-3 transition-shadow hover:shadow-md"
      style={{ borderTop: `4px solid ${course.color}` }}
    >
      <div className="flex items-start justify-between gap-2">
        <Link
          href={`/courses/${course.id}`}
          className="text-base font-bold hover:underline flex-1 min-w-0 truncate"
        >
          {course.title}
        </Link>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onEdit(course)}
            className="p-1 opacity-60 hover:opacity-100 cursor-pointer"
            title={t("nbEditCourse")}
          >
            <Edit3 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(course.id)}
            className="p-1 opacity-60 hover:opacity-100 cursor-pointer text-danger"
            title={t("delete")}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {course.description && (
        <p className="text-xs line-clamp-2 text-text-secondary">
          {course.description}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-text-secondary">
        <span
          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium"
          style={{
            backgroundColor:
              course.learningMode === "exam_cram"
                ? "rgba(217, 119, 6, 0.12)"
                : "var(--accent-soft)",
            color:
              course.learningMode === "exam_cram"
                ? "#d97706"
                : "var(--accent)",
          }}
        >
          {course.learningMode === "exam_cram" ? (
            <Zap className="h-3 w-3" />
          ) : (
            <Brain className="h-3 w-3" />
          )}
          {course.learningMode === "exam_cram"
            ? t("learnModeCram")
            : t("learnModeDeep")}
        </span>
        <span className="inline-flex items-center gap-1">
          <BookOpen className="h-3.5 w-3.5" />
          {course.documentCount} {locale === "vi" ? "nguồn" : "sources"}
        </span>
        <span className="inline-flex items-center gap-1">
          <Sparkles className="h-3.5 w-3.5" />
          {course.studioCount ?? 0} {t("nbStudioCount")}
        </span>
        <span className="inline-flex items-center gap-1">
          <Layers className="h-3.5 w-3.5" />
          {course.dueFlashcardsCount} {t("dueCount")}
        </span>
        <CardLimitSummary limits={course.cardLimits} />
        {daysLeft !== null && (
          <span
            className="inline-flex items-center gap-1 font-medium"
            style={{
              color: daysLeft <= 7 ? "#d97706" : "var(--accent)",
            }}
          >
            <Calendar className="h-3.5 w-3.5" />
            {daysLeft >= 0
              ? locale === "vi"
                ? `Còn ${daysLeft} ngày`
                : `${daysLeft}d left`
              : locale === "vi"
                ? "Đã qua ngày thi"
                : "Past exam"}
          </span>
        )}
      </div>

      <div className="space-y-1 pt-1">
        <div className="h-1.5 w-full rounded-full overflow-hidden bg-bg-secondary">
          <div
            className="h-full rounded-full"
            style={{
              width: `${course.avgReadingProgress}%`,
              backgroundColor: course.color,
            }}
          />
        </div>
      </div>

      <Link
        href={`/courses/${course.id}`}
        className="mt-auto inline-flex items-center justify-center rounded-xl bg-accent-soft py-2 text-xs font-semibold text-accent hover:brightness-95 transition-all"
      >
        {locale === "vi"
          ? "Mở Notebook Môn học →"
          : "Open Course Notebook →"}
      </Link>
    </div>
  );
}

export function CoursesCatalogBody({
  loading,
  totalCount,
  filtered,
  locale,
  t,
  onClearQuery,
  onOpenCreateForm,
  onEdit,
  onDelete,
}: {
  loading: boolean;
  totalCount: number;
  filtered: CourseListItem[];
  locale: Locale;
  t: (key: TranslationKey) => string;
  onClearQuery: () => void;
  onOpenCreateForm: () => void;
  onEdit: (course: CourseListItem) => void;
  onDelete: (id: string) => void;
}) {
  if (loading) {
    return (
      <div className="py-16 flex justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-text-muted" />
      </div>
    );
  }
  if (totalCount > 0 && filtered.length === 0) {
    return (
      <EmptyState
        icon={Search}
        title={t("coursesNoMatches")}
        description={t("coursesTryAnotherQuery")}
        action={<Button onClick={onClearQuery}>{t("coursesClearSearch")}</Button>}
      />
    );
  }
  if (filtered.length === 0) {
    return (
      <EmptyState
        icon={FolderKanban}
        title={t("coursesEmptyTitle")}
        description={t("coursesEmptyDesc")}
        action={
          <Button variant="primary" size="sm" onClick={onOpenCreateForm}>
            <Plus className="h-4 w-4" />
            <span>{t("createCourseBtn")}</span>
          </Button>
        }
      />
    );
  }
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {filtered.map((course) => (
        <CourseCardItem
          key={course.id}
          course={course}
          locale={locale}
          t={t}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
}
