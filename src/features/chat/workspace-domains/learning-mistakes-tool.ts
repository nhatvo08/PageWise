import { tool, type ToolSet } from "ai";
import { and, desc, eq, gte, inArray, lt, or } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { resolveSetting } from "@/features/settings/server";
import { safeJsonParse } from "@/lib/utils";
import {
  parseHighlightSemantics,
  type HighlightColor,
  type HighlightSemanticRole,
} from "@/contracts";

export interface LearningMistakesQuery {
  documentId?: string;
  courseId?: string;
  limit?: number;
}

export interface LeechFlashcardSignal {
  id: string;
  documentId: string;
  documentTitle: string;
  front: string;
  back: string;
  unitIndex: number;
  unitLabel: string;
  lapses: number;
  isLeech: boolean;
  isSuspended: boolean;
}

export interface MissedQuizQuestionSignal {
  quizId: string;
  quizTitle: string;
  attemptId: string;
  documentId: string;
  documentTitle: string;
  questionId: string;
  question: string;
  userAnswer: string;
  correctAnswer: string;
  feedback: string;
  unitIndex: number;
  unitLabel: string;
  attemptedAt: number;
}

export interface ConfusionHighlightSignal {
  id: string;
  documentId: string;
  documentTitle: string;
  color: string;
  unitIndex: number;
  unitLabel: string;
  selectedText: string;
  note: string;
  updatedAt: number;
}

export interface LowScoreFeynmanSignal {
  id: string;
  documentId: string;
  documentTitle: string;
  unitIndex: number | null;
  unitLabel: string;
  score: number;
  verdict: string;
  feedbackPreview: string;
  createdAt: number;
}

export interface LearningMistakesSummaryResult {
  ok: true;
  scope: "document" | "course" | "workspace";
  documentId: string | null;
  courseId: string | null;
  totalMistakeSignals: number;
  counts: {
    leechFlashcards: number;
    missedQuizQuestions: number;
    confusionHighlights: number;
    lowScoreFeynmanChecks: number;
  };
  leechFlashcards: LeechFlashcardSignal[];
  missedQuizQuestions: MissedQuizQuestionSignal[];
  confusionHighlights: ConfusionHighlightSignal[];
  lowScoreFeynmanChecks: LowScoreFeynmanSignal[];
}

interface StoredQuizQuestion {
  id?: string;
  question?: string;
  correctAnswer?: string;
  unitIndex?: number;
  unitLabel?: string;
}

interface StoredQuizResult {
  questionId?: string;
  isCorrect?: boolean;
  score?: number;
  feedback?: string;
}

