import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import {
  computeCardRetrievability,
  createInitialFsrsState,
  previewNextIntervals,
} from "@/lib/learning/fsrs";
import { computeDocumentMastery } from "@/lib/learning/mastery";
import { buildDocumentMasteryPromptContext } from "@/lib/ai/mastery-context";
import {
  createFlashcard,
  updateOrReviewFlashcard,
} from "@/features/flashcards/server";

describe("Phase 2 — FSRS Review Logs, Undo, Adaptive Mastery & Study Plan", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-p2-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("logs FSRS reviews in flashcard_reviews, supports clean Undo, and syncs cardType on edit", async () => {
    const doc = await ingestDocument({
      buffer: Buffer.from("# Book\n\n## Ch 1\nSpaced repetition basics.", "utf8"),
      fileName: "fsrs.md",
    });

    const card = createFlashcard({
      documentId: doc.id,
      front: "What is FSRS?",
      back: "Free Spaced Repetition Scheduler",
      cardType: "qa",
      unitIndex: 1,
      unitLabel: "Ch 1",
    });

    expect(computeCardRetrievability(card)).toBeNull();

    // Rate card "good" with hintUsed & recallScore
    const reviewRes = updateOrReviewFlashcard(card.id, {
      rating: "good",
      hintUsed: true,
      recallScore: 0.85,
    });
    expect(reviewRes.flashcard?.reps).toBe(1);
    expect(reviewRes.reviewId).toBeTruthy();
    expect(reviewRes.previousState?.reps).toBe(0);

    const db = getDb();
    const logsAfterReview = db
      .select()
      .from(schema.flashcardReviews)
      .where(eq(schema.flashcardReviews.flashcardId, card.id))
      .all();
    expect(logsAfterReview).toHaveLength(1);
    expect(logsAfterReview[0].rating).toBe("good");
    expect(logsAfterReview[0].hintUsed).toBe(1);
    expect(logsAfterReview[0].recallScore).toBe(0.85);

    // Undo restores previous state and deletes log row
    const undoRes = updateOrReviewFlashcard(card.id, {
      action: "undo_review",
      reviewId: reviewRes.reviewId!,
      previousState: reviewRes.previousState!,
    });
    expect(undoRes.flashcard?.reps).toBe(0);
    const logsAfterUndo = db
      .select()
      .from(schema.flashcardReviews)
      .where(eq(schema.flashcardReviews.flashcardId, card.id))
      .all();
    expect(logsAfterUndo).toHaveLength(0);

    // Editing front to include cloze auto-updates cardType
    const edited = updateOrReviewFlashcard(card.id, {
      front: "Algorithm {{c1::FSRS}} schedules cards.",
    });
    expect(edited.flashcard?.cardType).toBe("cloze");

    // Intervals >= 365 days format in years ("y")
    const longCard = {
      ...createInitialFsrsState(),
      stability: 300,
      difficulty: 3,
      reps: 10,
      state: 2,
      lastReviewAt: Date.now() - 200 * 86_400_000,
    };
    const preview = previewNextIntervals(longCard);
    expect(preview.easy.endsWith("y") || preview.good.endsWith("y")).toBe(true);
  });

  it("does not rate brand-new cards as 85% strong, lets recovered cards graduate from weak, and separates whole-doc Feynman checks", async () => {
    const md = Array.from({ length: 4 }, (_, i) => `## Chapter ${i + 1}\nContent ${i + 1}.`).join(
      "\n\n"
    );
    const doc = await ingestDocument({
      buffer: Buffer.from(md, "utf8"),
      fileName: "mastery.md",
    });

    // Brand-new unreviewed flashcard on Unit 1 should NOT make Unit 1 "strong"
    createFlashcard({
      documentId: doc.id,
      front: "Brand new concept",
      back: "Definition",
      cardType: "qa",
      unitIndex: 1,
      unitLabel: "Chapter 1",
    });

    const initialReport = computeDocumentMastery(doc.id);
    const u1Initial = initialReport.units.find((u) => u.unitIndex === 1);
    expect(u1Initial?.status).toBe("untested");
    expect(u1Initial?.masteryScore).toBeNull();
    expect(initialReport.coveragePercent).toBe(0);

    // Whole-document Feynman check (unitIndex = null) must NOT pollute Unit 1
    const db = getDb();
    const now = Date.now();
    db.insert(schema.feynmanChecks)
      .values({
        id: "feyn_doc_1",
        documentId: doc.id,
        noteId: null,
        unitIndex: null,
        unitLabel: "",
        score: 78,
        verdict: "Solid overview",
        feedbackMarkdown: "...",
        createdAt: now,
      })
      .run();

    // Unit 2 has an old historical lapse (lapses: 3) BUT high stability (25d) and no recent 'again' -> should NOT be trapped in 'weak'
    db.insert(schema.flashcards)
      .values({
        id: "card_recovered",
        documentId: doc.id,
        front: "Recovered concept",
        back: "Answer",
        cardType: "qa",
        unitIndex: 2,
        unitLabel: "Chapter 2",
        stability: 25,
        difficulty: 4,
        scheduledDays: 25,
        reps: 6,
        lapses: 3,
        learningSteps: 0,
        state: 2,
        dueAt: now + 20 * 86_400_000,
        lastReviewAt: now - 2 * 86_400_000,
        createdAt: now - 60 * 86_400_000,
      })
      .run();

    // Unit 3 has a weak Feynman check -> should become a weak spot and appear in studyPlan + mastery AI context
    db.insert(schema.feynmanChecks)
      .values({
        id: "feyn_u3",
        documentId: doc.id,
        noteId: null,
        unitIndex: 3,
        unitLabel: "Chapter 3",
        score: 48,
        verdict: "Missing key causal mechanism",
        feedbackMarkdown: "...",
        createdAt: now,
      })
      .run();

    const report = computeDocumentMastery(doc.id);
    expect(report.documentFeynmanScore).toBe(78);
    expect(report.units.find((u) => u.unitIndex === 1)?.latestFeynmanScore).toBeNull();

    const u2 = report.units.find((u) => u.unitIndex === 2);
    expect(u2?.status).toBe("strong");

    const u3 = report.units.find((u) => u.unitIndex === 3);
    expect(u3?.status).toBe("weak");
    expect(report.weakSpotCount).toBe(1);
    expect(report.testedUnitsCount).toBe(2);
    expect(report.coveragePercent).toBeGreaterThan(0);

    // Study plan should proactively recommend reviewing due flashcards + remedial quiz + Socratic drill
    const planKinds = report.studyPlan.map((s) => s.kind);
    expect(planKinds).toContain("review_flashcards");
    expect(planKinds).toContain("remedial_quiz");
    expect(planKinds).toContain("socratic_drill");

    // Shared Mastery AI Context includes Unit 3 weak spot
    const aiCtxVi = buildDocumentMasteryPromptContext(doc.id, "vi", 3);
    expect(aiCtxVi).toContain("Chapter 3");
    expect(aiCtxVi).toContain("48");
    const aiCtxEn = buildDocumentMasteryPromptContext(doc.id, "en", 3);
    expect(aiCtxEn).toContain("Priority knowledge gaps");
  });
});
