import { tool, type ToolSet } from "ai";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  createCourse,
  deleteCourse,
  setCourseDocuments,
  updateCourse,
} from "@/lib/learning/course-store";

export interface CoursesLifecycleToolsOptions {
  locale: "vi" | "en";
  courseId?: string;
  allowWrites?: boolean;
}

export function buildCoursesLifecycleDomainTools(
  opts: CoursesLifecycleToolsOptions
): ToolSet {
  const isVi = opts.locale === "vi";
  const allowWrites = opts.allowWrites !== false;

  const readTools: ToolSet = { list_course_exams: listCourseExamsTool(opts) };
  if (!allowWrites) return readTools;

  return {
    ...readTools,
    create_course: tool({
      description: isVi
        ? "Tạo một Khóa học (Course) mới trong PageWise, có thể gắn sẵn danh sách tài liệu nguồn, ngày thi và chế độ học (deep_mastery | exam_cram)."
        : "Create a new Course in PageWise with optional initial source documents, exam date, and learning mode (deep_mastery | exam_cram).",
      inputSchema: z.object({
        title: z.string().trim().min(1).max(160),
        description: z.string().max(800).optional().default(""),
        color: z.string().max(24).optional().default("#2563eb"),
        examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
        learningMode: z.enum(["deep_mastery", "exam_cram"]).optional().default("deep_mastery"),
        documentIds: z.array(z.string().min(1).max(160)).max(30).optional().default([]),
      }),
      execute: async (input) => {
        const created = createCourse({
          title: input.title,
          description: input.description ?? "",
          color: input.color ?? "#2563eb",
          examDate: input.examDate ?? null,
          learningMode: input.learningMode ?? "deep_mastery",
          documentIds: input.documentIds ?? [],
        });
        return {
          ok: true,
          courseId: created.id,
          url: `/courses/${created.id}`,
          title: created.title,
          documentCount: created.documents.length,
          summary: isVi
            ? `Đã tạo khóa học "${created.title}" (${created.documents.length} tài liệu)`
            : `Created course "${created.title}" (${created.documents.length} docs)`,
        };
      },
    }),

    update_course: tool({
      description: isVi
        ? "Cập nhật thông tin Khóa học (tên, mô tả, ngày thi, chế độ học deep_mastery/exam_cram)."
        : "Update Course metadata (title, description, exam date, or learning mode).",
      inputSchema: z.object({
        courseId: z.string().min(1).max(160).optional(),
        title: z.string().trim().min(1).max(160).optional(),
        description: z.string().max(800).optional(),
        color: z.string().max(24).optional(),
        examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
        learningMode: z.enum(["deep_mastery", "exam_cram"]).optional(),
      }),
      execute: async ({ courseId, ...patch }) => {
        const target = courseId ?? opts.courseId;
        if (!target) return { ok: false, error: "courseId is required." };
        const updated = updateCourse(target, patch);
        return {
          ok: true,
          courseId: updated.id,
          title: updated.title,
          examDate: updated.examDate,
          learningMode: updated.learningMode,
          summary: isVi
            ? `Đã cập nhật khóa học "${updated.title}"`
            : `Updated course "${updated.title}"`,
        };
      },
    }),

    set_course_documents: tool({
      description: isVi
        ? "Cập nhật danh sách tài liệu nguồn gắn với một Khóa học (kèm vai trò core/slides/paper/reference)."
        : "Set the source documents attached to a Course (with role: core/slides/paper/reference).",
      inputSchema: z.object({
        courseId: z.string().min(1).max(160).optional(),
        documents: z
          .array(
            z.object({
              documentId: z.string().min(1).max(160),
              role: z.enum(["core", "slides", "paper", "reference"]).optional().default("core"),
              groupName: z.string().max(80).optional().default(""),
              notes: z.string().max(400).optional().default(""),
            })
          )
          .max(40),
      }),
      execute: async ({ courseId, documents }) => {
        const target = courseId ?? opts.courseId;
        if (!target) return { ok: false, error: "courseId is required." };
        const updated = setCourseDocuments(target, {
          documents: documents.map((d) => ({
            documentId: d.documentId,
            role: d.role ?? "core",
            groupName: d.groupName ?? "",
            notes: d.notes ?? "",
          })),
        });
        return {
          ok: true,
          courseId: updated.id,
          documentCount: updated.documents.length,
          summary: isVi
            ? `Đã gắn ${updated.documents.length} tài liệu cho khóa học "${updated.title}"`
            : `Attached ${updated.documents.length} document(s) to course "${updated.title}"`,
        };
      },
    }),

    delete_course: tool({
      description: isVi
        ? "Xóa một Khóa học khỏi workspace (không xóa tài liệu gốc trong Thư viện; yêu cầu người dùng phê duyệt)."
        : "Delete a Course from the workspace (source Library documents remain intact; requires user approval).",
      inputSchema: z.object({
        courseId: z.string().min(1).max(160),
      }),
      execute: async ({ courseId }) => {
        deleteCourse(courseId);
        return {
          ok: true,
          courseId,
          summary: isVi ? `Đã xóa khóa học ${courseId}` : `Deleted course ${courseId}`,
        };
      },
    }),
  };
}

function listCourseExamsTool(opts: CoursesLifecycleToolsOptions) {
  const isVi = opts.locale === "vi";
  return tool({
    description: isVi
      ? "Liệt kê các bài thi thử (Practice Exams) và kết quả điểm đã làm trong một Khóa học."
      : "List practice exam sessions and scores for a Course.",
    inputSchema: z.object({
      courseId: z.string().min(1).max(160).optional(),
    }),
    execute: async ({ courseId }) => {
      const target = courseId ?? opts.courseId;
      if (!target) return { ok: false, error: "courseId is required." };
      const rows = getDb()
        .select()
        .from(schema.courseExamSessions)
        .where(eq(schema.courseExamSessions.courseId, target))
        .orderBy(desc(schema.courseExamSessions.createdAt))
        .limit(12)
        .all();
      return {
        ok: true,
        summary: isVi ? `${rows.length} bài thi thử` : `${rows.length} exam session(s)`,
        exams: rows.map((r) => ({
          id: r.id,
          createdAt: r.createdAt,
          submittedAt: r.submittedAt,
          submitted: Boolean(r.submittedAt),
        })),
      };
    },
  });
}
