"use client";

import Link from "next/link";
import { ArrowUpRight, Calendar, CheckCircle2, Pin, Plus } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { formatRelativeDate } from "@/lib/utils";
import type {
  DashboardCourseItem,
  DashboardWeakSpot,
  RecentNoteItem,
  WeakSpotReason,
} from "../schemas";

interface FocusRailProps {
  weakSpots: DashboardWeakSpot[];
  courses: DashboardCourseItem[];
  recentNotes: RecentNoteItem[];
  todayKey: string;
}

function computeDaysUntil(
  dateStr: string | null,
  todayKey: string
): number | null {
  if (!dateStr) return null;
  const [ty, tm, td] = todayKey.split("-").map(Number);
  const [ey, em, ed] = dateStr.split("-").map(Number);
  if (!ty || !ey) return null;
  const todayUtc = Date.UTC(ty, (tm || 1) - 1, td || 1);
  const examUtc = Date.UTC(ey, (em || 1) - 1, ed || 1);
  return Math.round((examUtc - todayUtc) / 86_400_000);
}

export function FocusRail({
  weakSpots,
  courses,
  recentNotes,
  todayKey,
}: FocusRailProps) {
  const { t, locale } = useApp();

  const reasonLabel = (reason: WeakSpotReason) => {
    if (reason === "quiz") return t("dashWeakReasonQuiz");
    if (reason === "feynman") return t("dashWeakReasonFeynman");
    return t("dashWeakReasonFlashcards");
  };

  return (
    <div className="space-y-8 lg:pt-1">
      {/* 1. Focus & Weak Spots */}
      <section className="space-y-3.5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-[15.5px] font-semibold tracking-tight text-text-primary">
            {t("dashWeakSpotsTitle")}
          </h2>
          <Link
            href="/flashcards"
            className="text-xs text-text-secondary hover:text-accent transition-colors"
          >
            {t("dashQuickReview")} →
          </Link>
        </div>

        {weakSpots.length === 0 ? (
          <div className="flex items-start gap-2.5 rounded-lg border border-border-subtle/80 bg-bg-elevated/60 px-3.5 py-3 text-[12.5px] text-text-secondary leading-relaxed">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-success" />
            <span>{t("dashWeakSpotsEmpty")}</span>
          </div>
        ) : (
          <div className="space-y-3.5">
            {weakSpots.map((spot) => (
              <div
                key={`${spot.documentId}-${spot.unitIndex}`}
                className="space-y-1 pb-3 border-b border-border-subtle/70 last:border-b-0 last:pb-0"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[13px] font-medium text-text-primary truncate">
                    {spot.documentTitle}
                  </span>
                  <span className="text-[11px] font-semibold text-danger tabular-nums shrink-0">
                    {spot.masteryScore}%
                  </span>
                </div>
                <p className="text-[12px] text-text-secondary leading-relaxed line-clamp-2">
                  {spot.unitLabel} · {spot.topicPreview || reasonLabel(spot.reason)}
                </p>
                <Link
                  href={`/reader/${spot.documentId}?unit=${spot.unitIndex}&tab=coach`}
                  className="inline-block text-[12px] font-medium text-accent hover:text-accent-hover transition-colors"
                >
                  {t("dashWeakReviewCta")} →
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. Courses & Upcoming Exams */}
      <section className="space-y-3.5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-[15.5px] font-semibold tracking-tight text-text-primary">
            {t("dashCoursesTitle")}
          </h2>
          <Link
            href="/courses"
            className="text-xs text-text-secondary hover:text-accent transition-colors"
          >
            {t("dashCoursesViewAll")} →
          </Link>
        </div>

        {courses.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border-strong px-3.5 py-3 space-y-1.5 text-[12.5px] text-text-secondary">
            <p>{t("dashCoursesEmpty")}</p>
            <Link
              href="/courses?new=1"
              className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:text-accent-hover"
            >
              <span>{t("dashCoursesCreateCta")}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {courses.map((course) => {
              const daysLeft = computeDaysUntil(course.examDate, todayKey);
              return (
                <Link
                  key={course.id}
                  href={`/courses/${course.id}`}
                  className="group block rounded-lg border border-border-subtle/80 bg-bg-elevated/60 p-3 space-y-2 hover:border-border-strong hover:bg-bg-hover/35 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: course.color }}
                      />
                      <span className="text-[13px] font-medium text-text-primary truncate group-hover:text-accent transition-colors">
                        {course.title}
                      </span>
                    </div>
                    {daysLeft !== null && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-text-muted tabular-nums shrink-0">
                        <Calendar className="h-3 w-3" />
                        {daysLeft === 0
                          ? t("dashExamToday")
                          : daysLeft > 0
                            ? `${daysLeft}d`
                            : t("dashExamPast")}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2.5">
                    <div className="h-1 flex-1 rounded-full bg-bg-secondary overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${course.avgReadingProgress}%`,
                          backgroundColor: course.color,
                        }}
                      />
                    </div>
                    <span className="text-[11px] text-text-muted tabular-nums shrink-0">
                      {course.documentCount} {t("dashSourcesShort")} ·{" "}
                      {course.avgReadingProgress}%
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Recent Notes (clean River-style list with + Add note pill) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[15.5px] font-semibold tracking-tight text-text-primary">
            {t("dashNotesTitle")}
          </h2>
          <Link
            href="/notes?new=1"
            className="inline-flex items-center gap-1 rounded-md bg-accent px-2.5 py-1 text-[11.5px] font-semibold text-accent-foreground hover:bg-accent-hover transition-colors"
          >
            <Plus className="h-3 w-3 stroke-[2.5]" />
            <span>{locale === "vi" ? "Tạo ghi chú" : "Add note"}</span>
          </Link>
        </div>

        {recentNotes.length === 0 ? (
          <p className="text-[12.5px] text-text-secondary">
            {t("dashNotesEmpty")}
          </p>
        ) : (
          <ul className="divide-y divide-border-subtle/70">
            {recentNotes.map((note) => (
              <li key={note.id}>
                <Link
                  href={`/notes?noteId=${encodeURIComponent(note.id)}`}
                  className="group flex items-center justify-between gap-3 py-2.5 -mx-2 px-2 rounded-lg hover:bg-bg-hover/35 transition-colors min-w-0"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    {note.isPinned && (
                      <Pin className="h-3 w-3 shrink-0 text-accent" />
                    )}
                    <span className="text-[13px] font-medium text-text-primary truncate group-hover:text-accent transition-colors">
                      {note.title.trim() || t("dashUntitledNote")}
                    </span>
                  </div>
                  <span className="text-[11px] text-text-muted shrink-0 tabular-nums whitespace-nowrap">
                    {formatRelativeDate(note.updatedAt, locale)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
