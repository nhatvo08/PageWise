"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertCircle, ArrowLeft, Loader2 } from "lucide-react";
import { TopNav } from "@/components/layout/TopNav";
import {
  CourseNotebookWorkspace,
  getCourseDetailApi,
  type CourseDetail,
} from "@/features/courses";

export default function CourseDetailPage() {
  const params = useParams<{ id: string }>();
  const courseId = params?.id || "";

  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!courseId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    getCourseDetailApi(courseId)
      .then((res) => {
        if (!cancelled) setCourse(res.course);
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error ? err.message : "Failed to load course"
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [courseId]);

  return (
    <div className="h-screen flex flex-col overflow-hidden">
      <TopNav />
      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : errorMsg || !course ? (
        <main className="mx-auto w-full max-w-xl px-4 py-12">
          <div
            className="rounded-2xl border p-6 text-center space-y-3 text-xs"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--danger)",
              color: "var(--danger)",
            }}
          >
            <AlertCircle className="mx-auto h-6 w-6" />
            <p>{errorMsg || "Course not found"}</p>
            <Link
              href="/courses"
              className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 font-semibold"
              style={{
                color: "var(--text-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back</span>
            </Link>
          </div>
        </main>
      ) : (
        <CourseNotebookWorkspace key={course.id} initialCourse={course} />
      )}
    </div>
  );
}
