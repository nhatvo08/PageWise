"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  FolderKanban,
  Pin,
  StickyNote,
} from "lucide-react";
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

function computeDaysUntil(dateStr: string | null, todayKey: string): number | null {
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
    <div className="space-y-5">
      {/* 1. Weak Spots */}
      <section
        className="rounded-2xl border p-5 space-y-3.5"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            <h2 className="text-sm font-semibold tracking-tight">
              {t("dashWeakSpotsTitle")}
            </h2>
          </div>
          {weakSpots.length > 0 && (
            <span
              className="rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums"
              style={{
                backgroundColor: "var(--danger-soft)",
                color: "var(--danger)",
              }}
            >
              {weakSpots.length}
            </span>
          )}
        </div>

        {weakSpots.length === 0 ? (
          <div
            className="flex items-start gap-2 rounded-xl px-3 py-2.5 text-xs"
            style={{
              backgroundColor: "var(--bg-primary)",
              color: "var(--text-secondary)",
            }}
          >
            <CheckCircle2
              className="h-4 w-4 shrink-0 mt-0.5"
              style={{ color: "var(--accent)" }}
            />
            <span>{t("dashWeakSpotsEmpty")}</span>
          </div>
        ) : (
          <div className="space-y-2">
            {weakSpots.map((spot) => (
              <Link
                key={`${spot.documentId}-${spot.unitIndex}`}
                href={`/reader/${spot.documentId}?unit=${spot.unitIndex}&tab=coach`}
                className="group flex items-start justify-between gap-3 rounded-xl border p-3 transition-colors hover:opacity-95"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-semibold truncate group-hover:underline">
                    {spot.documentTitle}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span style={{ color: "var(--text-secondary)" }}>
                      {spot.unitLabel}
                    </span>
                    <span
                      className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                      style={{
                        backgroundColor: "var(--bg-secondary)",
                        color: "var(--text-muted)",
                      }}
                    >
                      {reasonLabel(spot.reason)}
                    </span>
                  </div>
                  {spot.topicPreview && (
                    <p
                      className="text-[11px] line-clamp-1"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {spot.topicPreview}
                    </p>
                  )}
                </div>

                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span
                    className="rounded-lg px-2 py-0.5 text-xs font-bold tabular-nums"
                    style={{
                      backgroundColor: "var(--danger-soft)",
                      color: "var(--danger)",
                    }}
                  >
                    {spot.masteryScore}%
                  </span>
                  <span
                    className="text-[10px] font-medium inline-flex items-center gap-0.5"
                    style={{ color: "var(--accent)" }}
                  >
                    {t("dashWeakReviewCta")}
                    <ArrowRight className="h-2.5 w-2.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* 2. Courses & Upcoming Exams */}
      <section
        className="rounded-2xl border p-5 space-y-3.5"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FolderKanban
              className="h-4 w-4"
              style={{ color: "var(--accent)" }}
            />
            <h2 className="text-sm font-semibold tracking-tight">
              {t("dashCoursesTitle")}
            </h2>
          </div>
          <Link
            href="/courses"
            className="text-xs font-medium hover:underline"
            style={{ color: "var(--accent)" }}
          >
            {t("dashCoursesViewAll")} →
          </Link>
        </div>

        {courses.length === 0 ? (
          <div
            className="rounded-xl px-3.5 py-3 text-xs space-y-2"
            style={{
              backgroundColor: "var(--bg-primary)",
              color: "var(--text-secondary)",
            }}
          >
            <p>{t("dashCoursesEmpty")}</p>
            <Link
              href="/courses"
              className="inline-flex items-center gap-1 font-semibold hover:underline"
              style={{ color: "var(--accent)" }}
            >
              {t("dashCoursesCreateCta")} →
            </Link>
          </div>
        ) : (
          <div className="space-y-2.5">
            {courses.map((course) => {
              const daysLeft = computeDaysUntil(course.examDate, todayKey);
              return (
                <Link
                  key={course.id}
                  href={`/courses/${course.id}`}
                  className="group block rounded-xl border p-3 space-y-2 transition-colors hover:opacity-95"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: course.color }}
                      />
                      <span className="text-xs font-semibold truncate group-hover:underline">
                        {course.title}
                      </span>
                    </div>

                    {daysLeft !== null && (
                      <span
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold shrink-0 tabular-nums"
                        style={{
                          backgroundColor:
                            daysLeft >= 0 && daysLeft <= 7
                              ? "rgba(217, 119, 6, 0.14)"
                              : "var(--accent-soft)",
                          color:
                            daysLeft >= 0 && daysLeft <= 7
                              ? "#d97706"
                              : "var(--accent)",
                        }}
                      >
                        <Calendar className="h-2.5 w-2.5" />
                        {daysLeft === 0
                          ? t("dashExamToday")
                          : daysLeft > 0
                            ? `${t("dashExamDaysLeft")} ${daysLeft}${
                                locale === "vi" ? " ngày" : "d"
                              }`
                            : t("dashExamPast")}
                      </span>
                    )}
                  </div>

                  <div
                    className="h-1.5 w-full rounded-full overflow-hidden"
                    style={{ backgroundColor: "var(--bg-secondary)" }}
                  >
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${course.avgReadingProgress}%`,
                        backgroundColor: course.color,
                      }}
                    />
                  </div>

                  <div
                    className="flex items-center justify-between text-[11px] tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <span>
                      {course.documentCount}{" "}
                      {locale === "en" && course.documentCount === 1
                        ? "source"
                        : t("dashSourcesShort")}{" "}
                      · {course.avgReadingProgress}%
                    </span>
                    {course.dueFlashcardsCount > 0 && (
                      <span style={{ color: "var(--accent)" }}>
                        {course.dueFlashcardsCount} {t("dashDueShort")}
                      </span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Recent & Pinned Notes */}
      <section
        className="rounded-2xl border p-5 space-y-3.5"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <StickyNote
              className="h-4 w-4"
              style={{ color: "var(--accent)" }}
            />
            <h2 className="text-sm font-semibold tracking-tight">
              {t("dashNotesTitle")}
            </h2>
          </div>
          <Link
            href="/notes"
            className="text-xs font-medium hover:underline"
            style={{ color: "var(--accent)" }}
          >
            {t("dashNotesViewAll")} →
          </Link>
        </div>

        {recentNotes.length === 0 ? (
          <p
            className="rounded-xl px-3.5 py-3 text-xs"
            style={{
              backgroundColor: "var(--bg-primary)",
              color: "var(--text-secondary)",
            }}
          >
            {t("dashNotesEmpty")}
          </p>
        ) : (
          <div className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
            {recentNotes.map((note) => (
              <Link
                key={note.id}
                href={`/notes?noteId=${encodeURIComponent(note.id)}`}
                className="group flex items-start justify-between gap-2.5 py-2.5 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {note.isPinned && (
                      <Pin
                        className="h-3 w-3 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                    )}
                    <p className="text-xs font-medium truncate group-hover:underline">
                      {note.title.trim() || t("dashUntitledNote")}
                    </p>
                  </div>
                  {note.documentTitle && (
                    <p
                      className="text-[11px] truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {note.documentTitle}
                    </p>
                  )}
                </div>
                <span
                  className="text-[11px] shrink-0 tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  {formatRelativeDate(note.updatedAt, locale)}
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
