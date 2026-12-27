import { tool, type ToolSet } from "ai";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";

function findFlashcardPreview(flashcardId: string) {
  return getDb()
    .select({ id: schema.flashcards.id, front: schema.flashcards.front })
    .from(schema.flashcards)
    .where(eq(schema.flashcards.id, flashcardId))
    .get();
}

function buildProposeUpdateFlashcardTool(isVi: boolean) {
  return tool({
    description: isVi
      ? "Đề xuất chỉnh sửa mặt trước/sau, tạm ngưng (suspend) hoặc hoãn ôn (bury) một thẻ Flashcard. Hãy gọi search_flashcards trước để lấy đúng flashcardId."
      : "Propose updating front/back, suspending/unsuspending, or burying a flashcard. Call search_flashcards first for the exact flashcardId.",
    inputSchema: z.object({
      flashcardId: z.string().min(1).max(160),
      front: z.string().min(2).max(600).optional(),
      back: z.string().min(2).max(1200).optional(),
      isSuspended: z.boolean().optional(),
      buryHours: z.number().int().min(1).max(168).optional(),
      reason: z.string().max(200).optional(),
    }),
    execute: async (input) => {
      const card = findFlashcardPreview(input.flashcardId);
      if (!card) {
        return {
          ok: false,
          error: isVi ? "Không tìm thấy flashcard." : "Flashcard not found.",
        };
      }
      return {
        ok: true,
        summary: isVi
          ? "Đã soạn đề xuất cập nhật flashcard"
          : "Drafted flashcard update proposal",
        __pwActionCard: {
          kind: "update_flashcard" as const,
          flashcardId: card.id,
          frontPreview: card.front.slice(0, 140),
          front: input.front,
          back: input.back,
          isSuspended: input.isSuspended,
          buryHours: input.buryHours,
          reason: input.reason,
        },
      };
    },
  });
}

function buildProposeDeleteFlashcardTool(isVi: boolean) {
  return tool({
    description: isVi
      ? "Đề xuất xóa một thẻ Flashcard trùng lặp hoặc sai lệch (luôn cần người dùng xác nhận)."
      : "Propose deleting a duplicate or obsolete flashcard (always requires user confirmation).",
    inputSchema: z.object({
      flashcardId: z.string().min(1).max(160),
      reason: z.string().max(200).optional(),
    }),
    execute: async ({ flashcardId, reason }) => {
      const card = findFlashcardPreview(flashcardId);
      if (!card) {
        return {
          ok: false,
          error: isVi ? "Không tìm thấy flashcard." : "Flashcard not found.",
        };
      }
      return {
        ok: true,
        summary: isVi
          ? "Đã soạn đề xuất xóa flashcard"
          : "Drafted flashcard deletion proposal",
        __pwActionCard: {
          kind: "delete_flashcard" as const,
          flashcardId: card.id,
          frontPreview: card.front.slice(0, 140),
          reason,
        },
      };
    },
  });
}

