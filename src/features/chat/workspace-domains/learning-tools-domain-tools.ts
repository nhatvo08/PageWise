import { tool, type ToolSet } from "ai";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  getDailyReviewProgress,
  getFsrsPolicyConfig,
  unburyFlashcards,
} from "@/features/flashcards/server";
import { repairSummaryMermaid } from "@/features/mindmap/server";
import { buildLearningMistakesTool } from "./learning-mistakes-tool";

export interface LearningToolsDomainOptions {
  locale: "vi" | "en";
  documentId?: string;
  courseId?: string;
  allowWrites?: boolean;
}

function buildLearningWriteTools(opts: LearningToolsDomainOptions): ToolSet {
  const isVi = opts.locale === "vi";
  return {
    unbury_flashcards: tool({
      description: isVi
        ? "Gỡ trạng thái tạm chôn (unbury) cho các thẻ Flashcard để đưa chúng quay lại hàng đợi ôn tập hôm nay."
        : "Unbury buried flashcards so they return to today's review queue.",
      inputSchema: z.object({
        documentId: z.string().max(160).optional(),
      }),
      execute: async ({ documentId }) => {
        const target = documentId ?? opts.documentId ?? null;
        unburyFlashcards(target);
        return {
          ok: true,
          summary: isVi ? "Đã gỡ tạm chôn Flashcards" : "Unburied flashcards",
        };
      },
    }),

    unsuspend_leech_flashcards: tool({
      description: isVi
        ? "Khôi phục (unsuspend) các thẻ khó (leech) bị tạm ngưng theo danh sách ID hoặc theo tài liệu để người học ôn tập lại."
        : "Unsuspend suspended leech flashcards by IDs or documentId so the learner can review them again.",
      inputSchema: z.object({
        documentId: z.string().max(160).optional(),
        cardIds: z.array(z.string().min(1).max(160)).max(50).optional(),
      }),
      execute: async ({ documentId, cardIds }) => {
        const db = getDb();
        let restored = 0;
        if (cardIds && cardIds.length > 0) {
          for (const cid of cardIds) {
            const res = db
              .update(schema.flashcards)
              .set({ isSuspended: 0, buriedUntil: null })
              .where(eq(schema.flashcards.id, cid))
              .run();
            restored += res.changes;
          }
        } else {
          const target = documentId ?? opts.documentId;
          const res = target
            ? db
                .update(schema.flashcards)
                .set({ isSuspended: 0, buriedUntil: null })
                .where(
                  and(
                    eq(schema.flashcards.documentId, target),
                    eq(schema.flashcards.isSuspended, 1)
                  )
                )
                .run()
            : db
                .update(schema.flashcards)
                .set({ isSuspended: 0, buriedUntil: null })
                .where(eq(schema.flashcards.isSuspended, 1))
                .run();
          restored = res.changes;
        }
        return {
          ok: true,
          restoredCount: restored,
          summary: isVi
            ? `Đã khôi phục ${restored} thẻ tạm ngưng`
            : `Unsuspended ${restored} flashcard(s)`,
        };
      },
    }),

    repair_mindmap_mermaid: tool({
      description: isVi
        ? "Sửa lỗi cú pháp sơ đồ Mermaid cho một bản tóm tắt/Mindmap đã lưu bằng AI repair."
        : "Repair broken Mermaid diagram syntax for a saved summary/mindmap using AI repair.",
      inputSchema: z.object({
        summaryId: z.string().min(1).max(160),
        errorMessage: z.string().max(600).optional().default("Syntax error"),
      }),
      execute: async ({ summaryId, errorMessage }) => {
        const repaired = await repairSummaryMermaid({
          action: "repair_mermaid",
          summaryId,
          errorMessage: errorMessage || "Syntax error",
        });
        return {
          ok: true,
          summaryId,
          repaired,
          summary: isVi ? "Đã sửa sơ đồ Mermaid" : "Repaired Mermaid mindmap",
        };
      },
    }),
  };
}

export function buildLearningToolsDomainTools(
  opts: LearningToolsDomainOptions
): ToolSet {
  const isVi = opts.locale === "vi";
  const allowWrites = opts.allowWrites !== false;

  const readTools: ToolSet = {
    ...buildLearningMistakesTool({
      locale: opts.locale,
      documentId: opts.documentId,
      courseId: opts.courseId,
    }),
    get_fsrs_policy_and_daily_progress: tool({
      description: isVi
        ? "Đọc cấu hình thuật toán FSRS hiện hành (mục tiêu ghi nhớ, giới hạn thẻ mới/ôn mỗi ngày, ngưỡng leech) và tiến độ ôn thẻ hôm nay."
        : "Inspect current FSRS policy settings (desired retention, daily limits, leech threshold) and today's flashcard review progress.",
      inputSchema: z.object({}),
      execute: async () => {
        const policy = getFsrsPolicyConfig();
        const progress = getDailyReviewProgress();
        return {
          ok: true,
          policy,
          progress,
          summary: isVi
            ? `Hôm nay đã ôn ${progress.reviewsDoneToday} thẻ (thẻ mới: ${progress.newStudiedToday})`
            : `Reviewed ${progress.reviewsDoneToday} cards today (${progress.newStudiedToday} new)`,
        };
      },
    }),

    list_feynman_checks: tool({
      description: isVi
        ? "Xem lịch sử các bài kiểm tra giải thích Feynman (Feynman Check): điểm số, nhận xét và các điểm còn mơ hồ của người học."
        : "Inspect saved Feynman Check history: scores, verdicts, and knowledge gap feedback.",
      inputSchema: z.object({
        documentId: z.string().max(160).optional(),
        limit: z.number().int().min(1).max(20).optional().default(10),
      }),
      execute: async ({ documentId, limit }) => {
        const db = getDb();
        const target = documentId ?? opts.documentId;
        const rows = target
          ? db
              .select()
              .from(schema.feynmanChecks)
              .where(eq(schema.feynmanChecks.documentId, target))
              .orderBy(desc(schema.feynmanChecks.createdAt))
              .limit(limit ?? 10)
              .all()
          : db
              .select()
              .from(schema.feynmanChecks)
              .orderBy(desc(schema.feynmanChecks.createdAt))
              .limit(limit ?? 10)
              .all();

        return {
          ok: true,
          summary: isVi
            ? `${rows.length} kết quả Feynman Check`
            : `${rows.length} Feynman Check result(s)`,
          checks: rows.map((r) => ({
            id: r.id,
            documentId: r.documentId,
            unitIndex: r.unitIndex,
            unitLabel: r.unitLabel,
            score: r.score,
            verdict: r.verdict,
            feedbackPreview: r.feedbackMarkdown.slice(0, 320),
            createdAt: r.createdAt,
          })),
        };
      },
    }),
  };

  if (!allowWrites) return readTools;

  return {
    ...readTools,
    ...buildLearningWriteTools(opts),
  };
}
