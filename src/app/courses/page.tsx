"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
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
import type { LearningMode } from "@/contracts";
import { QuickCreateIntent } from "@/components/layout/QuickCreateIntent";
import { CardLimitSummary } from "@/components/shared/CardLimitSummary";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  PageHeader,
} from "@/components/ui";
import { useApp } from "@/components/providers/AppProvider";
import {
  COURSE_COLORS,
  CourseFormCard,
  createCourseApi,
  deleteCourseApi,
  listCoursesApi,
  updateCourseApi,
  type CourseListItem,
} from "@/features/courses";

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
  const { t, locale, defaultLearningMode } = useApp();
  const [courses, setCourses] = useState<CourseListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState(COURSE_COLORS[0]);
  const [examDate, setExamDate] = useState("");
  const [learningMode, setLearningMode] = useState<LearningMode>("deep_mastery");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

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
    setLearningMode(defaultLearningMode);
    setShowForm(true);
  };

  const openEditForm = (course: CourseListItem) => {
    setEditingId(course.id);
    setTitle(course.title);
    setDescription(course.description || "");
    setColor(course.color || COURSE_COLORS[0]);
    setExamDate(course.examDate || "");
    setLearningMode(course.learningMode || "deep_mastery");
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
          learningMode,
        });
      } else {
        await createCourseApi({
          title: title.trim(),
          description: description.trim(),
          color,
          examDate: examDate || null,
          learningMode,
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

  const confirmDelete = async () => {
    if (!pendingDeleteId) return;
    const id = pendingDeleteId;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await deleteCourseApi(id);
      setCourses((prev) => prev.filter((c) => c.id !== id));
      setPendingDeleteId(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to delete course"
      );
    } finally {
      setDeleting(false);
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
    <>
      <QuickCreateIntent action="new" onCreate={openCreateForm} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 sm:px-8 space-y-6">
        <PageHeader
          icon={FolderKanban}
          title={t("coursesPageTitle")}
          count={courses.length}
          subtitle={t("coursesPageSubtitle")}
          actions={
            <>
              {courses.length > 0 && (
                <div className="flex items-center gap-2 rounded-xl border border-border-subtle bg-bg-elevated px-3 py-1.5 text-xs">
                  <Search className="h-3.5 w-3.5 text-text-muted" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t("nbSearchNotebooks")}
                    className="w-40 sm:w-52 bg-transparent outline-none"
                  />
                </div>
              )}

              <Button variant="primary" size="sm" onClick={openCreateForm}>
                <Plus className="h-4 w-4" />
                <span>{t("createCourseBtn")}</span>
              </Button>
            </>
          }
        />

        {errorMsg && (
          <div className="rounded-xl bg-danger-soft px-4 py-2.5 text-xs text-danger">
            {errorMsg}
          </div>
        )}

        {showForm && (
          <CourseFormCard
            editing={Boolean(editingId)}
            title={title}
            description={description}
            color={color}
            examDate={examDate}
            learningMode={learningMode}
            saving={saving}
            onTitleChange={setTitle}
            onDescriptionChange={setDescription}
            onColorChange={setColor}
            onExamDateChange={setExamDate}
            onLearningModeChange={setLearningMode}
            onCancel={() => {
              setShowForm(false);
              setEditingId(null);
            }}
            onSubmit={handleSubmit}
          />
        )}

        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-text-muted" />
          </div>
        ) : courses.length > 0 && filtered.length === 0 ? (
          <EmptyState
            icon={Search}
            title={t("coursesNoMatches")}
            description={t("coursesTryAnotherQuery")}
            action={<Button onClick={() => setQuery("")}>{t("coursesClearSearch")}</Button>}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            title={t("coursesEmptyTitle")}
            description={t("coursesEmptyDesc")}
            action={
              <Button variant="primary" size="sm" onClick={openCreateForm}>
                <Plus className="h-4 w-4" />
                <span>{t("createCourseBtn")}</span>
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((course) => {
              const daysLeft = computeDaysUntil(course.examDate);
              return (
                <div
                  key={course.id}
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
                        onClick={() => openEditForm(course)}
                        className="p-1 opacity-60 hover:opacity-100 cursor-pointer"
                        title={t("nbEditCourse")}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteId(course.id)}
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
            })}
          </div>
        )}
      </main>

      <ConfirmDialog
        open={pendingDeleteId !== null}
        title={
          locale === "vi"
            ? "Xóa môn học / notebook này?"
            : "Delete this course notebook?"
        }
        description={
          locale === "vi"
            ? "Tài liệu gốc trong thư viện sẽ không bị xóa."
            : "Original documents in your library will not be deleted."
        }
        confirmLabel={t("delete")}
        cancelLabel={t("cancel")}
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setPendingDeleteId(null)}
      />
    </>
  );
}
