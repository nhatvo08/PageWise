import { tool } from "ai";
import { and, desc, eq, lte } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";

function computeStreakDays(dateKeys: string[]): number {
  const unique = Array.from(new Set(dateKeys)).sort().reverse();
  if (unique.length === 0) return 0;
  let streak = 0;
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  const toKey = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
      d.getDate()
    ).padStart(2, "0")}`;
  if (unique[0] !== toKey(cursor)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  const set = new Set(unique);
  while (set.has(toKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function buildListQuizzesTool(isVi: boolean, scopedDocId?: string) {
  return tool({
    description: isVi
      ? "Xem danh sách bài kiểm tra (Quizzes), điểm số các lượt làm bài gần nhất và các câu trả lời sai để phân tích lỗ hổng kiến thức."
      : "List quizzes, recent attempt scores, and missed questions to diagnose exact knowledge gaps.",
    inputSchema: z.object({
      documentId: z.string().min(1).max(160).optional(),
      limit: z.number().int().min(1).max(10).optional().default(5),
    }),
    execute: async ({ documentId, limit }) => {
      const db = getDb();
      const targetDocId = documentId ?? scopedDocId;
      const quizRows = targetDocId
        ? db
            .select()
            .from(schema.quizzes)
            .where(eq(schema.quizzes.documentId, targetDocId))
            .orderBy(desc(schema.quizzes.createdAt))
            .limit(limit ?? 5)
            .all()
        : db
            .select()
            .from(schema.quizzes)
            .orderBy(desc(schema.quizzes.createdAt))
            .limit(limit ?? 5)
            .all();

      const items = quizRows.map((q) => {
        const questions = safeJsonParse<
          Array<{ id?: string; question?: string; unitIndex?: number }>
        >(q.questionsJson, []);
        const latestAttempt = db
          .select()
          .from(schema.quizAttempts)
          .where(eq(schema.quizAttempts.quizId, q.id))
          .orderBy(desc(schema.quizAttempts.createdAt))
          .limit(1)
          .get();
        const results = latestAttempt
          ? safeJsonParse<
              Array<{
                questionId?: string;
                isCorrect?: boolean;
                correct?: boolean;
                feedback?: string;
              }>
            >(latestAttempt.resultsJson, [])
          : [];
        const missed = results
          .filter((r) => r.isCorrect === false || r.correct === false)
          .slice(0, 6)
          .map((r) => {
            const matchedQ = questions.find((qq) => qq.id === r.questionId);
            return {
              question: (matchedQ?.question || "").slice(0, 180),
              unitIndex: matchedQ?.unitIndex,
              feedback: (r.feedback || "").slice(0, 180),
            };
          });
        return {
          id: q.id,
          documentId: q.documentId,
          title: q.title,
          scopeLabel: q.scopeLabel,
          questionCount: questions.length,
          latestScore: latestAttempt
            ? `${latestAttempt.score}/${latestAttempt.maxScore}`
            : null,
          missedQuestions: missed,
        };
      });

      return {
        ok: true,
        summary: isVi
          ? `Đọc ${items.length} bài kiểm tra`
          : `Read ${items.length} quiz(zes)`,
        quizzes: items,
      };
    },
  });
}

export function buildReadSummariesTool(isVi: boolean, scopedDocId?: string) {
  return tool({
    description: isVi
      ? "Đọc các bản tóm tắt (Summary, Study Guide, Glossary, Cheatsheet) và sơ đồ tư duy (Mermaid Mindmap) đã lưu của tài liệu."
      : "Read saved summaries (overview, study guide, glossary, cheatsheet) and Mermaid mindmaps for a document.",
    inputSchema: z.object({
      documentId: z.string().min(1).max(160).optional(),
    }),
    execute: async ({ documentId }) => {
      const targetDocId = documentId ?? scopedDocId;
      if (!targetDocId) {
        return {
          ok: false,
          error: isVi
            ? "Cần cung cấp documentId để đọc tóm tắt."
            : "Provide documentId to read document summaries.",
        };
      }
      const rows = getDb()
        .select()
        .from(schema.summaries)
        .where(eq(schema.summaries.documentId, targetDocId))
        .orderBy(desc(schema.summaries.updatedAt))
        .limit(6)
        .all();

      return {
        ok: true,
        summary: isVi
          ? `${rows.length} bản tóm tắt / mindmap đã lưu`
          : `${rows.length} saved summary/mindmap entry(ies)`,
        summaries: rows.map((s) => ({
          id: s.id,
          scopeLabel: s.scopeLabel,
          format: s.format,
          summaryMarkdown: s.summaryMarkdown.slice(0, 1800),
          mermaidCode: s.mermaidCode.slice(0, 1000),
        })),
      };
    },
  });
}

export function buildStudyProgressTool(isVi: boolean, scopedDocId?: string) {
  return tool({
    description: isVi
      ? "Xem tiến độ học tập tổng thể: chuỗi ngày học (streak), thời gian đọc 14 ngày gần nhất, điểm Feynman Check và các mục yếu cần ôn tập."
      : "Inspect study progress: active reading streak, recent 14-day study logs, Feynman check scores, and weak units needing review.",
    inputSchema: z.object({
      documentId: z.string().min(1).max(160).optional(),
    }),
    execute: async ({ documentId }) => {
      const db = getDb();
      const targetDocId = documentId ?? scopedDocId;
      const logs = targetDocId
        ? db
            .select()
            .from(schema.readingLogs)
            .where(eq(schema.readingLogs.documentId, targetDocId))
            .orderBy(desc(schema.readingLogs.dateKey))
            .limit(30)
            .all()
        : db
            .select()
            .from(schema.readingLogs)
            .orderBy(desc(schema.readingLogs.dateKey))
            .limit(45)
            .all();

      const streakDays = computeStreakDays(logs.map((l) => l.dateKey));
      const totalMinutesRecent = Math.round(
        logs.slice(0, 14).reduce((s, l) => s + l.durationSeconds, 0) / 60
      );

      const feynman = targetDocId
        ? db
            .select()
            .from(schema.feynmanChecks)
            .where(eq(schema.feynmanChecks.documentId, targetDocId))
            .orderBy(desc(schema.feynmanChecks.createdAt))
            .limit(8)
            .all()
        : db
            .select()
            .from(schema.feynmanChecks)
            .orderBy(desc(schema.feynmanChecks.createdAt))
            .limit(8)
            .all();

      const now = Date.now();
      const dueCards = targetDocId
        ? db
            .select({
              unitIndex: schema.flashcards.unitIndex,
              isLeech: schema.flashcards.isLeech,
            })
            .from(schema.flashcards)
            .where(
              and(
                eq(schema.flashcards.documentId, targetDocId),
                lte(schema.flashcards.dueAt, now)
              )
            )
            .all()
        : [];

      const weakUnits = new Set<number>();
      for (const f of feynman) {
        if (f.score < 70 && f.unitIndex) weakUnits.add(f.unitIndex);
      }
      for (const c of dueCards) {
        if (c.isLeech === 1) weakUnits.add(c.unitIndex);
      }

      return {
        ok: true,
        summary: isVi
          ? `Streak ${streakDays} ngày · ${totalMinutesRecent} phút đọc gần đây · ${weakUnits.size} mục yếu`
          : `${streakDays}-day streak · ${totalMinutesRecent} recent min · ${weakUnits.size} weak unit(s)`,
        streakDays,
        totalMinutesRecent,
        dueCardsCount: dueCards.length,
        weakUnits: Array.from(weakUnits).sort((a, b) => a - b),
        recentFeynmanChecks: feynman.map((f) => ({
          unitIndex: f.unitIndex,
          unitLabel: f.unitLabel,
          score: f.score,
          verdict: f.verdict,
        })),
      };
    },
  });
}
