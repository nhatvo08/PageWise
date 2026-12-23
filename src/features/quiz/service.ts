import { resolveAiTaskRuntime } from "@/features/settings/server";
import { sql, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import {
  createLanguageModelFromConfig,
  } from "@/lib/ai/provider-factory";
import {
  buildWholeDocumentContext,
  getChunksForUnit,
  getChunksForUnitRange,
} from "@/lib/ai/retrieval";
import { generateStructuredJson } from "@/lib/ai/structured";
import { viQuiz } from "@/lib/i18n/locales/vi/quiz";
import { enQuiz } from "@/lib/i18n/locales/en/quiz";
import {
  buildLearnerProfilePrompt,
  getLearnerProfile,
} from "@/lib/ai/learner-profile";
import { ApiError } from "@/shared/api/route-handler";
import {
  quizResponseSchema,
  type GenerateQuizInput,
  type QuizQuestion,
} from "./schemas";
import {
  buildGenerateQuizPrompt,
} from "./prompts";

import type { QuizQuestionResult } from "./types";
import { normalizeQuizQuestion } from "./normalize";
import { computeDocumentMastery } from "@/lib/learning/mastery";
import { latestGradedResults } from "@/lib/learning/quiz-evidence";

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
          .where(inArray(schema.quizAttempts.quizId, quizIds))
          .orderBy(desc(schema.quizAttempts.createdAt), desc(sql`rowid`))
          .all()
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
    const results = safeJsonParse<QuizQuestionResult[]>(last?.resultsJson ?? "[]", []);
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
            maxScore: results.filter(r => r.gradingStatus !== "failed").length,
            answers: safeJsonParse<Record<string, string>>(
              last.answersJson,
              {}
            ),
            results,
            createdAt: last.createdAt,
          }
        : null,
      createdAt: q.createdAt,
    };
  });
}

