import { tool, type ToolSet } from "ai";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";

export function buildWorkspaceProposalTools(opts: {
  isVi: boolean;
  currentDocumentId?: string;
  allowCourses: boolean;
}): ToolSet {
  const { isVi, currentDocumentId, allowCourses } = opts;

  const tools: ToolSet = {
    propose_update_highlight: tool({
      description: isVi
        ? "Đề xuất đổi màu hoặc cập nhật ghi chú trên một highlight hiện có (cần highlightId)."
        : "Propose updating the color or note of an existing highlight (requires highlightId).",
      inputSchema: z.object({
        highlightId: z.string().min(1).max(160),
        color: z.enum(["yellow", "green", "blue", "pink", "purple"]).optional(),
        note: z.string().max(500).optional(),
      }),
      execute: async ({ highlightId, color, note }) => {
        const hl = getDb()
          .select({
            id: schema.highlights.id,
            selectedText: schema.highlights.selectedText,
          })
          .from(schema.highlights)
          .where(eq(schema.highlights.id, highlightId))
          .get();
        if (!hl) {
          return {
            ok: false,
            error: isVi ? "Không tìm thấy highlight." : "Highlight not found.",
          };
        }
        return {
          ok: true,
          summary: isVi
            ? "Đã soạn đề xuất sửa highlight"
            : "Drafted highlight update proposal",
          __pwActionCard: {
            kind: "update_highlight" as const,
            highlightId: hl.id,
            quotePreview: hl.selectedText.slice(0, 140),
            color,
            note,
          },
        };
      },
    }),

    propose_delete_highlight: tool({
      description: isVi
        ? "Đề xuất xóa một highlight theo highlightId (luôn hỏi người dùng xác nhận)."
        : "Propose deleting a highlight by highlightId (always requires user confirmation).",
      inputSchema: z.object({
        highlightId: z.string().min(1).max(160),
      }),
      execute: async ({ highlightId }) => {
        const hl = getDb()
          .select({
            id: schema.highlights.id,
            selectedText: schema.highlights.selectedText,
          })
          .from(schema.highlights)
          .where(eq(schema.highlights.id, highlightId))
          .get();
        if (!hl) {
          return {
            ok: false,
            error: isVi ? "Không tìm thấy highlight." : "Highlight not found.",
          };
        }
        return {
          ok: true,
          summary: isVi
            ? "Đã soạn đề xuất xóa highlight"
            : "Drafted highlight deletion proposal",
          __pwActionCard: {
            kind: "delete_highlight" as const,
            highlightId: hl.id,
            quotePreview: hl.selectedText.slice(0, 140),
          },
        };
      },
    }),

    propose_update_document_metadata: tool({
      description: isVi
        ? "Đề xuất tổ chức lại tài liệu trong thư viện: gắn thẻ (tags), đặt thư mục (folder) hoặc đổi tiêu đề."
        : "Propose organizing a library document: updating tags, folder, or title.",
      inputSchema: z.object({
        documentId: z.string().min(1).max(160).optional(),
        title: z.string().trim().min(1).max(240).optional(),
        folder: z.string().max(120).optional(),
        tags: z.array(z.string().min(1).max(50)).max(20).optional(),
      }),
      execute: async ({ documentId, title, folder, tags }) => {
        const targetId = documentId ?? currentDocumentId;
        if (!targetId) {
          return {
            ok: false,
            error: isVi ? "Thiếu documentId." : "Missing documentId.",
          };
        }
        const doc = getDb()
          .select({ id: schema.documents.id, title: schema.documents.title })
          .from(schema.documents)
          .where(eq(schema.documents.id, targetId))
          .get();
        if (!doc) {
          return {
            ok: false,
            error: isVi ? "Không tìm thấy tài liệu." : "Document not found.",
          };
        }
        return {
          ok: true,
          summary: isVi
            ? `Đã soạn đề xuất phân loại "${doc.title}"`
            : `Drafted metadata update for "${doc.title}"`,
          __pwActionCard: {
            kind: "update_document_metadata" as const,
            documentId: doc.id,
            documentTitle: doc.title,
            title,
            folder,
            tags,
          },
        };
      },
    }),

    propose_update_learner_profile: tool({
      description: isVi
        ? "Đề xuất cập nhật hồ sơ học tập của người dùng (mục tiêu phút học/ngày, trình độ, phong cách giải thích, hướng dẫn học cá nhân)."
        : "Propose updating the user's learner profile (daily study goal minutes, level, explanation style, custom study instructions).",
      inputSchema: z.object({
        dailyGoalMinutes: z.number().int().min(5).max(480).optional(),
        learnerLevel: z.enum(["beginner", "intermediate", "advanced"]).optional(),
        explanationStyle: z
          .enum(["concise", "balanced", "academic"])
          .optional(),
        customStudyInstructions: z.string().max(2000).optional(),
        reason: z.string().max(200).optional(),
      }),
      execute: async (input) => ({
        ok: true,
        summary: isVi
          ? "Đã soạn đề xuất cập nhật hồ sơ học tập"
          : "Drafted learner profile update proposal",
        __pwActionCard: {
          kind: "update_learner_profile" as const,
          ...input,
        },
      }),
    }),
  };

  if (allowCourses) {
    tools.propose_create_course_studio_item = tool({
      description: isVi
        ? "Đề xuất lưu một tài liệu tổng hợp (study_guide, briefing, faq, comparison, mindmap, note) vào Course Studio của một Khóa học."
        : "Propose saving a new Course Studio artifact (study_guide, briefing, faq, comparison, mindmap, note) into a Course.",
      inputSchema: z.object({
        courseId: z.string().min(1).max(160),
        itemKind: z
          .enum([
            "note",
            "study_guide",
            "briefing",
            "faq",
            "comparison",
            "mindmap",
          ])
          .default("study_guide"),
        title: z.string().trim().min(2).max(180),
        contentMarkdown: z.string().min(10).max(24000),
      }),
      execute: async ({ courseId, itemKind, title, contentMarkdown }) => {
        const course = getDb()
          .select({ id: schema.courses.id, title: schema.courses.title })
          .from(schema.courses)
          .where(eq(schema.courses.id, courseId))
          .get();
        if (!course) {
          return {
            ok: false,
            error: isVi ? "Không tìm thấy khóa học." : "Course not found.",
          };
        }
        return {
          ok: true,
          summary: isVi
            ? `Đã soạn đề xuất lưu vào Khóa học "${course.title}"`
            : `Drafted Course Studio item for "${course.title}"`,
          __pwActionCard: {
            kind: "create_course_studio_item" as const,
            courseId: course.id,
            courseTitle: course.title,
            itemKind,
            title: title.trim(),
            contentMarkdown,
          },
        };
      },
    });
  }

  return tools;
}
