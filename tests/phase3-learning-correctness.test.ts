import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { eq } from "drizzle-orm";
import { fsrs } from "ts-fsrs";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import {
  normalizeQuizQuestion,
  gradeQuizAttempt,
} from "@/features/quiz/server";
import { computeDocumentMastery } from "@/lib/learning/mastery";
import {
  computeCardRetrievability,
  createInitialFsrsState,
  toFsrsCard,
} from "@/lib/learning/fsrs";
import {
  createFlashcard,
  listFlashcards,
  updateOrReviewFlashcard,
} from "@/features/flashcards/server";
import { persistOcrPageText } from "@/features/vision/server";
import {
  formatClozeBack,
  formatClozeFront,
  hasClozeSyntax,
} from "@/lib/learning/cloze";

function setAppSetting(key: string, value: string) {
  const db = getDb();
  db.insert(schema.appSettings)
    .values({ key, value, updatedAt: Date.now() })
    .onConflictDoUpdate({
      target: schema.appSettings.key,
      set: { value, updatedAt: Date.now() },
    })
    .run();
}

describe("Phase 3 learning correctness", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-p3-learning-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    vi.useRealTimers();
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("downgrades unresolvable MCQ answers to open instead of defaulting to option A", () => {
    const downgraded = normalizeQuizQuestion(
      {
        type: "mcq",
        question: "Which statement is correct?",
        options: ["Option one", "Option two", "Option three"],
        correctAnswer: "E",
        explanation: "No matching option.",
      },
      0,
      1,
      "understand",
      "en",
      false
    );
    expect(downgraded.type).toBe("open");
    expect(downgraded.options).toBeUndefined();
    expect(downgraded.correctAnswer).toBe("E");

    const letter = normalizeQuizQuestion(
      {
        type: "mcq",
        question: "Pick C",
        options: ["Alpha", "Beta", "Gamma"],
        correctAnswer: "C",
      },
      0,
      1,
      "understand",
      "en",
      false
    );
    expect(letter.type).toBe("mcq");
    expect(letter.correctAnswer).toBe("Gamma");
  });

  it("grades MCQ by option text and by letter for legacy/API answers", async () => {
    const doc = await ingestDocument({
      buffer: Buffer.from("# Quiz\n\n## Unit 1\nContent for grading.", "utf8"),
      fileName: "quiz-grade.md",
    });
    const db = getDb();
    const quizId = "quiz_grade_test";
    db.insert(schema.quizzes)
      .values({
        id: quizId,
        documentId: doc.id,
        title: "Grading",
        scopeLabel: "Unit 1",
        questionsJson: JSON.stringify([
          {
            id: "q1",
            type: "mcq",
            question: "Pick Beta",
            options: ["Alpha", "Beta", "Gamma"],
            correctAnswer: "Beta",
            explanation: "",
            bloomLevel: "understand",
            unitIndex: 1,
            unitLabel: "Unit 1",
          },
          {
            id: "q2",
            type: "mcq",
            question: "Pick Two",
            options: ["One", "Two"],
            correctAnswer: "Two",
            explanation: "",
            bloomLevel: "understand",
            unitIndex: 1,
            unitLabel: "Unit 1",
          },
          {
            id: "q3",
            type: "mcq",
            question: "Legacy letter answer",
            options: ["Red", "Blue"],
            correctAnswer: "B",
            explanation: "",
            bloomLevel: "understand",
            unitIndex: 1,
            unitLabel: "Unit 1",
          },
        ]),
        createdAt: Date.now(),
      })
      .run();

    const graded = await gradeQuizAttempt({
      quizId,
      answers: { q1: "B", q2: "two", q3: "Blue" },
      locale: "en",
    });
    expect(graded.results.map((r) => r.isCorrect)).toEqual([true, true, true]);
    expect(graded.score).toBe(3);
  });

  it("ignores AI-graded failures and fractional misses correctly in mastery", async () => {
    const doc = await ingestDocument({
      buffer: Buffer.from(
        "# Mastery\n\n## Unit 1\nFirst unit content.\n\n## Unit 2\nSecond unit content.",
        "utf8"
      ),
      fileName: "mastery-p3.md",
    });
    const db = getDb();
    const now = Date.now();
    const unitCount = db
      .select({ totalUnits: schema.documents.totalUnits })
      .from(schema.documents)
      .where(eq(schema.documents.id, doc.id))
      .get()!.totalUnits;

    // Failed open grading must not be counted as a quiz miss.
    const quiz1 = "quiz_mastery_failed";
    db.insert(schema.quizzes)
      .values({
        id: quiz1,
        documentId: doc.id,
        title: "Failed grading",
        scopeLabel: "Unit 1",
        questionsJson: JSON.stringify([
          {
            id: "q_open",
            type: "open",
            question: "Explain the mechanism.",
            correctAnswer: "Reference answer",
            explanation: "",
            bloomLevel: "understand",
            unitIndex: 1,
            unitLabel: "Unit 1",
          },
          {
            id: "q_mcq",
            type: "mcq",
            question: "Pick A",
            options: ["A", "B"],
            correctAnswer: "A",
            explanation: "",
            bloomLevel: "understand",
            unitIndex: 1,
            unitLabel: "Unit 1",
          },
        ]),
        createdAt: now,
      })
      .run();
    db.insert(schema.quizAttempts)
      .values({
        id: "att_failed",
        quizId: quiz1,
        answersJson: JSON.stringify({ q_open: "long answer", q_mcq: "A" }),
        resultsJson: JSON.stringify([
          {
            questionId: "q_open",
            isCorrect: false,
            score: 0,
            feedback: "grading failed",
            gradingStatus: "failed",
          },
          {
            questionId: "q_mcq",
            isCorrect: true,
            score: 1,
            feedback: "",
            gradingStatus: "graded",
          },
        ]),
        score: 1,
        maxScore: 2,
        createdAt: now,
      })
      .run();

    const report1 = computeDocumentMastery(doc.id);
    const u1 = report1.units.find((u) => u.unitIndex === 1);
    expect(u1?.missedTopics).not.toContain("Explain the mechanism.");
    expect(u1?.status).not.toBe("weak");
    expect(u1?.quizTotal).toBe(1);
    expect(u1?.quizCorrect).toBe(1);

    // Add a second quiz where one fractional open answer is missed: 4.35/5 = 87%
    // should not be classified "strong" despite a missed question.
    const quiz2 = "quiz_mastery_fraction";
    const questions = Array.from({ length: 5 }, (_, idx) => ({
      id: `fq_${idx + 1}`,
      type: idx === 4 ? "open" : "mcq",
      question: `Question ${idx + 1}`,
      options: idx === 4 ? undefined : ["Yes", "No"],
      correctAnswer: idx === 4 ? "Reference" : "Yes",
      explanation: "",
      bloomLevel: "understand",
      unitIndex: 1,
      unitLabel: "Unit 1",
    }));
    db.insert(schema.quizzes)
      .values({
        id: quiz2,
        documentId: doc.id,
        title: "Fractional",
        scopeLabel: "Unit 1",
        questionsJson: JSON.stringify(questions),
        createdAt: now + 1000,
      })
      .run();
    db.insert(schema.quizAttempts)
      .values({
        id: "att_fraction",
        quizId: quiz2,
        answersJson: JSON.stringify({}),
        resultsJson: JSON.stringify([
          { questionId: "fq_1", isCorrect: true, score: 1, feedback: "", gradingStatus: "graded" },
          { questionId: "fq_2", isCorrect: true, score: 1, feedback: "", gradingStatus: "graded" },
          { questionId: "fq_3", isCorrect: true, score: 1, feedback: "", gradingStatus: "graded" },
          { questionId: "fq_4", isCorrect: true, score: 1, feedback: "", gradingStatus: "graded" },
          { questionId: "fq_5", isCorrect: false, score: 0.35, feedback: "", gradingStatus: "graded" },
        ]),
        score: 4.35,
        maxScore: 5,
        createdAt: now + 1000,
      })
      .run();

    const report2 = computeDocumentMastery(doc.id);
    const u1b = report2.units.find((u) => u.unitIndex === 1);
    expect(u1b?.missedTopics).toContain("Question 5");
    expect(u1b?.status).not.toBe("strong");
    expect(unitCount).toBeGreaterThanOrEqual(2);
  });

  it("uses the FSRS-6 forgetting curve for retrievability", () => {
    const now = Date.now();
    const card = {
      ...createInitialFsrsState(),
      reps: 5,
      state: 2,
      stability: 10,
      difficulty: 5,
      lastReviewAt: now - 100 * 86_400_000,
      dueAt: now - 100 * 86_400_000,
    };
    const referenceScheduler = fsrs({
      enable_fuzz: false,
      enable_short_term: true,
    });
    const expected = referenceScheduler.retrievability(
      toFsrsCard(card),
      new Date(now)
    );
    const actual = computeCardRetrievability(card, now);
    expect(actual).not.toBeNull();
    expect(actual!).toBeCloseTo(expected, 6);
    // Old approximation 1/(1 + t/(9S)) returned ~0.09 for this card.
    expect(actual!).toBeGreaterThan(0.4);
  });

  it("excludes suspended and buried cards from due counts consistently", async () => {
    const doc = await ingestDocument({
      buffer: Buffer.from("# Due\n\n## Unit 1\nContent.", "utf8"),
      fileName: "due.md",
    });
    const db = getDb();
    const a = createFlashcard({
      documentId: doc.id,
      front: "Due card",
      back: "Answer",
      cardType: "qa",
      unitIndex: 1,
      unitLabel: "Unit 1",
    });
    createFlashcard({
      documentId: doc.id,
      front: "Suspended card",
      back: "Answer",
      cardType: "qa",
      unitIndex: 1,
      unitLabel: "Unit 1",
    });
    createFlashcard({
      documentId: doc.id,
      front: "Buried card",
      back: "Answer",
      cardType: "qa",
      unitIndex: 1,
      unitLabel: "Unit 1",
    });
    db.update(schema.flashcards)
      .set({ isSuspended: 1 })
      .where(eq(schema.flashcards.front, "Suspended card"))
      .run();
    db.update(schema.flashcards)
      .set({ buriedUntil: Date.now() + 86_400_000 })
      .where(eq(schema.flashcards.front, "Buried card"))
      .run();

    const listed = listFlashcards({ documentId: doc.id });
    expect(listed.dueCount).toBe(1);
    expect(listed.flashcards.find((c) => c.id === a.id)?.isDue).toBe(true);

    const mastery = computeDocumentMastery(doc.id);
    expect(mastery.dueFlashcardsCount).toBe(1);
    expect(mastery.units.find((u) => u.unitIndex === 1)?.flashcardsDue).toBe(1);
  });

  it("undoes only the latest review using the server-side snapshot, ignoring tampered client state", async () => {
    const doc = await ingestDocument({
      buffer: Buffer.from("# Undo\n\n## Unit 1\nContent.", "utf8"),
      fileName: "undo.md",
    });
    const card = createFlashcard({
      documentId: doc.id,
      front: "Undo Q",
      back: "Undo A",
      cardType: "qa",
      unitIndex: 1,
      unitLabel: "Unit 1",
    });
    const first = updateOrReviewFlashcard(card.id, { rating: "good" });
    const second = updateOrReviewFlashcard(card.id, { rating: "easy" });
    expect(second.flashcard?.reps).toBe(2);
    expect(second.previousState?.reps).toBe(1);

    // A stale review id is rejected.
    expect(() =>
      updateOrReviewFlashcard(card.id, {
        action: "undo_review",
        reviewId: first.reviewId || undefined,
      })
    ).toThrow(/most recent/i);

    // Tampered previousState must not overwrite the server snapshot.
    const undo = updateOrReviewFlashcard(card.id, {
      action: "undo_review",
      reviewId: second.reviewId || undefined,
      previousState: { ...second.previousState!, reps: 99 },
    });
    expect(undo.flashcard?.reps).toBe(1);
    expect(undo.flashcard?.reps).not.toBe(99);
  });

  it("applies daily new-card caps globally across documents", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 15, 10, 0, 0));
    setAppSetting("fsrsDailyNewLimit", "1");
    const docA = await ingestDocument({
      buffer: Buffer.from("# Doc A\n\n## Unit 1\nContent A.", "utf8"),
      fileName: "cap-a.md",
    });
    const docB = await ingestDocument({
      buffer: Buffer.from("# Doc B\n\n## Unit 1\nContent B.", "utf8"),
      fileName: "cap-b.md",
    });
    const cardA = createFlashcard({
      documentId: docA.id,
      front: "A card",
      back: "Answer A",
      cardType: "qa",
      unitIndex: 1,
      unitLabel: "Unit 1",
    });
    createFlashcard({
      documentId: docB.id,
      front: "B card",
      back: "Answer B",
      cardType: "qa",
      unitIndex: 1,
      unitLabel: "Unit 1",
    });

    updateOrReviewFlashcard(cardA.id, { rating: "good" });

    const dueInB = listFlashcards({ documentId: docB.id, dueOnly: true });
    expect(dueInB.dailyStats.newStudiedToday).toBe(1);
    expect(dueInB.dueCount).toBe(0);
    expect(dueInB.flashcards).toHaveLength(0);
  });

  it("re-numbers OCR chunks by unit order when filling an earlier page later", async () => {
    const db = getDb();
    const now = Date.now();
    const docId = "doc_ocr_order";
    db.insert(schema.documents)
      .values({
        id: docId,
        title: "Scanned PDF",
        fileType: "pdf",
        fileName: "scanned.pdf",
        filePath: "uploads/scanned.pdf",
        totalUnits: 3,
        currentUnit: 1,
        ocrStatus: "needed",
        scannedPagesJson: JSON.stringify([1, 2, 3]),
        createdAt: now,
        lastOpenedAt: now,
      })
      .run();
    // Simulate pages 2 and 3 having been OCR'd first.
    db.insert(schema.documentChunks)
      .values([
        {
          documentId: docId,
          chunkIndex: 0,
          unitIndex: 2,
          unitLabel: "Page 2",
          heading: "",
          content: "Page 2 content",
        },
        {
          documentId: docId,
          chunkIndex: 1,
          unitIndex: 3,
          unitLabel: "Page 3",
          heading: "",
          content: "Page 3 content",
        },
      ])
      .run();

    const result = persistOcrPageText({
      documentId: docId,
      unitIndex: 1,
      extractedText: "Page 1 OCR content",
    });
    expect(result.chunksCreated).toBe(1);

    const chunks = db
      .select({
        chunkIndex: schema.documentChunks.chunkIndex,
        unitIndex: schema.documentChunks.unitIndex,
      })
      .from(schema.documentChunks)
      .where(eq(schema.documentChunks.documentId, docId))
      .orderBy(schema.documentChunks.chunkIndex)
      .all();
    expect(chunks.map((c) => c.unitIndex)).toEqual([1, 2, 3]);
    expect(chunks.map((c) => c.chunkIndex)).toEqual([0, 1, 2]);
  });

  it("supports escaped :: and braces inside cloze answers and hints", () => {
    const front = "Use {{c1::std\\::vector}} for dynamic arrays.";
    expect(hasClozeSyntax(front)).toBe(true);
    expect(formatClozeFront(front)).toBe("Use **[...]** for dynamic arrays.");
    expect(formatClozeBack(front)).toBe("Use **std::vector** for dynamic arrays.");

    const hinted = "Use {{c1::answer\\::part::a hint with \\{braces\\}}} here.";
    expect(formatClozeBack(hinted)).toBe("Use **answer::part** here.");
    expect(formatClozeFront(hinted)).toBe("Use **[... (a hint with {braces})]** here.");
  });
});