export async function generateQuiz(parsed: GenerateQuizInput) {
  const aiTask = resolveAiTaskRuntime("quiz", { documentId: parsed.documentId, locale: parsed.locale });
  const providerCfg = aiTask.config;
  if (!providerCfg) {
    throw new ApiError(
      400,
      parsed.locale === "vi" ? "Chưa cấu hình AI. Hãy thêm nhà cung cấp trong Cài đặt." : "No AI provider configured. Add one in Settings."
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

  const fastCfg = aiTask.repairConfig;
  const model = createLanguageModelFromConfig(providerCfg);
  const fastModel = fastCfg ? createLanguageModelFromConfig(fastCfg) : model;

  let contextText = "";
  let mistakesBrief = "";
  let videoRange: string | undefined;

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
    const quizIdList = docQuizzes.map((q) => q.id);
    const allAttempts =
      quizIdList.length > 0
        ? db
            .select()
            .from(schema.quizAttempts)
            .where(inArray(schema.quizAttempts.quizId, quizIdList))
            .orderBy(desc(schema.quizAttempts.createdAt), desc(sql`rowid`))
            .all()
        : [];

    const weakUnits = new Set<number>();
    const mistakeLines: string[] = [];
    const seenQ = new Set<string>();

    for (const { quizId, result: r } of latestGradedResults(allAttempts)) {
      const qs = quizMap.get(quizId) || [];
      if (mistakeLines.length >= 12) break;
      if (r.isCorrect && r.score >= 0.8) continue;
      const qObj = qs.find((x) => x.id === r.questionId);
      if (!qObj || seenQ.has(qObj.question)) continue;
      seenQ.add(qObj.question);
      weakUnits.add(qObj.unitIndex || 1);
      mistakeLines.push(
        `- [${qObj.unitLabel} | unitIndex=${qObj.unitIndex}] Missed question: "${qObj.question}" (Key concept: ${qObj.correctAnswer})`
      );
    }

    const hardCards = db
      .select()
      .from(schema.flashcards)
      .where(eq(schema.flashcards.documentId, doc.id))
      .all()
      .filter(
        (c) =>
          (c.lapses > 0 && c.stability < 14) ||
          (c.reps > 0 && c.difficulty >= 7.5)
      )
      .slice(0, 8);

    for (const c of hardCards) {
      weakUnits.add(c.unitIndex || 1);
      mistakeLines.push(
        `- [${c.unitLabel} | unitIndex=${c.unitIndex}] Struggling flashcard (${c.lapses} lapses): "${c.front}" → "${c.back.slice(0, 160)}"`
      );
    }

    // Also include low-scoring Feynman checks so Feynman-only weak spots can launch Remedial Quiz
    const feynmanRows = db
      .select()
      .from(schema.feynmanChecks)
      .where(eq(schema.feynmanChecks.documentId, doc.id))
      .orderBy(desc(schema.feynmanChecks.createdAt))
      .all();
    const seenFeynmanUnits = new Set<number>();
    for (const f of feynmanRows) {
      const u = f.unitIndex && f.unitIndex > 0 ? f.unitIndex : 0;
      if (u > 0 && seenFeynmanUnits.has(u)) continue;
      if (u > 0) seenFeynmanUnits.add(u);
      if (f.score < 68) {
        if (u > 0) weakUnits.add(u);
        mistakeLines.push(
          `- [${f.unitLabel || `Unit ${u || 1}`} | unitIndex=${u || 1}] Weak Feynman explanation (score ${f.score}/100): ${f.verdict || f.feedbackMarkdown.slice(0, 220)}`
        );
      }
    }

    if (mistakeLines.length === 0) {
      throw new ApiError(
        400,
        parsed.locale === "vi"
          ? "Chưa có lỗ hổng nào từ Quiz, Flashcard hay Feynman Check trong tài liệu này. Hãy làm một bài Quiz thường trước nhé!"
          : "No quiz mistakes, struggling flashcards, or weak Feynman checks found yet. Take a regular quiz first!"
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
      mapModel: model,
      locale: parsed.locale,
    });
    contextText = whole.contextText;
  } else {
    const startU = parsed.startUnit;
    const endU =
      resolvedScope === "unit" ? startU : Math.max(startU, parsed.endUnit);
    const chunks = getChunksForUnitRange(doc.id, startU, endU, 12);
    if (resolvedScope === "unit" && /^\d+:\d\d.* – \d+:\d\d/.test(chunks[0]?.unitLabel ?? "")) {
      videoRange = chunks[0].unitLabel;
    }
    if (parsed.remedial && resolvedScope === "unit") {
      const weak = computeDocumentMastery(doc.id).weakSpots.find(u => u.unitIndex === startU);
      if (weak) {
        mistakesBrief = [weak.missedTopics.join("\n"), weak.feynmanVerdict].filter(Boolean).join("\n").slice(0, 1500);
      }
    }
    contextText = chunks
      .map((c) => `[${c.unitLabel} | unitIndex=${c.unitIndex}]\n${c.content}`)
      .join("\n\n")
      .slice(0, 14000);
  }

  if (!contextText.trim()) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Không tìm thấy nội dung văn bản trong phạm vi đã chọn để tạo Quiz."
        : "No extractable text found in the selected scope to generate a quiz."
    );
  }

  const profilePrompt = buildLearnerProfilePrompt(
    getLearnerProfile(),
    parsed.locale
  );

  const prompt = buildGenerateQuizPrompt({
    videoRange,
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
    providerConfig: providerCfg,
    prompt,
    schema: quizResponseSchema,
    expectedType: "object",
    temperature: 0.35,
    maxOutputTokens: 3400,
  }).catch((error: unknown) => {
    const messages = parsed.locale === "vi" ? viQuiz : enQuiz;
    if (error instanceof Error) {
      if (error.name === "TimeoutError" || error.message === "AI structured generation timed out") {
        throw new ApiError(504, messages.quizGenerationTimeout);
      }
      if (error.message.startsWith("AI returned invalid structured output:")) {
        throw new ApiError(502, messages.quizGenerationInvalid);
      }
    }
    throw error;
  });

  // Normalize first (resolving letter answers/options), then enforce the
  // requested count and, when possible, the requested question type.
  let normalizedQuestions: QuizQuestion[] = parsedQuiz.questions
    .slice(0, parsed.count)
    .map((q, idx) =>
      normalizeQuizQuestion(
        resolvedScope === "unit" ? { ...q, unitIndex: parsed.startUnit, unitLabel: videoRange } : q,
        idx,
        parsed.startUnit,
        parsed.bloomLevel,
        parsed.locale,
        true
      )
    );
  if (parsed.quizType === "open") {
    normalizedQuestions = normalizedQuestions.map((q) => ({
      ...q,
      type: "open" as const,
      options: undefined,
      optionExplanations: undefined,
    }));
  } else if (parsed.quizType === "mcq") {
    const mcqs = normalizedQuestions.filter((q) => q.type === "mcq");
    if (mcqs.length > 0) normalizedQuestions = mcqs;
  }
  const questions = normalizedQuestions;

  const bloomTag =
    parsed.bloomLevel === "adaptive_mix"
      ? parsed.locale === "vi"
        ? "Đa tầng Bloom"
        : "Adaptive Bloom"
      : parsed.bloomLevel === "case_study"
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

  const unitWord = parsed.locale === "vi" ? "Mục" : "Unit";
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
            ? `${videoRange ?? unitWord + " " + parsed.startUnit} · ${bloomTag}`
            : `${unitWord} ${parsed.startUnit}–${parsed.endUnit} · ${bloomTag}`;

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