function cleanSnippet(raw: string | null | undefined, maxLen: number): string {
  return (raw ?? "").replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function resolveScopeDocumentIds(args: {
  documentId?: string;
  courseId?: string;
}): {
  scope: "document" | "course" | "workspace";
  docIds: string[] | null;
} {
  const docId = args.documentId?.trim();
  if (docId) {
    return { scope: "document", docIds: [docId] };
  }
  const courseId = args.courseId?.trim();
  if (courseId) {
    const db = getDb();
    const rows = db
      .select({ documentId: schema.courseDocuments.documentId })
      .from(schema.courseDocuments)
      .where(eq(schema.courseDocuments.courseId, courseId))
      .all();
    return {
      scope: "course",
      docIds: rows.map((r) => r.documentId),
    };
  }
  return { scope: "workspace", docIds: null };
}

function loadDocumentTitleMap(docIds: Iterable<string>): Map<string, string> {
  const ids = Array.from(new Set(docIds)).filter(Boolean);
  const map = new Map<string, string>();
  if (ids.length === 0) return map;
  const db = getDb();
  const rows = db
    .select({ id: schema.documents.id, title: schema.documents.title })
    .from(schema.documents)
    .where(inArray(schema.documents.id, ids))
    .all();
  for (const row of rows) {
    map.set(row.id, row.title);
  }
  return map;
}

export function collectLearningMistakesSummary(
  query: LearningMistakesQuery = {}
): LearningMistakesSummaryResult {
  const limit = Math.max(1, Math.min(30, Math.floor(query.limit ?? 10)));
  const resolved = resolveScopeDocumentIds({
    documentId: query.documentId,
    courseId: query.courseId,
  });

  if (resolved.docIds !== null && resolved.docIds.length === 0) {
    return {
      ok: true,
      scope: resolved.scope,
      documentId: query.documentId?.trim() || null,
      courseId: query.courseId?.trim() || null,
      totalMistakeSignals: 0,
      counts: {
        leechFlashcards: 0,
        missedQuizQuestions: 0,
        confusionHighlights: 0,
        lowScoreFeynmanChecks: 0,
      },
      leechFlashcards: [],
      missedQuizQuestions: [],
      confusionHighlights: [],
      lowScoreFeynmanChecks: [],
    };
  }

  const db = getDb();
  const scopedDocIds = resolved.docIds;

  // 1. Leech & High-Lapse Flashcards
  const leechCondition = or(
    eq(schema.flashcards.isLeech, 1),
    eq(schema.flashcards.isSuspended, 1),
    gte(schema.flashcards.lapses, 2)
  );
  const rawFlashcards = db
    .select()
    .from(schema.flashcards)
    .where(
      scopedDocIds
        ? and(inArray(schema.flashcards.documentId, scopedDocIds), leechCondition)
        : leechCondition
    )
    .orderBy(
      desc(schema.flashcards.lapses),
      desc(schema.flashcards.isLeech),
      desc(schema.flashcards.createdAt)
    )
    .limit(limit)
    .all();

  // 2. Recent Missed Quiz Questions
  const quizRows = scopedDocIds
    ? db
        .select()
        .from(schema.quizzes)
        .where(inArray(schema.quizzes.documentId, scopedDocIds))
        .all()
    : db.select().from(schema.quizzes).all();
  const quizMap = new Map(quizRows.map((q) => [q.id, q]));
  const quizIds = quizRows.map((q) => q.id);

  const rawMissedQuiz: Array<Omit<MissedQuizQuestionSignal, "documentTitle">> = [];
  if (quizIds.length > 0) {
    const attempts = db
      .select()
      .from(schema.quizAttempts)
      .where(inArray(schema.quizAttempts.quizId, quizIds))
      .orderBy(desc(schema.quizAttempts.createdAt))
      .limit(Math.max(limit * 3, 25))
      .all();

    const seenQuizQuestion = new Set<string>();
    for (const attempt of attempts) {
      if (rawMissedQuiz.length >= limit) break;
      const quiz = quizMap.get(attempt.quizId);
      if (!quiz) continue;
      const results = safeJsonParse<StoredQuizResult[]>(attempt.resultsJson, []);
      const questions = safeJsonParse<StoredQuizQuestion[]>(quiz.questionsJson, []);
      const answers = safeJsonParse<Record<string, string>>(attempt.answersJson, {});
      const questionById = new Map(
        questions.filter((q) => q.id).map((q) => [q.id as string, q])
      );

      for (const res of results) {
        if (rawMissedQuiz.length >= limit) break;
        if (res.isCorrect !== false) continue;
        const qId = res.questionId ?? "";
        const dedupKey = `${quiz.id}::${qId}`;
        if (qId && seenQuizQuestion.has(dedupKey)) continue;
        if (qId) seenQuizQuestion.add(dedupKey);

        const qObj = qId ? questionById.get(qId) : undefined;
        rawMissedQuiz.push({
          quizId: quiz.id,
          quizTitle: cleanSnippet(quiz.title, 120),
          attemptId: attempt.id,
          documentId: quiz.documentId,
          questionId: qId,
          question: cleanSnippet(qObj?.question || qId, 240),
          userAnswer: cleanSnippet(qId ? answers[qId] : "", 180),
          correctAnswer: cleanSnippet(qObj?.correctAnswer, 200),
          feedback: cleanSnippet(res.feedback, 240),
          unitIndex: qObj?.unitIndex ?? 1,
          unitLabel: qObj?.unitLabel ?? "",
          attemptedAt: attempt.createdAt,
        });
      }
    }
  }

  // 3. Confusion Highlights (semantic role === "confusion")
  const rawHighlights = (
    scopedDocIds
      ? db
          .select()
          .from(schema.highlights)
          .where(inArray(schema.highlights.documentId, scopedDocIds))
          .orderBy(desc(schema.highlights.updatedAt))
          .limit(Math.max(limit * 5, 60))
          .all()
      : db
          .select()
          .from(schema.highlights)
          .orderBy(desc(schema.highlights.updatedAt))
          .limit(Math.max(limit * 5, 60))
          .all()
  );

  const semanticsCache = new Map<string, ReturnType<typeof parseHighlightSemantics>>();
  const getSemanticsForDoc = (docId: string) => {
    let cached = semanticsCache.get(docId);
    if (!cached) {
      cached = parseHighlightSemantics(
        resolveSetting("highlightSemanticsJson", { documentId: docId }).value
      );
      semanticsCache.set(docId, cached);
    }
    return cached;
  };

  const rawConfusions = rawHighlights
    .filter((h) => {
      const sem = getSemanticsForDoc(h.documentId);
      const role: HighlightSemanticRole =
        sem[h.color as HighlightColor]?.role ?? "key_point";
      return role === "confusion";
    })
    .slice(0, limit);

  // 4. Low-Score Feynman Checks (score < 75)
  const rawFeynman = db
    .select()
    .from(schema.feynmanChecks)
    .where(
      scopedDocIds
        ? and(
            inArray(schema.feynmanChecks.documentId, scopedDocIds),
            lt(schema.feynmanChecks.score, 75)
          )
        : lt(schema.feynmanChecks.score, 75)
    )
    .orderBy(desc(schema.feynmanChecks.createdAt))
    .limit(limit)
    .all();

  const titleMap = loadDocumentTitleMap([
    ...rawFlashcards.map((f) => f.documentId),
    ...rawMissedQuiz.map((q) => q.documentId),
    ...rawConfusions.map((h) => h.documentId),
    ...rawFeynman.map((f) => f.documentId),
  ]);

  const leechFlashcards: LeechFlashcardSignal[] = rawFlashcards.map((c) => ({
    id: c.id,
    documentId: c.documentId,
    documentTitle: titleMap.get(c.documentId) ?? "",
    front: cleanSnippet(c.front, 180),
    back: cleanSnippet(c.back, 220),
    unitIndex: c.unitIndex,
    unitLabel: c.unitLabel,
    lapses: c.lapses,
    isLeech: c.isLeech === 1,
    isSuspended: c.isSuspended === 1,
  }));

  const missedQuizQuestions: MissedQuizQuestionSignal[] = rawMissedQuiz.map((q) => ({
    ...q,
    documentTitle: titleMap.get(q.documentId) ?? "",
  }));

  const confusionHighlights: ConfusionHighlightSignal[] = rawConfusions.map((h) => ({
    id: h.id,
    documentId: h.documentId,
    documentTitle: titleMap.get(h.documentId) ?? "",
    color: h.color,
    unitIndex: h.unitIndex,
    unitLabel: h.unitLabel,
    selectedText: cleanSnippet(h.selectedText, 240),
    note: cleanSnippet(h.note, 200),
    updatedAt: h.updatedAt,
  }));

  const lowScoreFeynmanChecks: LowScoreFeynmanSignal[] = rawFeynman.map((f) => ({
    id: f.id,
    documentId: f.documentId,
    documentTitle: titleMap.get(f.documentId) ?? "",
    unitIndex: f.unitIndex,
    unitLabel: f.unitLabel,
    score: f.score,
    verdict: f.verdict,
    feedbackPreview: cleanSnippet(f.feedbackMarkdown, 260),
    createdAt: f.createdAt,
  }));

  const totalMistakeSignals =
    leechFlashcards.length +
    missedQuizQuestions.length +
    confusionHighlights.length +
    lowScoreFeynmanChecks.length;

  return {
    ok: true,
    scope: resolved.scope,
    documentId: query.documentId?.trim() || null,
    courseId: query.courseId?.trim() || null,
    totalMistakeSignals,
    counts: {
      leechFlashcards: leechFlashcards.length,
      missedQuizQuestions: missedQuizQuestions.length,
      confusionHighlights: confusionHighlights.length,
      lowScoreFeynmanChecks: lowScoreFeynmanChecks.length,
    },
    leechFlashcards,
    missedQuizQuestions,
    confusionHighlights,
    lowScoreFeynmanChecks,
  };
}

export interface LearningMistakesToolOptions {
  locale: "vi" | "en";
  documentId?: string;
  courseId?: string;
}

export function buildLearningMistakesTool(opts: LearningMistakesToolOptions): ToolSet {
  const isVi = opts.locale === "vi";

  return {
    get_learning_mistakes_summary: tool({
      description: isVi
        ? "Tổng hợp toàn bộ tín hiệu lỗi sai & điểm yếu học tập của người dùng (thẻ FSRS leech/hay quên/tạm ngưng, câu Quiz trả lời sai gần nhất, highlight Chưa hiểu màu Hồng, và bài Feynman Check dưới 75 điểm) theo tài liệu, khóa học hoặc toàn bộ workspace."
        : "Aggregate learner mistakes and weak spots across FSRS leech/high-lapse flashcards, recent missed quiz questions, Confusion highlights, and low-score (<75) Feynman checks, scoped to a document, course, or full workspace.",
      inputSchema: z.object({
        documentId: z.string().max(160).optional(),
        courseId: z.string().max(160).optional(),
        limit: z.number().int().min(1).max(30).optional().default(10),
      }),
      execute: async ({ documentId, courseId, limit }) => {
        const result = collectLearningMistakesSummary({
          documentId: documentId ?? opts.documentId,
          courseId: courseId ?? (documentId ? undefined : opts.courseId),
          limit,
        });
        const { counts } = result;
        return {
          ...result,
          summary: isVi
            ? `Tìm thấy ${result.totalMistakeSignals} tín hiệu lỗi sai (${counts.leechFlashcards} thẻ hay quên, ${counts.missedQuizQuestions} câu quiz sai, ${counts.confusionHighlights} đoạn chưa hiểu, ${counts.lowScoreFeynmanChecks} bài Feynman < 75)`
            : `Found ${result.totalMistakeSignals} mistake signal(s) (${counts.leechFlashcards} leech cards, ${counts.missedQuizQuestions} missed quiz items, ${counts.confusionHighlights} confusion highlights, ${counts.lowScoreFeynmanChecks} low-score Feynman checks)`,
        };
      },
    }),
  };
}
