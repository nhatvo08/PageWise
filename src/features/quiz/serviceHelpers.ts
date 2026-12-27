import { verifyQuizSource, quizContext } from "./grounding";
import { sql, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";
import type { createLanguageModelFromConfig } from "@/lib/ai/provider-factory";
import {
  buildWholeDocumentContext,
  getChunksForUnit,
  getChunksForUnitRange,
} from "@/lib/ai/retrieval";
import { viQuiz } from "@/lib/i18n/locales/vi/quiz";
import { enQuiz } from "@/lib/i18n/locales/en/quiz";
import { ApiError } from "@/shared/api/route-handler";
import type { GenerateQuizInput, QuizQuestion } from "./schemas";
import { normalizeQuizQuestion } from "./normalize";
import { computeDocumentMastery } from "@/lib/learning/mastery";
import { latestGradedResults } from "@/lib/learning/quiz-evidence";

export type QuizScope = "unit" | "range" | "book" | "notes" | "mistakes";

interface ResolvedQuizContext {
  contextText: string;
  mistakesBrief: string;
  videoRange: string | undefined;
  sourceUnits: Set<number>;
}

function resolveNotesQuizContext(
  db: ReturnType<typeof getDb>,
  documentId: string,
  locale: "vi" | "en",
  sourceUnits: Set<number>
): string {
  const noteRows = db
    .select()
    .from(schema.notes)
    .where(eq(schema.notes.documentId, documentId))
    .orderBy(desc(schema.notes.isPinned), desc(schema.notes.updatedAt))
    .all();

  const highlightRows = db
    .select()
    .from(schema.highlights)
    .where(eq(schema.highlights.documentId, documentId))
    .orderBy(desc(schema.highlights.updatedAt))
    .all();

  const parts = [
    ...noteRows.map((n) => ({
      unitIndex: n.unitIndex ?? 0,
      unitLabel: "Note: " + n.title + " | " + n.unitLabel,
      content: n.content,
    })),
    ...highlightRows.map((h) => ({
      unitIndex: h.unitIndex,
      unitLabel: "Highlight | " + h.unitLabel,
      content: h.selectedText + (h.note ? "\nNote: " + h.note : ""),
    })),
  ];

  if (parts.length === 0) {
    throw new ApiError(
      400,
      locale === "vi"
        ? "Bạn chưa có ghi chú hoặc highlight nào trong tài liệu này để tạo Quiz."
        : "You don't have any notes or highlights in this document yet to generate a quiz."
    );
  }
  return quizContext(parts, 14000, sourceUnits);
}

function collectQuizMistakes(
  db: ReturnType<typeof getDb>,
  documentId: string,
  weakUnits: Set<number>
): string[] {
  const docQuizzes = db
    .select()
    .from(schema.quizzes)
    .where(eq(schema.quizzes.documentId, documentId))
    .all();
  const quizMap = new Map(
    docQuizzes.map((q) => [q.id, safeJsonParse<QuizQuestion[]>(q.questionsJson, [])])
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

  const mistakeLines: string[] = [];
  const seenQ = new Set<string>();
  for (const { quizId, result: r } of latestGradedResults(allAttempts)) {
    const qs = quizMap.get(quizId) || [];
    if (mistakeLines.length >= 12) break;
    if (r.isCorrect && r.score >= 0.8) continue;
    const qObj = qs.find((x) => x.id === r.questionId);
    if (!qObj || qObj.sourceVerified === false || seenQ.has(qObj.question)) continue;
    seenQ.add(qObj.question);
    weakUnits.add(qObj.unitIndex || 1);
    mistakeLines.push(
      `- [${qObj.unitLabel} | unitIndex=${qObj.unitIndex}] Missed question: "${qObj.question}" (Key concept: ${qObj.correctAnswer})`
    );
  }
  return mistakeLines;
}

function resolveMistakesQuizContext(
  db: ReturnType<typeof getDb>,
  documentId: string,
  locale: "vi" | "en",
  sourceUnits: Set<number>
): { contextText: string; mistakesBrief: string } {
  const weakUnits = new Set<number>();
  const mistakeLines = collectQuizMistakes(db, documentId, weakUnits);

  const hardCards = db
    .select()
    .from(schema.flashcards)
    .where(eq(schema.flashcards.documentId, documentId))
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
    .where(eq(schema.feynmanChecks.documentId, documentId))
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
      locale === "vi"
        ? "Chưa có lỗ hổng nào từ Quiz, Flashcard hay Feynman Check trong tài liệu này. Hãy làm một bài Quiz thường trước nhé!"
        : "No quiz mistakes, struggling flashcards, or weak Feynman checks found yet. Take a regular quiz first!"
    );
  }

  const weakChunks = Array.from(weakUnits)
    .slice(0, 5)
    .flatMap((u) => getChunksForUnit(documentId, u).slice(0, 2));

  return {
    mistakesBrief: mistakeLines.slice(0, 12).join("\n"),
    contextText: quizContext(weakChunks, 12000, sourceUnits),
  };
}

