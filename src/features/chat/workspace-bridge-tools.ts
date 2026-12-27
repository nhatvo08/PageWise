import { tool, type ToolSet } from "ai";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { buildWorkspaceCourseStudioTools } from "./workspace-course-studio-tools";
import { buildWorkspaceProposalTools } from "./workspace-proposal-tools";
import { buildWorkspaceLibraryTools } from "./workspace-bridge-toolsHelpers";

export interface BuildWorkspaceBridgeToolsOptions {
  locale: "vi" | "en";
  providerId?: string;
  currentDocumentId?: string;
  allowLibrary?: boolean;
  allowCourses?: boolean;
  allowWrites?: boolean;
  allowStudioUiControl?: boolean;
}

function buildStudioUiControlTools(isVi: boolean): ToolSet {
  return {
    open_studio_tab: tool({
      description: isVi
        ? "Chuyển trực tiếp sang một tab trong thanh Studio bên phải của trình đọc (notes, flashcards, quiz, mindmap, coach) khi người dùng yêu cầu mở."
        : "Switch directly to a Studio tab in the reader (notes, flashcards, quiz, mindmap, coach) when requested.",
      inputSchema: z.object({
        tab: z.enum(["notes", "flashcards", "quiz", "mindmap", "coach"]),
        reason: z.string().max(160).optional(),
      }),
      execute: async ({ tab, reason }) => ({
        ok: true,
        summary: isVi ? `Đã mở tab Studio: ${tab}` : `Opened Studio tab: ${tab}`,
        __pwUiAction: {
          kind: "open_studio_tab" as const,
          tab,
          reason,
        },
      }),
    }),

    open_note_in_studio: tool({
      description: isVi
        ? "Mở trực tiếp một ghi chú cụ thể ngay trong tab Ghi chú của Studio theo noteId."
        : "Open a specific saved note directly inside the Reader Studio Notes tab by noteId.",
      inputSchema: z.object({
        noteId: z.string().min(1).max(160),
      }),
      execute: async ({ noteId }) => {
        const note = getDb()
          .select({ id: schema.notes.id, title: schema.notes.title })
          .from(schema.notes)
          .where(eq(schema.notes.id, noteId))
          .get();
        if (!note) {
          return {
            ok: false,
            error: isVi ? "Không tìm thấy ghi chú." : "Note not found.",
          };
        }
        return {
          ok: true,
          summary: isVi
            ? `Đã mở ghi chú "${note.title || note.id}" trong Studio`
            : `Opened note "${note.title || note.id}" in Studio`,
          __pwUiAction: {
            kind: "open_note" as const,
            noteId: note.id,
            title: note.title || undefined,
          },
        };
      },
    }),

    launch_remedial_quiz: tool({
      description: isVi
        ? "Mở tab Quiz và tự động khởi chạy bài kiểm tra củng cố kiến thức cho một trang/mục (hoặc điểm yếu hiện tại)."
        : "Open the Quiz tab and launch a remedial quiz for a unit or current weak spots.",
      inputSchema: z.object({
        unitIndex: z.number().int().min(1).optional(),
        remedial: z.boolean().optional().default(true),
      }),
      execute: async ({ unitIndex, remedial }) => ({
        ok: true,
        summary: isVi
          ? `Đã mở bài kiểm tra${unitIndex ? ` cho Trang/Mục ${unitIndex}` : ""}`
          : `Launched quiz${unitIndex ? ` for unit ${unitIndex}` : ""}`,
        __pwUiAction: {
          kind: "launch_quiz" as const,
          unitIndex,
          remedial: remedial ?? true,
        },
      }),
    }),

    start_flashcard_review: tool({
      description: isVi
        ? "Mở tab Flashcards và bắt đầu ngay phiên ôn tập các thẻ đến hạn."
        : "Open the Flashcards tab and immediately start a due-card review session.",
      inputSchema: z.object({}),
      execute: async () => ({
        ok: true,
        summary: isVi
          ? "Đã mở phiên ôn tập Flashcards"
          : "Started Flashcard review session",
        __pwUiAction: {
          kind: "start_flashcard_review" as const,
        },
      }),
    }),
  };
}

function buildInspectCourseTool(isVi: boolean) {
  return tool({
    description: isVi
      ? "Xem chi tiết một Khóa học (Course): ngày thi, danh sách tài liệu nguồn và các mục Course Studio đã tạo."
      : "Inspect a Course in detail: exam date, source documents, and saved Course Studio items.",
    inputSchema: z.object({
      courseId: z.string().min(1).max(160).optional(),
    }),
    execute: async ({ courseId }) => {
      const db = getDb();
      if (!courseId) {
        const all = db
          .select({
            id: schema.courses.id,
            title: schema.courses.title,
            examDate: schema.courses.examDate,
          })
          .from(schema.courses)
          .orderBy(desc(schema.courses.updatedAt))
          .limit(8)
          .all();
        return {
          ok: true,
          summary: isVi
            ? `${all.length} khóa học hiện có`
            : `${all.length} course(s) available`,
          courses: all,
        };
      }
      const course = db
        .select()
        .from(schema.courses)
        .where(eq(schema.courses.id, courseId))
        .get();
      if (!course) {
        return {
          ok: false,
          error: isVi ? "Không tìm thấy khóa học." : "Course not found.",
        };
      }
      const docs = db
        .select({
          documentId: schema.courseDocuments.documentId,
          role: schema.courseDocuments.role,
          title: schema.documents.title,
        })
        .from(schema.courseDocuments)
        .innerJoin(
          schema.documents,
          eq(schema.courseDocuments.documentId, schema.documents.id)
        )
        .where(eq(schema.courseDocuments.courseId, course.id))
        .all();

      const studioItems = db
        .select({
          id: schema.courseStudioItems.id,
          kind: schema.courseStudioItems.kind,
          title: schema.courseStudioItems.title,
          isPinned: schema.courseStudioItems.isPinned,
        })
        .from(schema.courseStudioItems)
        .where(eq(schema.courseStudioItems.courseId, course.id))
        .orderBy(desc(schema.courseStudioItems.updatedAt))
        .limit(15)
        .all();

      return {
        ok: true,
        summary: isVi
          ? `Khóa học "${course.title}" (${docs.length} tài liệu, ${studioItems.length} mục Studio)`
          : `Course "${course.title}" (${docs.length} docs, ${studioItems.length} Studio items)`,
        course: {
          id: course.id,
          title: course.title,
          description: course.description,
          examDate: course.examDate,
        },
        documents: docs,
        studioItems,
      };
    },
  });
}

export function buildWorkspaceBridgeTools(
  opts: BuildWorkspaceBridgeToolsOptions
): ToolSet {
  const {
    locale,
    providerId,
    currentDocumentId,
    allowLibrary = true,
    allowCourses = true,
    allowWrites = true,
    allowStudioUiControl = false,
  } = opts;
  const isVi = locale === "vi";
  const tools: ToolSet = {};

  if (allowStudioUiControl) {
    Object.assign(tools, buildStudioUiControlTools(isVi));
  }

  if (allowLibrary) {
    Object.assign(
      tools,
      buildWorkspaceLibraryTools({ isVi, providerId, currentDocumentId })
    );
  }

  if (allowCourses) {
    tools.inspect_course_details = buildInspectCourseTool(isVi);
    Object.assign(tools, buildWorkspaceCourseStudioTools(isVi));
  }

  if (allowWrites) {
    Object.assign(
      tools,
      buildWorkspaceProposalTools({ isVi, currentDocumentId, allowCourses })
    );
  }

  return tools;
}
