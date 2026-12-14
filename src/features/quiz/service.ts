import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import {
  createLanguageModelFromConfig,
  getActiveChatProvider,
  getActiveFastProvider,
} from "@/lib/ai/provider-factory";
import {
  buildWholeDocumentContext,
  getChunksForUnit,
  getChunksForUnitRange,
  hybridRetrieve,
} from "@/lib/ai/retrieval";
import { generateStructuredJson } from "@/lib/ai/structured";
import {
  buildLearnerProfilePrompt,
  getLearnerProfile,
} from "@/lib/ai/learner-profile";
import { ApiError } from "@/shared/api/route-handler";
import {
  openGradeArraySchema,
  quizResponseSchema,
  type GenerateQuizInput,
  type GradeQuizInput,
  type QuizQuestion,
} from "./schemas";
import {
  buildGenerateQuizPrompt,
  buildGradeOpenQuestionsPrompt,
} from "./prompts";

function normalizeAnswer(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

export function listQuizzes(documentId: string) {
  const db = getDb();
  const rows = db
    .select()
    .from(schema.quizzes)
    .where(eq(schema.quizzes.documentId, documentId))
    .orderBy(desc(schema.quizzes.createdAt))
    .all();

  const quizIds = rows.map((q) => q.id);
  const attempts =
    quizIds.length > 0
      ? db
          .select()
          .from(schema.quizAttempts)
          .orderBy(desc(schema.quizAttempts.createdAt))
          .all()
          .filter((a) => quizIds.includes(a.quizId))
      : [];

  const latestAttemptByQuiz = new Map<
    string,
    typeof schema.quizAttempts.$inferSelect
  >();
  const attemptCountByQuiz = new Map<string, number>();
  for (const a of attempts) {
    attemptCountByQuiz.set(
      a.quizId,
      (attemptCountByQuiz.get(a.quizId) || 0) + 1
    );
    if (!latestAttemptByQuiz.has(a.quizId)) {
      latestAttemptByQuiz.set(a.quizId, a);
    }
  }

  return rows.map((q) => {
    const last = latestAttemptByQuiz.get(q.id);
    return {
      id: q.id,
      documentId: q.documentId,
      title: q.title,
      scopeLabel: q.scopeLabel,
      questions: safeJsonParse<QuizQuestion[]>(q.questionsJson, []),
      attemptCount: attemptCountByQuiz.get(q.id) || 0,
      latestAttempt: last
        ? {
            id: last.id,
            score: last.score,
            maxScore: last.maxScore,
            answers: safeJsonParse<Record<string, string>>(
              last.answersJson,
              {}
            ),
            results: safeJsonParse<
              Array<{
                questionId: string;
                isCorrect: boolean;
                score: number;
                feedback: string;
              }>
            >(last.resultsJson, []),
            createdAt: last.createdAt,
          }
        : null,
      createdAt: q.createdAt,
    };
  });
}

export async function generateQuiz(parsed: GenerateQuizInput) {
  const providerCfg = getActiveChatProvider();
  if (!providerCfg) {
    throw new ApiError(
      400,
      "No AI Provider configured. Please add one in Settings."
    );
  }

  const db = getDb();
  const doc = db
    .select()
    .from(schema.documents)
    .where(eq(schema.documents.id, parsed.documentId))
    .get();
  if (!doc) {
    throw new ApiError(404, "Document not found");
  }

  const resolvedScope: "unit" | "range" | "book" | "notes" | "mistakes" =
    parsed.scope || (parsed.wholeBook ? "book" : "unit");

  const fastCfg = getActiveFastProvider();
  const model = createLanguageModelFromConfig(providerCfg);
  const fastModel = fastCfg ? createLanguageModelFromConfig(fastCfg) : model;

  let contextText = "";
  let mistakesBrief = "";

  if (resolvedScope === "notes") {
    const noteRows = db
      .select()
      .from(schema.notes)
      .where(eq(schema.notes.documentId, doc.id))
      .orderBy(desc(schema.notes.isPinned), desc(schema.notes.updatedAt))
      .all();

    const highlightRows = db
      .select()
      .from(schema.highlights)
      .where(eq(schema.highlights.documentId, doc.id))
      .orderBy(desc(schema.highlights.updatedAt))
      .all();

    const parts: string[] = [];
    for (const n of noteRows) {
      const uIdx = n.unitIndex || 1;
      const uLbl =
        n.unitLabel ||
        (parsed.locale === "vi" ? "Ghi chú bài học" : "Lesson Note");
      parts.push(
        `[Note: ${n.title || "Untitled"} | ${uLbl} | unitIndex=${uIdx}]\n${n.content}`
      );
    }
    for (const h of highlightRows) {
      parts.push(
        `[Highlight | ${h.unitLabel || `Mục ${h.unitIndex}`} | unitIndex=${h.unitIndex}]\n"${h.selectedText}"${h.note ? `\nNote: ${h.note}` : ""}`
      );
    }

    if (parts.length === 0) {
      throw new ApiError(
        400,
        parsed.locale === "vi"
          ? "Bạn chưa có ghi chú hoặc highlight nào trong tài liệu này để tạo Quiz."
          : "You don't have any notes or highlights in this document yet to generate a quiz."
      );
    }
    contextText = parts.join("\n\n").slice(0, 14000);
  } else if (resolvedScope === "mistakes") {
    const docQuizzes = db
      .select()
      .from(schema.quizzes)
      .where(eq(schema.quizzes.documentId, doc.id))
      .all();
    const quizMap = new Map(
      docQuizzes.map((q) => [
        q.id,
        safeJsonParse<QuizQuestion[]>(q.questionsJson, []),
      ])
    );
    const quizIds = new Set(docQuizzes.map((q) => q.id));
    const allAttempts = db
      .select()
      .from(schema.quizAttempts)
      .orderBy(desc(schema.quizAttempts.createdAt))
      .all()
      .filter((a) => quizIds.has(a.quizId));

    const weakUnits = new Set<number>();
    const mistakeLines: string[] = [];
    const seenQ = new Set<string>();

    for (const att of allAttempts.slice(0, 10)) {
      const qs = quizMap.get(att.quizId) || [];
      const resArr = safeJsonParse<
        Array<{ questionId: string; isCorrect: boolean; score: number }>
      >(att.resultsJson, []);
      for (const r of resArr) {
        if (r.isCorrect && r.score >= 0.8) continue;
        const qObj = qs.find((x) => x.id === r.questionId);
        if (!qObj || seenQ.has(qObj.question)) continue;
        seenQ.add(qObj.question);
        weakUnits.add(qObj.unitIndex || 1);
        mistakeLines.push(
          `- [${qObj.unitLabel} | unitIndex=${qObj.unitIndex}] Missed question: "${qObj.question}" (Key concept: ${qObj.correctAnswer})`
        );
      }
    }

    const hardCards = db
      .select()
      .from(schema.flashcards)
      .where(eq(schema.flashcards.documentId, doc.id))
      .all()
      .filter((c) => c.lapses > 0 || c.difficulty >= 7)
      .slice(0, 8);

    for (const c of hardCards) {
      weakUnits.add(c.unitIndex || 1);
      mistakeLines.push(
        `- [${c.unitLabel} | unitIndex=${c.unitIndex}] Struggling flashcard (${c.lapses} lapses): "${c.front}" → "${c.back.slice(0, 160)}"`
      );
    }

    if (mistakeLines.length === 0) {
      throw new ApiError(
        400,
        parsed.locale === "vi"
          ? "Chưa có câu làm sai hay thẻ hay quên nào trong tài liệu này. Hãy làm một bài Quiz thường trước nhé!"
          : "No past quiz mistakes or struggling flashcards found yet. Take a regular quiz first!"
      );
    }

    mistakesBrief = mistakeLines.slice(0, 12).join("\n");
    const weakChunks = Array.from(weakUnits)
      .slice(0, 5)
      .flatMap((u) => getChunksForUnit(doc.id, u).slice(0, 2));
    contextText = weakChunks
      .map((c) => `[${c.unitLabel} | unitIndex=${c.unitIndex}]\n${c.content}`)
      .join("\n\n")
      .slice(0, 12000);
  } else if (resolvedScope === "book") {
    const whole = await buildWholeDocumentContext({
      documentId: doc.id,
      documentTitle: doc.title,
      mapModel: fastModel,
      locale: parsed.locale,
    });
    contextText = whole.contextText;
  } else {
    const startU = parsed.startUnit;
    const endU =
      resolvedScope === "unit" ? startU : Math.max(startU, parsed.endUnit);
    let chunks = getChunksForUnitRange(doc.id, startU, endU, 12);
    if (chunks.length === 0) {
      chunks = await hybridRetrieve(doc.id, doc.title, 6);
    }
    contextText = chunks
      .map((c) => `[${c.unitLabel} | unitIndex=${c.unitIndex}]\n${c.content}`)
      .join("\n\n")
      .slice(0, 14000);
  }

  const profilePrompt = buildLearnerProfilePrompt(
    getLearnerProfile(),
    parsed.locale
  );

  const prompt = buildGenerateQuizPrompt({
    count: parsed.count,
    locale: parsed.locale,
    docTitle: doc.title,
    quizType: parsed.quizType,
    bloomLevel: parsed.bloomLevel,
    profilePrompt,
    mistakesBrief,
    contextText,
  });

  const { data: parsedQuiz } = await generateStructuredJson({
    model,
    repairModel: fastModel,
    prompt,
    schema: quizResponseSchema,
    expectedType: "object",
    temperature: 0.35,
    maxOutputTokens: 3200,
  });

  const questions: QuizQuestion[] = parsedQuiz.questions.map((q, idx) => ({
    id: q.id || `q${idx + 1}`,
    type: q.type,
    question: q.question,
    options: q.type === "mcq" ? q.options : undefined,
    correctAnswer: q.correctAnswer,
    explanation: q.explanation || "",
    hint: q.hint || "",
    bloomLevel: parsed.bloomLevel,
    unitIndex: q.unitIndex || parsed.startUnit,
    unitLabel: q.unitLabel || `Mục ${q.unitIndex || parsed.startUnit}`,
  }));

  const bloomTag =
    parsed.bloomLevel === "case_study"
      ? parsed.locale === "vi"
        ? "Tình huống"
        : "Case Study"
      : parsed.bloomLevel === "apply"
        ? parsed.locale === "vi"
          ? "Vận dụng"
          : "Apply"
        : parsed.locale === "vi"
          ? "Hiểu bài"
          : "Understand";

  const scopeLabel =
    resolvedScope === "mistakes"
      ? parsed.locale === "vi"
        ? `Vá lỗ hổng · ${bloomTag}`
        : `Remedial Weak Spots · ${bloomTag}`
      : resolvedScope === "notes"
        ? parsed.locale === "vi"
          ? `Ghi chú & Highlight · ${bloomTag}`
          : `My Notes & Highlights · ${bloomTag}`
        : resolvedScope === "book"
          ? parsed.locale === "vi"
            ? `Toàn bộ sách · ${bloomTag}`
            : `Whole Book · ${bloomTag}`
          : parsed.startUnit === parsed.endUnit || resolvedScope === "unit"
            ? `Mục ${parsed.startUnit} · ${bloomTag}`
            : `Mục ${parsed.startUnit}–${parsed.endUnit} · ${bloomTag}`;

  const quizId = createId("quiz");
  const now = Date.now();
  const record = {
    id: quizId,
    documentId: doc.id,
    title: parsedQuiz.title || `Quiz: ${scopeLabel}`,
    scopeLabel,
    questionsJson: JSON.stringify(questions),
    createdAt: now,
  };

  db.insert(schema.quizzes).values(record).run();

  return {
    id: quizId,
    documentId: doc.id,
    title: record.title,
    scopeLabel,
    questions,
    attemptCount: 0,
    latestAttempt: null,
    createdAt: now,
  };
}

export async function gradeQuizAttempt(parsed: GradeQuizInput) {
  const db = getDb();
  const quiz = db
    .select()
    .from(schema.quizzes)
    .where(eq(schema.quizzes.id, parsed.quizId))
    .get();
  if (!quiz) {
    throw new ApiError(404, "Quiz not found");
  }

  const questions = safeJsonParse<QuizQuestion[]>(quiz.questionsJson, []);
  const results: Array<{
    questionId: string;
    isCorrect: boolean;
    score: number;
    feedback: string;
  }> = [];

  const openQuestions = questions.filter((q) => q.type === "open");
  const openGrades = new Map<
    string,
    { score: number; isCorrect: boolean; feedback: string }
  >();

  if (openQuestions.length > 0) {
    const providerCfg = getActiveChatProvider();
    const fastCfg = getActiveFastProvider();
    if (providerCfg) {
      try {
        const model = createLanguageModelFromConfig(providerCfg);
        const repairModel = fastCfg
          ? createLanguageModelFromConfig(fastCfg)
          : model;
        const gradingItems = openQuestions.map((q) => ({
          id: q.id,
          question: q.question,
          referenceAnswer: q.correctAnswer,
          explanation: q.explanation,
          userAnswer: parsed.answers[q.id] || "",
        }));
        const profilePrompt = buildLearnerProfilePrompt(
          getLearnerProfile(),
          parsed.locale
        );

        const { data: graded } = await generateStructuredJson({
          model,
          repairModel,
          schema: openGradeArraySchema,
          expectedType: "array",
          temperature: 0.1,
          maxOutputTokens: 1600,
          prompt: buildGradeOpenQuestionsPrompt({
            locale: parsed.locale,
            profilePrompt,
            gradingItems,
          }),
        });

        for (const g of graded) {
          openGrades.set(g.id, g);
        }
      } catch {
        // Fall back to reference comparison below
      }
    }
  }

  let totalScore = 0;
  for (const q of questions) {
    const userAns = (parsed.answers[q.id] || "").trim();
    if (q.type === "mcq") {
      const normUser = normalizeAnswer(userAns);
      const normCorrect = normalizeAnswer(q.correctAnswer);
      const isCorrect = Boolean(
        normUser.length > 0 &&
          (normUser === normCorrect ||
            (q.options &&
              q.options.some(
                (opt, idx) =>
                  normalizeAnswer(opt) === normUser &&
                  normCorrect === String.fromCharCode(97 + idx)
              )))
      );
      const score = isCorrect ? 1 : 0;
      totalScore += score;
      results.push({
        questionId: q.id,
        isCorrect,
        score,
        feedback: q.explanation,
      });
    } else {
      const aiGrade = openGrades.get(q.id);
      if (aiGrade) {
        totalScore += aiGrade.score;
        results.push({
          questionId: q.id,
          isCorrect: aiGrade.isCorrect,
          score: aiGrade.score,
          feedback: aiGrade.feedback,
        });
      } else {
        const hasText = userAns.length > 0;
        const score = hasText ? 0.5 : 0;
        totalScore += score;
        results.push({
          questionId: q.id,
          isCorrect: hasText,
          score,
          feedback: `${q.correctAnswer}${q.explanation ? ` — ${q.explanation}` : ""}`,
        });
      }
    }
  }

  const attempt = {
    id: createId("qatt"),
    quizId: quiz.id,
    answersJson: JSON.stringify(parsed.answers),
    resultsJson: JSON.stringify(results),
    score: Math.round(totalScore * 10) / 10,
    maxScore: questions.length,
    createdAt: Date.now(),
  };

  db.insert(schema.quizAttempts).values(attempt).run();

  return {
    id: attempt.id,
    score: attempt.score,
    maxScore: attempt.maxScore,
    answers: parsed.answers,
    results,
    createdAt: attempt.createdAt,
  };
}
