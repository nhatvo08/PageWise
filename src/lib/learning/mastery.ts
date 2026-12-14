import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";
import {
  getDocumentEmbeddingStats,
  type EmbeddingStats,
} from "@/lib/ai/retrieval";
import type { QuizQuestion } from "@/app/api/quizzes/route";

export type MasteryStatus = "weak" | "developing" | "strong" | "untested";

export interface UnitMasteryItem {
  unitIndex: number;
  unitLabel: string;
  quizCorrect: number;
  quizTotal: number;
  flashcardsTotal: number;
  flashcardsDue: number;
  flashcardsLapses: number;
  latestFeynmanScore: number | null;
  feynmanVerdict: string;
  notesCount: number;
  highlightsCount: number;
  masteryScore: number | null;
  status: MasteryStatus;
  missedTopics: string[];
}

export interface DocumentMasteryReport {
  documentId: string;
  overallScore: number | null;
  weakSpotCount: number;
  dueFlashcardsCount: number;
  totalQuizAttempts: number;
  totalFeynmanChecks: number;
  units: UnitMasteryItem[];
  weakSpots: UnitMasteryItem[];
  embeddings: EmbeddingStats;
}

export function computeDocumentMastery(
  documentId: string
): DocumentMasteryReport {
  const db = getDb();
  const now = Date.now();

  const unitMap = new Map<number, UnitMasteryItem>();
  const ensureUnit = (unitIndex: number, unitLabel?: string): UnitMasteryItem => {
    const idx = Math.max(1, unitIndex || 1);
    const existing = unitMap.get(idx);
    if (existing) {
      if (!existing.unitLabel && unitLabel) existing.unitLabel = unitLabel;
      return existing;
    }
    const created: UnitMasteryItem = {
      unitIndex: idx,
      unitLabel: unitLabel || `Mục ${idx}`,
      quizCorrect: 0,
      quizTotal: 0,
      flashcardsTotal: 0,
      flashcardsDue: 0,
      flashcardsLapses: 0,
      latestFeynmanScore: null,
      feynmanVerdict: "",
      notesCount: 0,
      highlightsCount: 0,
      masteryScore: null,
      status: "untested",
      missedTopics: [],
    };
    unitMap.set(idx, created);
    return created;
  };

  // 1. Quizzes & Attempts
  const docQuizzes = db
    .select()
    .from(schema.quizzes)
    .where(eq(schema.quizzes.documentId, documentId))
    .all();

  const quizQuestionsById = new Map(
    docQuizzes.map((q) => [
      q.id,
      safeJsonParse<QuizQuestion[]>(q.questionsJson, []),
    ])
  );
  const quizIds = new Set(docQuizzes.map((q) => q.id));

  const attempts = db
    .select()
    .from(schema.quizAttempts)
    .orderBy(desc(schema.quizAttempts.createdAt))
    .all()
    .filter((a) => quizIds.has(a.quizId));

  // Use latest attempt per quiz so retaking and fixing mistakes improves mastery!
  const latestAttemptByQuiz = new Map<
    string,
    typeof schema.quizAttempts.$inferSelect
  >();
  for (const a of attempts) {
    if (!latestAttemptByQuiz.has(a.quizId)) {
      latestAttemptByQuiz.set(a.quizId, a);
    }
  }

  for (const att of latestAttemptByQuiz.values()) {
    const qs = quizQuestionsById.get(att.quizId) || [];
    const results = safeJsonParse<
      Array<{ questionId: string; isCorrect: boolean; score: number }>
    >(att.resultsJson, []);
    for (const r of results) {
      const q = qs.find((x) => x.id === r.questionId);
      if (!q) continue;
      const item = ensureUnit(q.unitIndex, q.unitLabel);
      item.quizTotal += 1;
      item.quizCorrect += r.score ?? (r.isCorrect ? 1 : 0);
      if (!r.isCorrect && item.missedTopics.length < 4) {
        item.missedTopics.push(q.question.slice(0, 120));
      }
    }
  }

  // 2. Flashcards & FSRS lapses
  const cards = db
    .select()
    .from(schema.flashcards)
    .where(eq(schema.flashcards.documentId, documentId))
    .all();

  let dueFlashcardsCount = 0;
  for (const c of cards) {
    const item = ensureUnit(c.unitIndex, c.unitLabel);
    item.flashcardsTotal += 1;
    if (c.dueAt <= now) {
      item.flashcardsDue += 1;
      dueFlashcardsCount += 1;
    }
    item.flashcardsLapses += c.lapses;
    if (c.lapses > 0 && item.missedTopics.length < 4) {
      item.missedTopics.push(c.front.slice(0, 120));
    }
  }

  // 3. Feynman Check history
  const feynmanRows = db
    .select()
    .from(schema.feynmanChecks)
    .where(eq(schema.feynmanChecks.documentId, documentId))
    .orderBy(desc(schema.feynmanChecks.createdAt))
    .all();

  for (const f of feynmanRows) {
    const item = ensureUnit(f.unitIndex || 1, f.unitLabel || undefined);
    if (item.latestFeynmanScore === null) {
      item.latestFeynmanScore = f.score;
      item.feynmanVerdict = f.verdict || "";
    }
  }

  // 4. Notes & Highlights density
  const noteRows = db
    .select({
      unitIndex: schema.notes.unitIndex,
      unitLabel: schema.notes.unitLabel,
    })
    .from(schema.notes)
    .where(eq(schema.notes.documentId, documentId))
    .all();
  for (const n of noteRows) {
    if (n.unitIndex) {
      const item = ensureUnit(n.unitIndex, n.unitLabel || undefined);
      item.notesCount += 1;
    }
  }

  const hlRows = db
    .select({
      unitIndex: schema.highlights.unitIndex,
      unitLabel: schema.highlights.unitLabel,
    })
    .from(schema.highlights)
    .where(eq(schema.highlights.documentId, documentId))
    .all();
  for (const h of hlRows) {
    const item = ensureUnit(h.unitIndex, h.unitLabel || undefined);
    item.highlightsCount += 1;
  }

  // Compute composite mastery score per unit
  const units = Array.from(unitMap.values()).sort(
    (a, b) => a.unitIndex - b.unitIndex
  );

  const scoredValues: number[] = [];
  for (const u of units) {
    const signals: Array<{ score: number; weight: number }> = [];

    if (u.quizTotal > 0) {
      signals.push({
        score: Math.round((u.quizCorrect / u.quizTotal) * 100),
        weight: 0.45,
      });
    }
    if (u.latestFeynmanScore !== null) {
      signals.push({
        score: u.latestFeynmanScore,
        weight: 0.35,
      });
    }
    if (u.flashcardsTotal > 0) {
      const lapsePenalty = Math.min(70, u.flashcardsLapses * 18);
      const duePenalty = u.flashcardsDue > 0 ? 10 : 0;
      signals.push({
        score: Math.max(15, 95 - lapsePenalty - duePenalty),
        weight: 0.25,
      });
    }

    if (signals.length > 0) {
      const totalWeight = signals.reduce((s, x) => s + x.weight, 0);
      const weighted =
        signals.reduce((s, x) => s + x.score * x.weight, 0) / totalWeight;
      u.masteryScore = Math.round(weighted);
      scoredValues.push(u.masteryScore);

      const hasQuizWeakness =
        u.quizTotal > 0 && u.quizTotal - u.quizCorrect >= 1 && u.quizCorrect / u.quizTotal < 0.7;
      const hasLapseWeakness = u.flashcardsLapses >= 2;
      const hasFeynmanWeakness =
        u.latestFeynmanScore !== null && u.latestFeynmanScore < 68;

      if (
        u.masteryScore < 65 ||
        hasQuizWeakness ||
        hasLapseWeakness ||
        hasFeynmanWeakness
      ) {
        u.status = "weak";
      } else if (u.masteryScore < 82) {
        u.status = "developing";
      } else {
        u.status = "strong";
      }
    } else {
      u.masteryScore = null;
      u.status = "untested";
    }
  }

  const weakSpots = units
    .filter((u) => u.status === "weak")
    .sort((a, b) => (a.masteryScore ?? 100) - (b.masteryScore ?? 100));

  const overallScore =
    scoredValues.length > 0
      ? Math.round(
          scoredValues.reduce((s, x) => s + x, 0) / scoredValues.length
        )
      : null;

  return {
    documentId,
    overallScore,
    weakSpotCount: weakSpots.length,
    dueFlashcardsCount,
    totalQuizAttempts: attempts.length,
    totalFeynmanChecks: feynmanRows.length,
    units,
    weakSpots,
    embeddings: getDocumentEmbeddingStats(documentId),
  };
}
