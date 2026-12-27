import { parseFsrsAdvancedSettings, resolveSetting } from "@/features/settings/server";
import { recordLearningEvidence, resolveOrSeedUnitConcept } from "@/features/concepts/server";
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId } from "@/lib/utils";
import { previewNextIntervals, scheduleFlashcardReview, type StoredFlashcardFsrs } from "@/lib/learning/fsrs";
import { ratingToOutcomeScore } from "@/lib/learning/calibration";
import { hasClozeSyntax } from "@/lib/learning/cloze";
import { getFsrsPolicyConfig, getLocalDayBounds } from "./fsrs-policy";
import { ApiError } from "@/shared/api/route-handler";
import { parseImageOcclusionData, type PatchFlashcardInput } from "./schemas";

export function updateOrReviewFlashcard(
  id: string,
  parsed: PatchFlashcardInput
) {
  const db = getDb();
  const sqlite = getSqlite();

  const existing = db
    .select()
    .from(schema.flashcards)
    .where(eq(schema.flashcards.id, id))
    .get();
  if (!existing) {
    throw new ApiError(404, "Flashcard not found");
  }

  const policy = getFsrsPolicyConfig();
  const tuning = parseFsrsAdvancedSettings(resolveSetting("fsrsAdvancedSettings").value);

  // Handle single-card unbury
  if (parsed.action === "unbury") {
    db.update(schema.flashcards)
      .set({ buriedUntil: null })
      .where(eq(schema.flashcards.id, id))
      .run();
    const unburied = db
      .select()
      .from(schema.flashcards)
      .where(eq(schema.flashcards.id, id))
      .get();
    return {
      flashcard: unburied
        ? {
            ...unburied,
            isDue: unburied.dueAt <= Date.now() && unburied.isSuspended === 0,
            isBuried: false,
            isSuspended: unburied.isSuspended === 1,
            isLeech: unburied.isLeech === 1,
            nextIntervals: previewNextIntervals(unburied, undefined, tuning),
          }
        : null,
    };
  }

  // Handle Undo of the most recent FSRS rating. The pre-review state is read
  // from the review row written by the server — never trusted from the client.
  if (parsed.action === "undo_review") {
    const latestReview = db
      .select()
      .from(schema.flashcardReviews)
      .where(eq(schema.flashcardReviews.flashcardId, id))
      .orderBy(desc(schema.flashcardReviews.reviewedAt), desc(sql`rowid`))
      .get();
    if (!latestReview) {
      throw new ApiError(409, "No review found to undo");
    }
    if (parsed.reviewId && parsed.reviewId !== latestReview.id) {
      throw new ApiError(
        409,
        "Only the most recent review can be undone. Reload the card and try again."
      );
    }
    const currentMatchesReview =
      existing.state === latestReview.stateAfter &&
      existing.scheduledDays === latestReview.scheduledDays &&
      Math.abs(existing.stability - latestReview.stabilityAfter) < 1e-6 &&
      Math.abs(existing.difficulty - latestReview.difficultyAfter) < 1e-6;
    if (!currentMatchesReview) {
      throw new ApiError(
        409,
        "The card changed since this review. Reload it before undoing."
      );
    }
    if (!latestReview.previousStateJson) {
      throw new ApiError(
        409,
        "This review was recorded by an older version and cannot be undone safely."
      );
    }

    let snapshot: (StoredFlashcardFsrs & { isLeech?: boolean; autoSuspended?: boolean }) | null = null;
    try {
      snapshot = JSON.parse(latestReview.previousStateJson) as StoredFlashcardFsrs & {
        isLeech?: boolean;
      };
    } catch {
      snapshot = null;
    }
    if (
      !snapshot ||
      !Number.isFinite(snapshot.stability) ||
      !Number.isFinite(snapshot.difficulty) ||
      !Number.isFinite(snapshot.scheduledDays) ||
      !Number.isFinite(snapshot.reps) ||
      !Number.isFinite(snapshot.lapses) ||
      !Number.isFinite(snapshot.learningSteps) ||
      !Number.isFinite(snapshot.state) ||
      !Number.isFinite(snapshot.dueAt) ||
      !(
        snapshot.lastReviewAt === null ||
        Number.isFinite(snapshot.lastReviewAt)
      )
    ) {
      throw new ApiError(409, "Stored review snapshot is invalid");
    }

    const buriedSiblingIds: string[] = [];
    const undoTx = sqlite.transaction(() => {
      db.update(schema.flashcards)
        .set({
          stability: snapshot.stability,
          difficulty: snapshot.difficulty,
          scheduledDays: snapshot.scheduledDays,
          reps: snapshot.reps,
          lapses: snapshot.lapses,
          learningSteps: snapshot.learningSteps,
          state: snapshot.state,
          dueAt: snapshot.dueAt,
          lastReviewAt: snapshot.lastReviewAt,
          isLeech: snapshot.isLeech ? 1 : 0,
          ...(snapshot.autoSuspended ? { isSuspended: 0 } : {}),
        })
        .where(eq(schema.flashcards.id, id))
        .run();

      if (existing.siblingGroupId) {
        const siblings = db
          .select()
          .from(schema.flashcards)
          .where(
            and(
              eq(schema.flashcards.siblingGroupId, existing.siblingGroupId),
              ne(schema.flashcards.id, id)
            )
          )
          .all();
        const ids = siblings
          .filter(
            (s) =>
              s.buriedUntil !== null &&
              s.buriedUntil >= latestReview.reviewedAt
          )
          .map((s) => s.id);
        if (ids.length > 0) {
          buriedSiblingIds.push(...ids);
          db.update(schema.flashcards)
            .set({ buriedUntil: null })
            .where(inArray(schema.flashcards.id, ids))
            .run();
        }
      }

      db.delete(schema.flashcardReviews)
        .where(eq(schema.flashcardReviews.id, latestReview.id))
        .run();
    });
    undoTx();

    const restored = db
      .select()
      .from(schema.flashcards)
      .where(eq(schema.flashcards.id, id))
      .get();

    return {
      flashcard: restored
        ? {
            ...restored,
            isDue:
              restored.dueAt <= Date.now() &&
              restored.isSuspended === 0 &&
              !(restored.buriedUntil && restored.buriedUntil > Date.now()),
            isBuried: Boolean(
              restored.buriedUntil && restored.buriedUntil > Date.now()
            ),
            isSuspended: restored.isSuspended === 1,
            isLeech: restored.isLeech === 1,
            nextIntervals: previewNextIntervals(restored, undefined, tuning),
          }
        : null,
      buriedSiblingIds,
    };
  }

  const updates: Partial<typeof schema.flashcards.$inferInsert> = {};
  let editedContent = false;
  if (parsed.front !== undefined) {
    const cleanFront = parsed.front.trim();
    updates.front = cleanFront;
    if (existing.cardType !== "image_occlusion") {
      updates.cardType = hasClozeSyntax(cleanFront) ? "cloze" : "qa";
    }
    editedContent = true;
  }
  if (parsed.back !== undefined) {
    updates.back = parsed.back.trim();
    editedContent = true;
  }
  if (parsed.isSuspended !== undefined) {
    updates.isSuspended = parsed.isSuspended ? 1 : 0;
  }
  if (parsed.isLeech !== undefined) {
    updates.isLeech = parsed.isLeech ? 1 : 0;
  } else if (editedContent && existing.isLeech === 1) {
    // Editing/rewriting a leech card clears the leech flag so it gets a fresh start
    updates.isLeech = 0;
  }

  let reviewId: string | null = null;
  let previousState: StoredFlashcardFsrs | null = null;
  let buriedSiblingIds: string[] = [];
  const previousIsLeech = existing.isLeech === 1;

  if (parsed.rating) {
    previousState = {
      stability: existing.stability,
      difficulty: existing.difficulty,
      scheduledDays: existing.scheduledDays,
      reps: existing.reps,
      lapses: existing.lapses,
      learningSteps: existing.learningSteps,
      state: existing.state,
      dueAt: existing.dueAt,
      lastReviewAt: existing.lastReviewAt,
    };
    const now = new Date();
    const nextFsrs = scheduleFlashcardReview(previousState, parsed.rating, now, tuning);
    Object.assign(updates, nextFsrs);
    if (
      nextFsrs.lapses > existing.lapses &&
      nextFsrs.lapses >= policy.leechThreshold
    ) {
      updates.isLeech = 1;
      if (tuning.leechAction === "suspend") updates.isSuspended = 1;
    }
    reviewId = createId("frev");

    const rating = parsed.rating;
    const { endOfDayMs } = getLocalDayBounds(now.getTime());

    const reviewTx = sqlite.transaction(() => {
      db.update(schema.flashcards)
        .set(updates)
        .where(eq(schema.flashcards.id, id))
        .run();

      db.insert(schema.flashcardReviews)
        .values({
          id: reviewId!,
          flashcardId: existing.id,
          documentId: existing.documentId,
          rating,
          stateBefore: existing.state,
          stateAfter: nextFsrs.state,
          stabilityAfter: nextFsrs.stability,
          difficultyAfter: nextFsrs.difficulty,
          scheduledDays: nextFsrs.scheduledDays,
          hintUsed: parsed.hintUsed ? 1 : 0,
          recallScore: parsed.recallScore ?? null,
          confidenceLevel: parsed.confidenceLevel ?? null,
          responseMs: parsed.responseMs ?? null,
          reviewedAt: now.getTime(),
          previousStateJson: JSON.stringify({
            ...previousState!,
            isLeech: existing.isLeech === 1,
            autoSuspended: existing.isSuspended === 0 && updates.isSuspended === 1 && parsed.isSuspended === undefined,
          }),
        })
        .run();

      // Bury sibling cards sharing the same siblingGroupId until the end of today
      if (policy.burySiblings && existing.siblingGroupId) {
        const siblings = db
          .select({ id: schema.flashcards.id })
          .from(schema.flashcards)
          .where(
            and(
              eq(schema.flashcards.siblingGroupId, existing.siblingGroupId),
              ne(schema.flashcards.id, existing.id),
              eq(schema.flashcards.isSuspended, 0)
            )
          )
          .all();
        if (siblings.length > 0) {
          buriedSiblingIds = siblings.map((s) => s.id);
          db.update(schema.flashcards)
            .set({ buriedUntil: endOfDayMs })
            .where(inArray(schema.flashcards.id, buriedSiblingIds))
            .run();
        }
      }
    });
    reviewTx();

    try {
      const targetConceptId =
        existing.conceptId ??
        resolveOrSeedUnitConcept(existing.documentId, existing.unitIndex);
      recordLearningEvidence(
        {
          conceptId: targetConceptId,
          documentId: existing.documentId,
          eventType: "flashcard_review",
          assisted: Boolean(parsed.hintUsed),
          confidenceLevel: parsed.confidenceLevel ?? null,
          outcomeScore: ratingToOutcomeScore(rating),
          delayHoursSincePrev: existing.lastReviewAt
            ? Math.max(0, (now.getTime() - existing.lastReviewAt) / 3_600_000)
            : null,
          responseMs: parsed.responseMs ?? null,
          metadata: { flashcardId: existing.id, reviewId, rating },
        },
        now.getTime()
      );
    } catch {
      // Non-fatal: never interrupt flashcard review response
    }
  } else {
    db.update(schema.flashcards)
      .set(updates)
      .where(eq(schema.flashcards.id, id))
      .run();
  }

  const updated = db
    .select()
    .from(schema.flashcards)
    .where(eq(schema.flashcards.id, id))
    .get();

  const nowMs = Date.now();
  return {
    flashcard: updated
      ? {
          ...updated,
          occlusionData: parseImageOcclusionData(updated.occlusionJson),
          isDue:
            updated.dueAt <= nowMs &&
            updated.isSuspended === 0 &&
            !(updated.buriedUntil && updated.buriedUntil > nowMs),
          isBuried: Boolean(updated.buriedUntil && updated.buriedUntil > nowMs),
          isSuspended: updated.isSuspended === 1,
          isLeech: updated.isLeech === 1,
          nextIntervals: previewNextIntervals(updated, undefined, tuning),
        }
      : null,
    reviewId,
    previousState,
    previousIsLeech,
    buriedSiblingIds,
  };
}
