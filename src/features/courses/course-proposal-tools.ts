import { tool, type ToolSet } from "ai";
import { z } from "zod";
import type { CourseCitationRegistry } from "./course-citation-registry";
import type { CourseDetail } from "./schemas";

/**
 * 1-click Action Card proposal tools for Course Chat (Studio artifacts,
 * Course FSRS flashcards, and Study Plan progress updates).
 */
export function buildCourseProposalTools(opts: {
  course: CourseDetail;
  targetDocIds: string[];
  targetDocSet: Set<string>;
  docTitleMap: Map<string, string>;
  citationRegistry: CourseCitationRegistry;
  isVi: boolean;
}): ToolSet {
  const { course, targetDocIds, targetDocSet, docTitleMap, citationRegistry, isVi } = opts;

  return {
    propose_course_studio_artifact: tool({
      description: isVi
        ? "Đề xuất lưu một tài liệu học tập hoàn chỉnh (note, study_guide, briefing, faq, comparison, mindmap) vào Course Studio dưới dạng thẻ duyệt 1 chạm, tự động gắn citations hiện có."
        : "Propose saving a polished learning artifact (note, study_guide, briefing, faq, comparison, mindmap) to Course Studio via a 1-click approval card with active citations.",
      inputSchema: z.object({
        itemKind: z.enum(["note", "study_guide", "briefing", "faq", "comparison", "mindmap"]).default("study_guide"),
        title: z.string().trim().min(2).max(180),
        contentMarkdown: z.string().min(20).max(40000),
        mermaidCode: z.string().max(12000).optional(),
      }),
      execute: async ({ itemKind, title, contentMarkdown, mermaidCode }) => {
        const citations = citationRegistry.finalizeForText(contentMarkdown);
        return {
          ok: true,
          summary: isVi
            ? `Đã soạn đề xuất lưu "${title}" vào Course Studio`
            : `Drafted "${title}" for Course Studio`,
          __pwActionCard: {
            kind: "create_course_studio_item" as const,
            courseId: course.id,
            courseTitle: course.title,
            itemKind,
            title: title.trim(),
            contentMarkdown,
            sourceDocIds: targetDocIds,
            citations,
            payload: mermaidCode ? { mermaidCode } : {},
          },
        };
      },
    }),

    propose_course_flashcards: tool({
      description: isVi
        ? "Đề xuất tạo bộ thẻ ghi nhớ FSRS (Q&A hoặc Cloze {{c1::...}}) gắn đúng tài liệu nguồn và số trang/mục trong khóa học qua thẻ duyệt 1 chạm."
        : "Propose creating a batch of FSRS flashcards (Q&A or Cloze {{c1::...}}) grounded to specific course source documents and units via a 1-click approval card.",
      inputSchema: z.object({
        cards: z
          .array(
            z.object({
              front: z.string().trim().min(2).max(1200),
              back: z.string().trim().min(1).max(2000),
              cardType: z.enum(["qa", "cloze"]).optional().default("qa"),
              documentId: z.string().min(1).max(160),
              unitIndex: z.number().int().min(1).default(1),
              unitLabel: z.string().max(80).optional(),
            })
          )
          .min(1)
          .max(20),
      }),
      execute: async ({ cards }) => {
        const fallbackDocId = targetDocIds[0] || "";
        if (!fallbackDocId) {
          return {
            ok: false,
            error: isVi
              ? "Không có tài liệu nguồn nào đang được chọn để gắn thẻ ghi nhớ."
              : "No active course source document available to attach flashcards.",
          };
        }
        const normalized = cards.map((c) => {
          const docId = targetDocSet.has(c.documentId) ? c.documentId : fallbackDocId;
          return {
            front: c.front.trim(),
            back: c.back.trim(),
            cardType: c.cardType ?? "qa",
            documentId: docId,
            documentTitle: docTitleMap.get(docId) || "Document",
            unitIndex: Math.max(1, c.unitIndex || 1),
            unitLabel: c.unitLabel || `Unit ${Math.max(1, c.unitIndex || 1)}`,
          };
        });
        return {
          ok: true,
          summary: isVi
            ? `Đã soạn đề xuất ${normalized.length} thẻ ghi nhớ cho khóa học`
            : `Drafted ${normalized.length} course flashcards`,
          __pwActionCard: {
            kind: "create_course_flashcards" as const,
            courseId: course.id,
            courseTitle: course.title,
            cards: normalized,
          },
        };
      },
    }),

    propose_update_course_study_plan: tool({
      description: isVi
        ? "Đề xuất cập nhật trạng thái (todo | in_progress | done) cho một bước trong kế hoạch học tập của khóa học."
        : "Propose updating the status (todo | in_progress | done) of a step in the course study plan.",
      inputSchema: z.object({
        stepId: z.string().min(1).max(120),
        stepGoal: z.string().max(240).optional(),
        status: z.enum(["todo", "in_progress", "done"]),
        reason: z.string().max(200).optional(),
      }),
      execute: async ({ stepId, stepGoal, status, reason }) => ({
        ok: true,
        summary: isVi
          ? `Đã soạn đề xuất cập nhật bước kế hoạch học -> ${status}`
          : `Drafted study plan step update -> ${status}`,
        __pwActionCard: {
          kind: "update_course_study_plan_step" as const,
          courseId: course.id,
          courseTitle: course.title,
          stepId,
          stepGoal,
          status,
          reason,
        },
      }),
    }),
  };
}