function buildProposeCreateQuizTool(
  isVi: boolean,
  scopedDocId?: string,
  totalUnits?: number
) {
  return tool({
    description: isVi
      ? "Đề xuất tạo một bài kiểm tra (Quiz gồm câu trắc nghiệm MCQ hoặc tự luận ngắn) lưu vào tab Quiz của tài liệu để người dùng duyệt 1 chạm."
      : "Propose saving a structured Quiz (MCQ or short-answer questions) into a document's Quiz tab for 1-click approval.",
    inputSchema: z.object({
      documentId: z.string().min(1).max(160).optional(),
      title: z.string().trim().min(2).max(160),
      scopeLabel: z.string().max(120).optional().default(""),
      questions: z
        .array(
          z.object({
            type: z.enum(["mcq", "short_answer"]).default("mcq"),
            question: z.string().min(4).max(500),
            options: z.array(z.string().min(1).max(240)).min(2).max(6).optional(),
            correctAnswer: z.string().min(1).max(500),
            explanation: z.string().min(2).max(600),
            unitIndex: z
              .number()
              .int()
              .min(1)
              .max(Math.max(1, totalUnits ?? 9999))
              .optional()
              .default(1),
          })
        )
        .min(2)
        .max(12),
    }),
    execute: async ({ documentId, title, scopeLabel, questions }) => {
      const targetDocId = documentId ?? scopedDocId;
      if (!targetDocId) {
        return {
          ok: false,
          error: isVi
            ? "Cần documentId để lưu bài kiểm tra."
            : "A target documentId is required to create a quiz.",
        };
      }
      const doc = getDb()
        .select({ id: schema.documents.id })
        .from(schema.documents)
        .where(eq(schema.documents.id, targetDocId))
        .get();
      if (!doc) {
        return {
          ok: false,
          error: isVi ? "Không tìm thấy tài liệu đích." : "Target document not found.",
        };
      }
      return {
        ok: true,
        summary: isVi
          ? `Đã soạn đề xuất bài kiểm tra (${questions.length} câu)`
          : `Drafted quiz proposal (${questions.length} questions)`,
        __pwActionCard: {
          kind: "create_quiz" as const,
          documentId: targetDocId,
          title: title.trim(),
          scopeLabel: scopeLabel ?? "",
          questions: questions.map((q, idx) => ({
            id: `q-${idx + 1}`,
            type: q.type,
            question: q.question,
            options: q.options,
            correctAnswer: q.correctAnswer,
            explanation: q.explanation,
            unitIndex: q.unitIndex ?? 1,
          })),
        },
      };
    },
  });
}

function buildProposeCreateSummaryTool(isVi: boolean, scopedDocId?: string) {
  return tool({
    description: isVi
      ? "Đề xuất lưu một bản tóm tắt (overview, study_guide, glossary, cheatsheet) và/hoặc sơ đồ tư duy Mermaid vào tài liệu."
      : "Propose saving a document summary (overview, study_guide, glossary, cheatsheet) and/or Mermaid mindmap.",
    inputSchema: z.object({
      documentId: z.string().min(1).max(160).optional(),
      scopeLabel: z.string().trim().min(1).max(140),
      format: z
        .enum(["overview", "study_guide", "glossary", "cheatsheet"])
        .optional()
        .default("study_guide"),
      summaryMarkdown: z.string().max(24000).optional().default(""),
      mermaidCode: z.string().max(8000).optional().default(""),
    }),
    execute: async ({
      documentId,
      scopeLabel,
      format,
      summaryMarkdown,
      mermaidCode,
    }) => {
      const targetDocId = documentId ?? scopedDocId;
      if (!targetDocId) {
        return {
          ok: false,
          error: isVi
            ? "Cần documentId để lưu bản tóm tắt."
            : "A target documentId is required.",
        };
      }
      if (!summaryMarkdown.trim() && !mermaidCode.trim()) {
        return {
          ok: false,
          error: isVi
            ? "Cần nội dung tóm tắt hoặc mã Mermaid."
            : "Provide summaryMarkdown or mermaidCode.",
        };
      }
      return {
        ok: true,
        summary: isVi
          ? `Đã soạn đề xuất lưu tóm tắt (${scopeLabel})`
          : `Drafted summary proposal (${scopeLabel})`,
        __pwActionCard: {
          kind: "create_summary" as const,
          documentId: targetDocId,
          scopeKey: `ai:${format}:${Date.now()}`,
          scopeLabel: scopeLabel.trim(),
          format: format ?? "study_guide",
          summaryMarkdown: summaryMarkdown.trim(),
          mermaidCode: mermaidCode.trim() || undefined,
        },
      };
    },
  });
}

export function buildStudyProposalTools(opts: {
  isVi: boolean;
  scopedDocId?: string;
  totalUnits?: number;
}): ToolSet {
  const { isVi, scopedDocId, totalUnits } = opts;
  return {
    propose_update_flashcard: buildProposeUpdateFlashcardTool(isVi),
    propose_delete_flashcard: buildProposeDeleteFlashcardTool(isVi),
    propose_create_quiz: buildProposeCreateQuizTool(isVi, scopedDocId, totalUnits),
    propose_create_summary: buildProposeCreateSummaryTool(isVi, scopedDocId),
  };
}
