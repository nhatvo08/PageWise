import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import {
  batchCreateFlashcards,
  createFlashcard,
  listFlashcards,
  unburyFlashcards,
  updateOrReviewFlashcard,
} from "@/features/flashcards/server";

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

describe("Phase 2 FSRS policies: daily caps, bury siblings, leech detection, and quiz-mistake batch", () => {
  let tmpDir: string;
  let docId: string;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-fsrs-p2-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();

    const doc = await ingestDocument({
      buffer: Buffer.from(
        "# Memory Systems\n\n## Section 1\nActive recall and spaced repetition outperform passive rereading.",
        "utf8"
      ),
      fileName: "memory.md",
    });
    docId = doc.id;
  });

  afterEach(() => {
    vi.useRealTimers();
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("enforces daily new-card cap and supports extraNew expansion", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 15, 10, 0, 0));
    setAppSetting("fsrsDailyNewLimit", "2");

    for (let i = 1; i <= 4; i++) {
      createFlashcard({
        documentId: docId,
        front: `Concept Q${i}`,
        back: `Answer A${i}`,
        cardType: "qa",
        unitIndex: 1,
        unitLabel: "Mục 1",
      });
    }

    const capped = listFlashcards({ documentId: docId });
    expect(capped.dueCount).toBe(2);
    expect(capped.dailyStats.rawDueCount).toBe(4);
    expect(capped.dailyStats.cappedDueCount).toBe(2);
    expect(capped.dailyStats.newLimit).toBe(2);

    const expanded = listFlashcards({ documentId: docId, extraNew: 2 });
    expect(expanded.dueCount).toBe(4);
    expect(expanded.dailyStats.newLimit).toBe(4);
  });

  it("buries sibling cloze cards on review and restores them cleanly on undo or unbury", () => {
    setAppSetting("fsrsBurySiblings", "true");

    const { flashcards: created } = batchCreateFlashcards({
      action: "batch-create",
      documentId: docId,
      deduplicate: false,
      cards: [
        {
          front: "{{c1::Active recall}} strengthens memory retrieval.",
          back: "Active recall",
          cardType: "cloze",
          unitIndex: 1,
          unitLabel: "Mục 1",
        },
        {
          front: "Active recall strengthens {{c1::memory retrieval}}.",
          back: "memory retrieval",
          cardType: "cloze",
          unitIndex: 1,
          unitLabel: "Mục 1",
        },
      ],
    });

    expect(created).toHaveLength(2);
    expect(created[0].siblingGroupId).toBeTruthy();
    expect(created[0].siblingGroupId).toBe(created[1].siblingGroupId);

    const rev = updateOrReviewFlashcard(created[0].id, { rating: "good" });
    expect(rev.buriedSiblingIds).toEqual([created[1].id]);

    const afterReview = listFlashcards({ documentId: docId });
    const siblingCard = afterReview.flashcards.find(
      (c) => c.id === created[1].id
    );
    expect(siblingCard?.isBuried).toBe(true);
    expect(siblingCard?.isDue).toBe(false);
    expect(afterReview.dailyStats.buriedCount).toBe(1);

    // Undo restores the buried sibling immediately
    updateOrReviewFlashcard(created[0].id, {
      action: "undo_review",
      reviewId: rev.reviewId || undefined,
      previousState: rev.previousState!,
      previousIsLeech: rev.previousIsLeech,
      buriedSiblingIds: rev.buriedSiblingIds,
    });

    const afterUndo = listFlashcards({ documentId: docId });
    const restoredSibling = afterUndo.flashcards.find(
      (c) => c.id === created[1].id
    );
    expect(restoredSibling?.isBuried).toBe(false);
    expect(restoredSibling?.isDue).toBe(true);

    // Re-review and test explicit unburyFlashcards()
    updateOrReviewFlashcard(created[0].id, { rating: "good" });
    unburyFlashcards(docId);
    const afterUnbury = listFlashcards({ documentId: docId });
    expect(afterUnbury.dailyStats.buriedCount).toBe(0);
  });

  it("flags leech cards automatically at threshold, clears leech flag on rewrite, and respects suspend", () => {
    setAppSetting("fsrsLeechThreshold", "2");

    const card = createFlashcard({
      documentId: docId,
      front: "Hard formula question",
      back: "Complex derivation",
      cardType: "qa",
      unitIndex: 1,
      unitLabel: "Mục 1",
    });

    // Simulate a reviewed card with 1 prior lapse then forget it again -> lapses reaches 2 -> isLeech = 1
    const db = getDb();
    db.update(schema.flashcards)
      .set({
        state: 2,
        reps: 3,
        lapses: 1,
        stability: 5,
        difficulty: 6,
      })
      .where(eq(schema.flashcards.id, card.id))
      .run();

    const lapsed = updateOrReviewFlashcard(card.id, { rating: "again" });
    expect(lapsed.flashcard?.lapses).toBe(2);
    expect(lapsed.flashcard?.isLeech).toBe(true);

    // Rewriting/editing the card clears the leech flag automatically
    const rewritten = updateOrReviewFlashcard(card.id, {
      front: "Atomic simplified question",
      back: "Crisp answer + mnemonic",
    });
    expect(rewritten.flashcard?.isLeech).toBe(false);

    // Suspending removes card from due queue
    updateOrReviewFlashcard(card.id, { isSuspended: true });
    const listed = listFlashcards({ documentId: docId });
    expect(listed.dueCount).toBe(0);
    expect(listed.dailyStats.suspendedCount).toBe(1);
  });

  it("batch-creates flashcards from quiz mistakes with deduplication and attempt traceability", () => {
    createFlashcard({
      documentId: docId,
      front: "What is the role of the hippocampus in memory consolidation?",
      back: "Transfers short-term memories into long-term cortical storage.",
      cardType: "qa",
      unitIndex: 1,
      unitLabel: "Mục 1",
    });

    const batchRes = batchCreateFlashcards({
      action: "batch-create",
      documentId: docId,
      sourceQuizAttemptId: "attempt_quiz_42",
      deduplicate: true,
      cards: [
        {
          front: "What is the role of the hippocampus in memory consolidation?",
          back: "Duplicate question should be skipped.",
          cardType: "qa",
          unitIndex: 1,
          unitLabel: "Mục 1",
        },
        {
          front: "Why does interleaving improve transfer learning?",
          back: "Forces discrimination between problem types.",
          cardType: "qa",
          unitIndex: 1,
          unitLabel: "Mục 1",
        },
      ],
    });

    expect(batchRes.skippedDuplicates).toBe(1);
    expect(batchRes.flashcards).toHaveLength(1);
    expect(batchRes.flashcards[0].sourceQuizAttemptId).toBe("attempt_quiz_42");
  });
});
