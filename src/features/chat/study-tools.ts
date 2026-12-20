import { tool, type ToolSet } from "ai";
import { and, desc, eq, lte } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";

export interface BuildStudyToolsOptions {
  documentId?: string;
  totalUnits?: number;
  locale: "vi" | "en";
  allowWrites?: boolean;
}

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

export function buildStudyAgentTools(opts: BuildStudyToolsOptions): ToolSet {
  const { documentId: scopedDocId, totalUnits, locale, allowWrites = true } = opts;
  const isVi = locale === "vi";

  const tools: ToolSet = {
    search_flashcards: tool({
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
    }),

    get_flashcard_stats: tool({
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
    }),

    list_quizzes_and_attempts: tool({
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
    }),

    read_document_summaries: tool({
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
    }),

    get_study_progress_and_mastery: tool({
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
    }),
  };

  if (allowWrites) {
    tools.propose_update_flashcard = tool({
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
        const card = getDb()
          .select({ id: schema.flashcards.id, front: schema.flashcards.front })
          .from(schema.flashcards)
          .where(eq(schema.flashcards.id, input.flashcardId))
          .get();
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

    tools.propose_delete_flashcard = tool({
      description: isVi
        ? "Đề xuất xóa một thẻ Flashcard trùng lặp hoặc sai lệch (luôn cần người dùng xác nhận)."
        : "Propose deleting a duplicate or obsolete flashcard (always requires user confirmation).",
      inputSchema: z.object({
        flashcardId: z.string().min(1).max(160),
        reason: z.string().max(200).optional(),
      }),
      execute: async ({ flashcardId, reason }) => {
        const card = getDb()
          .select({ id: schema.flashcards.id, front: schema.flashcards.front })
          .from(schema.flashcards)
          .where(eq(schema.flashcards.id, flashcardId))
          .get();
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

    tools.propose_create_quiz = tool({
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

    tools.propose_create_summary = tool({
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

  return tools;
}
