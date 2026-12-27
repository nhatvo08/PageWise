"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { FolderKanban, Plus, Search } from "lucide-react";
import type { LearningMode } from "@/contracts";
import { QuickCreateIntent } from "@/components/layout/QuickCreateIntent";
import { Button, ConfirmDialog, PageHeader } from "@/components/ui";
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
import { CoursesCatalogBody } from "./pageParts";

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

        <CoursesCatalogBody
          loading={loading}
          totalCount={courses.length}
          filtered={filtered}
          locale={locale}
          t={t}
          onClearQuery={() => setQuery("")}
          onOpenCreateForm={openCreateForm}
          onEdit={openEditForm}
          onDelete={setPendingDeleteId}
        />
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