function resolveRangeOrUnitContext(
  documentId: string,
  parsed: GenerateQuizInput,
  resolvedScope: QuizScope,
  sourceUnits: Set<number>
): { contextText: string; mistakesBrief: string; videoRange: string | undefined } {
  const startU = parsed.startUnit;
  const endU = resolvedScope === "unit" ? startU : Math.max(startU, parsed.endUnit);
  const chunks = getChunksForUnitRange(documentId, startU, endU, 12);
  let videoRange: string | undefined;
  if (
    resolvedScope === "unit" &&
    /^\d+:\d\d.* – \d+:\d\d/.test(chunks[0]?.unitLabel ?? "")
  ) {
    videoRange = chunks[0].unitLabel;
  }
  let mistakesBrief = "";
  if (parsed.remedial && resolvedScope === "unit") {
    const weak = computeDocumentMastery(documentId).weakSpots.find(
      (u) => u.unitIndex === startU
    );
    if (weak) {
      mistakesBrief = [weak.missedTopics.join("\n"), weak.feynmanVerdict]
        .filter(Boolean)
        .join("\n")
        .slice(0, 1500);
    }
  }
  return {
    contextText: quizContext(chunks, 14000, sourceUnits),
    mistakesBrief,
    videoRange,
  };
}

export async function resolveQuizContext(
  db: ReturnType<typeof getDb>,
  doc: { id: string; title: string },
  parsed: GenerateQuizInput,
  resolvedScope: QuizScope,
  model: ReturnType<typeof createLanguageModelFromConfig>
): Promise<ResolvedQuizContext> {
  const sourceUnits = new Set<number>();
  let contextText = "";
  let mistakesBrief = "";
  let videoRange: string | undefined;

  if (resolvedScope === "notes") {
    contextText = resolveNotesQuizContext(db, doc.id, parsed.locale, sourceUnits);
  } else if (resolvedScope === "mistakes") {
    const res = resolveMistakesQuizContext(db, doc.id, parsed.locale, sourceUnits);
    contextText = res.contextText;
    mistakesBrief = res.mistakesBrief;
  } else if (resolvedScope === "book") {
    const whole = await buildWholeDocumentContext({
      documentId: doc.id,
      documentTitle: doc.title,
      mapModel: model,
      locale: parsed.locale,
    });
    contextText = whole.contextText;
    for (const unit of whole.sourceUnits) sourceUnits.add(unit);
  } else {
    const res = resolveRangeOrUnitContext(doc.id, parsed, resolvedScope, sourceUnits);
    contextText = res.contextText;
    mistakesBrief = res.mistakesBrief;
    videoRange = res.videoRange;
  }

  if (!contextText.trim()) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Không tìm thấy nội dung văn bản trong phạm vi đã chọn để tạo Quiz."
        : "No extractable text found in the selected scope to generate a quiz."
    );
  }
  return { contextText, mistakesBrief, videoRange, sourceUnits };
}

