import { tool, type ToolSet } from "ai";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { buildStudyProposalTools } from "./study-proposal-tools";
import {
  buildListQuizzesTool,
  buildReadSummariesTool,
  buildStudyProgressTool,
} from "./study-toolsHelpers";

export interface BuildStudyToolsOptions {
  documentId?: string;
  totalUnits?: number;
  locale: "vi" | "en";
  allowWrites?: boolean;
}

function buildSearchFlashcardsTool(isVi: boolean, scopedDocId?: string) {
  return tool({
    description: isVi
      ? "Tìm kiếm và kiểm tra danh sách thẻ Flashcard (có thể lọc theo từ khóa, tài liệu, thẻ đến hạn/leech/tạm ngưng) kèm chỉ số FSRS."
      : "Search and inspect Flashcards (by keyword, documentId, or due/leech/suspended filter) with FSRS metrics.",
    inputSchema: z.object({
      documentId: z.string().min(1).max(160).optional(),
      query: z.string().max(200).optional(),
      filter: z
        .enum(["all", "due", "leech", "suspended"])
        .optional()
        .default("all"),
      limit: z.number().int().min(1).max(20).optional().default(12),
    }),
    execute: async ({ documentId, query, filter, limit }) => {
      const db = getDb();
      const targetDocId = documentId ?? scopedDocId;
      const now = Date.now();
      const rows = targetDocId
        ? db
            .select()
            .from(schema.flashcards)
            .where(eq(schema.flashcards.documentId, targetDocId))
            .orderBy(desc(schema.flashcards.createdAt))
            .all()
        : db
            .select()
            .from(schema.flashcards)
            .orderBy(desc(schema.flashcards.createdAt))
            .limit(200)
            .all();

      const q = (query ?? "").trim().toLowerCase();
      const matched = rows
        .filter((c) => {
          if (filter === "due" && (c.dueAt > now || c.isSuspended === 1)) {
            return false;
          }
          if (filter === "leech" && c.isLeech !== 1) return false;
          if (filter === "suspended" && c.isSuspended !== 1) return false;
          if (
            q &&
            !c.front.toLowerCase().includes(q) &&
            !c.back.toLowerCase().includes(q)
          ) {
            return false;
          }
          return true;
        })
        .slice(0, limit ?? 12);

      return {
        ok: true,
        summary: isVi
          ? `Tìm thấy ${matched.length} flashcard (${filter})`
          : `Found ${matched.length} flashcard(s) (${filter})`,
        cards: matched.map((c) => ({
          id: c.id,
          documentId: c.documentId,
          front: c.front.slice(0, 220),
          back: c.back.slice(0, 320),
          cardType: c.cardType,
          unitIndex: c.unitIndex,
          reps: c.reps,
          lapses: c.lapses,
          stability: Number(c.stability.toFixed(2)),
          difficulty: Number(c.difficulty.toFixed(2)),
          isDue: c.dueAt <= now && c.isSuspended === 0,
          isLeech: c.isLeech === 1,
          isSuspended: c.isSuspended === 1,
        })),
      };
    },
  });
}

function buildGetFlashcardStatsTool(isVi: boolean, scopedDocId?: string) {
  return tool({
    description: isVi
      ? "Lấy thống kê tổng quan FSRS của bộ thẻ Flashcard: tổng số thẻ, đến hạn hôm nay, thẻ khó (leech), tạm ngưng và tỷ lệ nhớ gần đây."
      : "Get FSRS overview stats for flashcards: total, due now, leeches, suspended, and recent recall accuracy.",
    inputSchema: z.object({
      documentId: z.string().min(1).max(160).optional(),
    }),
    execute: async ({ documentId }) => {
      const db = getDb();
      const targetDocId = documentId ?? scopedDocId;
      const now = Date.now();
      const cards = targetDocId
        ? db
            .select()
            .from(schema.flashcards)
            .where(eq(schema.flashcards.documentId, targetDocId))
            .all()
        : db.select().from(schema.flashcards).all();

      let due = 0;
      let newCount = 0;
      let leeches = 0;
      let suspended = 0;
      for (const c of cards) {
        if (c.isSuspended === 1) {
          suspended++;
          continue;
        }
        if (c.isLeech === 1) leeches++;
        if (c.state === 0) newCount++;
        if (c.dueAt <= now) due++;
      }

      const recentReviews = targetDocId
        ? db
            .select({ rating: schema.flashcardReviews.rating })
            .from(schema.flashcardReviews)
            .where(eq(schema.flashcardReviews.documentId, targetDocId))
            .orderBy(desc(schema.flashcardReviews.reviewedAt))
            .limit(40)
            .all()
        : db
            .select({ rating: schema.flashcardReviews.rating })
            .from(schema.flashcardReviews)
            .orderBy(desc(schema.flashcardReviews.reviewedAt))
            .limit(40)
            .all();

      const passed = recentReviews.filter((r) => r.rating !== "again").length;
      const accuracyPct =
        recentReviews.length > 0
          ? Math.round((passed / recentReviews.length) * 100)
          : null;

      return {
        ok: true,
        summary: isVi
          ? `Flashcards: ${cards.length} tổng · ${due} đến hạn · ${leeches} leech`
          : `Flashcards: ${cards.length} total · ${due} due · ${leeches} leech`,
        total: cards.length,
        due,
        newCount,
        leeches,
        suspended,
        recentReviewCount: recentReviews.length,
        recentAccuracyPct: accuracyPct,
      };
    },
  });
}

export function buildStudyAgentTools(opts: BuildStudyToolsOptions): ToolSet {
  const { documentId: scopedDocId, totalUnits, locale, allowWrites = true } = opts;
  const isVi = locale === "vi";

  const tools: ToolSet = {
    search_flashcards: buildSearchFlashcardsTool(isVi, scopedDocId),
    get_flashcard_stats: buildGetFlashcardStatsTool(isVi, scopedDocId),
    list_quizzes_and_attempts: buildListQuizzesTool(isVi, scopedDocId),
    read_document_summaries: buildReadSummariesTool(isVi, scopedDocId),
    get_study_progress_and_mastery: buildStudyProgressTool(isVi, scopedDocId),
  };

  if (allowWrites) {
    Object.assign(
      tools,
      buildStudyProposalTools({ isVi, scopedDocId, totalUnits })
    );
  }

  return tools;
}
