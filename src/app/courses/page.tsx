"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Calendar,
  Edit3,
  FolderKanban,
  Layers,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { CardLimitSummary } from "@/components/shared/CardLimitSummary";
import { TopNav } from "@/components/layout/TopNav";
import { useApp } from "@/components/providers/AppProvider";
import {
  createCourseApi,
  deleteCourseApi,
  listCoursesApi,
  updateCourseApi,
  type CourseListItem,
} from "@/features/courses";

const COURSE_COLORS = [
  "#2563eb",
  "#7c3aed",
  "#059669",
  "#d97706",
  "#dc2626",
  "#0891b2",
];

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

export default function CoursesPage() {
  const { t, locale } = useApp();
  const [courses, setCourses] = useState<CourseListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState(COURSE_COLORS[0]);
  const [examDate, setExamDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadCourses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listCoursesApi();
      setCourses(res.courses || []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to load courses"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCourses();
  }, [loadCourses]);

  const openCreateForm = () => {
    setEditingId(null);
    setTitle("");
    setDescription("");
    setColor(COURSE_COLORS[0]);
    setExamDate("");
    setShowForm(true);
  };

  const openEditForm = (course: CourseListItem) => {
    setEditingId(course.id);
    setTitle(course.title);
    setDescription(course.description || "");
    setColor(course.color || COURSE_COLORS[0]);
    setExamDate(course.examDate || "");
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      if (editingId) {
        await updateCourseApi(editingId, {
          title: title.trim(),
          description: description.trim(),
          color,
          examDate: examDate || null,
        });
      } else {
        await createCourseApi({
          title: title.trim(),
          description: description.trim(),
          color,
          examDate: examDate || null,
          documentIds: [],
        });
      }
      setShowForm(false);
      setEditingId(null);
      await loadCourses();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save course"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setErrorMsg(null);
    try {
      await deleteCourseApi(id);
      setCourses((prev) => prev.filter((c) => c.id !== id));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to delete course"
      );
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return courses;
    return courses.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
    );
  }, [courses, query]);

  return (
    <div className="min-h-screen flex flex-col">
      <TopNav />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <FolderKanban
                className="h-6 w-6"
                style={{ color: "var(--accent)" }}
              />
              <span>{t("coursesPageTitle")}</span>
            </h1>
            <p className="mt-1 text-sm" style={{ color: "var(--text-secondary)" }}>
              {t("coursesPageSubtitle")}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {courses.length > 0 && (
              <div
                className="flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <Search className="h-3.5 w-3.5" style={{ color: "var(--text-muted)" }} />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t("nbSearchNotebooks")}
                  className="w-40 sm:w-52 bg-transparent outline-none"
                />
              </div>
            )}

            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              <Plus className="h-4 w-4" />
              <span>{t("createCourseBtn")}</span>
            </button>
          </div>
        </div>

        {errorMsg && (
          <div
            className="rounded-xl px-4 py-2.5 text-xs"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            {errorMsg}
          </div>
        )}

        {showForm && (
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl border p-5 space-y-4"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="text-sm font-bold">
              {editingId ? t("nbEditCourse") : t("createCourseBtn")}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  locale === "vi"
                    ? "Tên môn học / notebook (VD: Hệ điều hành, Machine Learning)..."
                    : "Notebook / course title (e.g. Machine Learning, OS)..."
                }
                className="rounded-xl border px-3.5 py-2 text-sm outline-none"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              />

              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="rounded-xl border px-3.5 py-2 text-sm outline-none"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </div>

            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                locale === "vi"
                  ? "Mục tiêu học tập / mô tả môn học (tùy chọn)..."
                  : "Learning goals or description (optional)..."
              }
              className="w-full rounded-xl border px-3.5 py-2 text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {COURSE_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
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
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setEditingId(null);
                  }}
                  className="rounded-xl border px-3.5 py-1.5 text-xs cursor-pointer"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  {t("cancel")}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-foreground)",
                  }}
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{t("save")}</span>
                </button>
              </div>
            </div>
          </form>
        )}

        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div
            className="rounded-2xl border py-16 px-6 text-center space-y-3"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <FolderKanban
              className="mx-auto h-10 w-10"
              style={{ color: "var(--text-muted)" }}
            />
            <p className="text-sm font-medium">{t("coursesEmptyTitle")}</p>
            <p
              className="text-xs max-w-md mx-auto"
              style={{ color: "var(--text-secondary)" }}
            >
              {t("coursesEmptyDesc")}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((course) => {
              const daysLeft = computeDaysUntil(course.examDate);
              return (
                <div
                  key={course.id}
                  className="group relative flex flex-col rounded-2xl border p-5 space-y-3 transition-shadow hover:shadow-md"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                    borderTop: `4px solid ${course.color}`,
                  }}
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
                        onClick={() => openEditForm(course)}
                        className="p-1 opacity-60 hover:opacity-100 cursor-pointer"
                        title={t("nbEditCourse")}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(course.id)}
                        className="p-1 opacity-60 hover:opacity-100 cursor-pointer"
                        style={{ color: "var(--danger)" }}
                        title={t("delete")}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {course.description && (
                    <p
                      className="text-xs line-clamp-2"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {course.description}
                    </p>
                  )}

                  <div
                    className="flex flex-wrap items-center gap-3 pt-1 text-xs"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <span className="inline-flex items-center gap-1">
                      <BookOpen className="h-3.5 w-3.5" />
                      {course.documentCount}{" "}
                      {locale === "vi" ? "nguồn" : "sources"}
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
                  </div>

                  <Link
                    href={`/courses/${course.id}`}
                    className="mt-auto inline-flex items-center justify-center rounded-xl py-2 text-xs font-semibold"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent)",
                    }}
                  >
                    {locale === "vi"
                      ? "Mở Notebook Môn học →"
                      : "Open Course Notebook →"}
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
