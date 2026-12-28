import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError } from "@/shared/api/route-handler";
import { createId } from "@/lib/utils";
import type {
  ManualQuizInput,
  QuizQuestion,
  UpdateManualQuizInput,
} from "./schemas";

function normalizeManualQuestions(
  raw: ManualQuizInput["questions"]
): QuizQuestion[] {
  return raw.map((q, idx) => ({
    id: q.id?.trim() || `q-man-${idx + 1}`,
    type: q.type,
    question: q.question.trim(),
    options: q.type === "mcq" ? q.options : undefined,
    optionExplanations: q.optionExplanations,
    correctAnswer: q.correctAnswer.trim(),
    explanation: q.explanation?.trim() || "",
    hint: q.hint?.trim() || undefined,
    sourceQuote: q.sourceQuote?.trim() || undefined,
    sourceVerified: q.sourceVerified ?? true,
    bloomLevel: q.bloomLevel ?? "understand",
    unitIndex: q.unitIndex ?? 1,
    unitLabel: q.unitLabel?.trim() || `Unit ${q.unitIndex ?? 1}`,
  }));
}

export function createManualQuiz(input: ManualQuizInput) {
  const db = getDb();
  const doc = db
    .select({ id: schema.documents.id })
    .from(schema.documents)
    .where(eq(schema.documents.id, input.documentId))
    .get();
  if (!doc) {
    throw new ApiError(404, "Document not found");
  }

  const questions = normalizeManualQuestions(input.questions);
  const quizId = createId("quiz");
  const now = Date.now();
  const scopeLabel = input.scopeLabel?.trim() || "Manual";

  db.insert(schema.quizzes)
    .values({
      id: quizId,
      documentId: doc.id,
      title: input.title.trim(),
      scopeLabel,
      sourceType: "manual",
      questionsJson: JSON.stringify(questions),
      createdAt: now,
    })
    .run();

  return {
    id: quizId,
    documentId: doc.id,
    title: input.title.trim(),
    scopeLabel,
    sourceType: "manual" as const,
    questions,
    attemptCount: 0,
    latestAttempt: null,
    createdAt: now,
  };
}

export function updateQuizQuestions(input: UpdateManualQuizInput) {
  const db = getDb();
  const existing = db
    .select()
    .from(schema.quizzes)
    .where(eq(schema.quizzes.id, input.quizId))
    .get();
  if (!existing) {
    throw new ApiError(404, "Quiz not found");
  }

  const questions = normalizeManualQuestions(input.questions);
  const nextTitle = input.title?.trim() || existing.title;
  const nextScope = input.scopeLabel?.trim() || existing.scopeLabel;

  db.update(schema.quizzes)
    .set({
      title: nextTitle,
      scopeLabel: nextScope,
      questionsJson: JSON.stringify(questions),
    })
    .where(eq(schema.quizzes.id, existing.id))
    .run();

  return {
    id: existing.id,
    documentId: existing.documentId,
    title: nextTitle,
    scopeLabel: nextScope,
    sourceType: existing.sourceType,
    questions,
    createdAt: existing.createdAt,
  };
}

export function deleteQuiz(quizId: string) {
  const db = getDb();
  const res = db
    .delete(schema.quizzes)
    .where(eq(schema.quizzes.id, quizId))
    .run();
  if (!res.changes) {
    throw new ApiError(404, "Quiz not found");
  }
  return { ok: true };
}
