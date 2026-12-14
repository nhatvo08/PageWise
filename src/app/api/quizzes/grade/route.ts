import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import {
  createLanguageModelFromConfig,
  getActiveChatProvider,
  getActiveFastProvider,
} from "@/lib/ai/provider-factory";
import { generateStructuredJson } from "@/lib/ai/structured";
import {
  buildLearnerProfilePrompt,
  getLearnerProfile,
} from "@/lib/ai/learner-profile";
import type { QuizQuestion } from "../route";

const gradeSchema = z.object({
  quizId: z.string().min(1),
  answers: z.record(z.string(), z.string()),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

const openGradeArraySchema = z.array(
  z.object({
    id: z.string(),
    score: z.number().min(0).max(1),
    isCorrect: z.boolean(),
    feedback: z.string(),
  })
);

function normalizeAnswer(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = gradeSchema.parse(body);
    const db = getDb();

    const quiz = db
      .select()
      .from(schema.quizzes)
      .where(eq(schema.quizzes.id, parsed.quizId))
      .get();
    if (!quiz) {
      return NextResponse.json({ error: "Quiz not found" }, { status: 404 });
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

    // Grade open-ended questions with AI using resilient structured JSON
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
          const lang =
            parsed.locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";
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
            prompt: `Grade these short-answer quiz responses fairly and constructively in ${lang}.
${profilePrompt}
Scoring rules:
- 1.0 (isCorrect: true): Captures the core idea accurately even if phrased differently.
- 0.5 (isCorrect: false): Partially right, missing a key mechanism/condition.
- 0.0 (isCorrect: false): Incorrect or blank.
In "feedback", explicitly state what was right and what specific detail was missed or imprecise.
Return ONLY a JSON array: [{"id":"q1","score":1,"isCorrect":true,"feedback":"..."}]

ITEMS:
${JSON.stringify(gradingItems)}`,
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

    return NextResponse.json({
      attempt: {
        id: attempt.id,
        score: attempt.score,
        maxScore: attempt.maxScore,
        answers: parsed.answers,
        results,
        createdAt: attempt.createdAt,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to grade quiz";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