export function mapQuizGenerationError(error: unknown, locale: "vi" | "en"): never {
  const messages = locale === "vi" ? viQuiz : enQuiz;
  if (error instanceof Error) {
    if (
      error.name === "TimeoutError" ||
      error.message === "AI structured generation timed out"
    ) {
      throw new ApiError(504, messages.quizGenerationTimeout);
    }
    if (error.message.startsWith("AI returned invalid structured output:")) {
      throw new ApiError(502, messages.quizGenerationInvalid);
    }
  }
  throw error;
}

export function normalizeGeneratedQuestions(
  rawQuestions: Array<{
    id?: string;
    type: "mcq" | "open";
    question: string;
    options?: string[];
    optionExplanations?: Record<string, string>;
    correctAnswer: string;
    explanation?: string;
    hint?: string;
    bloomLevel?: "understand" | "apply" | "case_study" | "adaptive_mix";
    unitIndex?: number;
    unitLabel?: string;
  }>,
  docId: string,
  sourceUnits: Set<number>,
  parsed: GenerateQuizInput,
  resolvedScope: QuizScope,
  videoRange: string | undefined
): QuizQuestion[] {
  let normalizedQuestions: QuizQuestion[] = rawQuestions
    .slice(0, parsed.count)
    .map((q, idx) => ({
      sourceVerified: verifyQuizSource(q, docId, sourceUnits),
      ...normalizeQuizQuestion(
        resolvedScope === "unit"
          ? { ...q, unitIndex: parsed.startUnit, unitLabel: videoRange }
          : q,
        idx,
        parsed.startUnit,
        parsed.bloomLevel,
        parsed.locale,
        true
      ),
    }));

  if (parsed.quizType === "open") {
    return normalizedQuestions.map((q) => ({
      ...q,
      type: "open" as const,
      options: undefined,
      optionExplanations: undefined,
    }));
  }
  if (parsed.quizType === "mcq") {
    const mcqs = normalizedQuestions.filter((q) => q.type === "mcq");
    if (mcqs.length > 0) normalizedQuestions = mcqs;
  }
  return normalizedQuestions;
}

const BLOOM_TAGS: Record<
  GenerateQuizInput["bloomLevel"],
  { vi: string; en: string }
> = {
  adaptive_mix: { vi: "Đa tầng Bloom", en: "Adaptive Bloom" },
  case_study: { vi: "Tình huống", en: "Case Study" },
  apply: { vi: "Vận dụng", en: "Apply" },
  understand: { vi: "Hiểu bài", en: "Understand" },
};

export function buildQuizScopeLabel(
  parsed: GenerateQuizInput,
  resolvedScope: QuizScope,
  videoRange: string | undefined
): string {
  const bloomTag = BLOOM_TAGS[parsed.bloomLevel][parsed.locale];
  const unitWord = parsed.locale === "vi" ? "Mục" : "Unit";
  if (resolvedScope === "mistakes") {
    return parsed.locale === "vi"
      ? `Vá lỗ hổng · ${bloomTag}`
      : `Remedial Weak Spots · ${bloomTag}`;
  }
  if (resolvedScope === "notes") {
    return parsed.locale === "vi"
      ? `Ghi chú & Highlight · ${bloomTag}`
      : `My Notes & Highlights · ${bloomTag}`;
  }
  if (resolvedScope === "book") {
    return parsed.locale === "vi"
      ? `Toàn bộ sách · ${bloomTag}`
      : `Whole Book · ${bloomTag}`;
  }
  if (parsed.startUnit === parsed.endUnit || resolvedScope === "unit") {
    return `${videoRange ?? unitWord + " " + parsed.startUnit} · ${bloomTag}`;
  }
  return `${unitWord} ${parsed.startUnit}–${parsed.endUnit} · ${bloomTag}`;
}
