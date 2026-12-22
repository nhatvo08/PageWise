import { parseFsrsAdvancedSettings, resolveSetting } from "@/features/settings/server";
import fs from "fs";
import path from "path";
import { and, asc, desc, eq, inArray, like, ne, sql } from "drizzle-orm";
import { getDb, getNoteAssetsDir, getSqlite, schema } from "@/db";
import { createId } from "@/lib/utils";
import {
  createInitialFsrsState,
  previewNextIntervals,
  scheduleFlashcardReview,
  type StoredFlashcardFsrs,
} from "@/lib/learning/fsrs";
import { hasClozeSyntax, isDuplicateCard } from "@/lib/learning/cloze";
import {
  evaluateCardQueueEligibility,
  getDailyReviewProgress,
  getFsrsPolicyConfig,
  getLocalDayBounds,
} from "./fsrs-policy";
import {
  createLanguageModelFromConfig,
  getActiveChatProvider,
  getActiveFastProvider,
} from "@/lib/ai/provider-factory";
import {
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
  generatedFlashcardsArraySchema,
  parseImageOcclusionData,
  type AiGenerateFlashcardsInput,
  type BatchCreateFlashcardsInput,
  type CreateFlashcardInput,
  type PatchFlashcardInput,
} from "./schemas";
import { buildGenerateFlashcardsPrompt } from "./prompts";

export function listFlashcards(opts: {
  documentId?: string | null;
  dueOnly?: boolean;
  extraNew?: number;
  extraReview?: number;
  ignoreDailyCaps?: boolean;
}) {
  const db = getDb();
  const docs = db
    .select({ id: schema.documents.id, title: schema.documents.title })
    .from(schema.documents)
    .all();
  const docTitleMap = new Map(docs.map((d) => [d.id, d.title]));

  const allRows = opts.documentId
    ? db
        .select()
        .from(schema.flashcards)
        .where(eq(schema.flashcards.documentId, opts.documentId))
        .orderBy(desc(schema.flashcards.createdAt))
        .all()
    : db
        .select()
        .from(schema.flashcards)
        .orderBy(asc(schema.flashcards.dueAt))
        .all();

  const now = Date.now();
  const policy = getFsrsPolicyConfig();
  const tuning = parseFsrsAdvancedSettings(resolveSetting("fsrsAdvancedSettings").value);
  // Daily limits are per learner, not per document. Counting only the current
  // document would let the learner overshoot the cap by switching documents.
  const progress = getDailyReviewProgress({ nowMs: now });
  const { eligibleIds, dailyStats } = evaluateCardQueueEligibility(
    allRows,
    policy,
    progress,
    {
      nowMs: now,
      extraNew: opts.extraNew,
      extraReview: opts.extraReview,
      ignoreDailyCaps: opts.ignoreDailyCaps,
    }
  );

  const filteredRows = opts.dueOnly
    ? allRows.filter((r) => eligibleIds.has(r.id))
    : allRows;

  const flashcards = filteredRows.map((r) => {
    const isBuried = Boolean(r.buriedUntil && r.buriedUntil > now);
    const isSuspended = r.isSuspended === 1;
    const isLeech = r.isLeech === 1;
    return {
      ...r,
      documentTitle: docTitleMap.get(r.documentId) || "",
      occlusionData: parseImageOcclusionData(r.occlusionJson),
      isDue: eligibleIds.has(r.id),
      isBuried,
      isSuspended,
      isLeech,
      nextIntervals: previewNextIntervals(r, undefined, tuning),
    };
  });

  return {
    flashcards,
    dueCount: dailyStats.cappedDueCount,
    dailyStats,
    nextDayRolloverAt: getLocalDayBounds(now).endOfDayMs + 1,
  };
}

export function unburyFlashcards(documentId?: string | null) {
  const db = getDb();
  if (documentId) {
    db.update(schema.flashcards)
      .set({ buriedUntil: null })
      .where(eq(schema.flashcards.documentId, documentId))
      .run();
  } else {
    db.update(schema.flashcards).set({ buriedUntil: null }).run();
  }
  return { ok: true };
}

export function createFlashcard(parsed: CreateFlashcardInput) {
  const db = getDb();
  const doc = db
    .select({ id: schema.documents.id })
    .from(schema.documents)
    .where(eq(schema.documents.id, parsed.documentId))
    .get();
  if (!doc) {
    throw new ApiError(404, "Document not found");
  }
  const now = Date.now();
  const initialFsrs = createInitialFsrsState(new Date(now));
  const cardType =
    parsed.cardType === "cloze" || hasClozeSyntax(parsed.front)
      ? "cloze"
      : "qa";

  const record = {
    id: createId("card"),
    documentId: parsed.documentId,
    highlightId: parsed.highlightId || null,
    siblingGroupId:
      parsed.siblingGroupId ||
      (parsed.highlightId && cardType === "cloze"
        ? `hl:${parsed.highlightId}`
        : null),
    sourceQuizAttemptId: parsed.sourceQuizAttemptId || null,
    front: parsed.front.trim(),
    back: parsed.back.trim(),
    cardType,
    unitIndex: parsed.unitIndex,
    unitLabel: parsed.unitLabel || `Mục ${parsed.unitIndex}`,
    ...initialFsrs,
    buriedUntil: null,
    isSuspended: 0,
    isLeech: 0,
    createdAt: now,
  };

  db.insert(schema.flashcards).values(record).run();
  return record;
}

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

export function deleteFlashcard(id: string) {
  const db = getDb();
  const existing = db
    .select({
      id: schema.flashcards.id,
      occlusionJson: schema.flashcards.occlusionJson,
    })
    .from(schema.flashcards)
    .where(eq(schema.flashcards.id, id))
    .get();
  if (!existing) {
    throw new ApiError(404, "Flashcard not found");
  }
  db.delete(schema.flashcards).where(eq(schema.flashcards.id, id)).run();

  const occ = parseImageOcclusionData(existing.occlusionJson);
  const assetMatch = occ?.imageAssetUrl.match(
    /^\/api\/notes\/assets\/(occ_[A-Za-z0-9_.-]+)$/
  );
  if (assetMatch) {
    const basename = assetMatch[1];
    if (!basename.includes("..")) {
      const remaining = db
        .select({ occlusionJson: schema.flashcards.occlusionJson })
        .from(schema.flashcards)
        .where(like(schema.flashcards.occlusionJson, `%${basename}%`))
        .all();
      const stillReferenced = remaining.some(
        (r) =>
          parseImageOcclusionData(r.occlusionJson)?.imageAssetUrl ===
          occ!.imageAssetUrl
      );
      if (!stillReferenced) {
        const assetsDir = path.resolve(getNoteAssetsDir());
        const targetPath = path.resolve(assetsDir, basename);
        if (
          targetPath.startsWith(assetsDir + path.sep) &&
          fs.existsSync(targetPath)
        ) {
          try {
            fs.unlinkSync(targetPath);
          } catch {
            // ignore cleanup error
          }
        }
      }
    }
  }

  return { ok: true };
}

export function batchCreateFlashcards(parsed: BatchCreateFlashcardsInput) {
  const db = getDb();
  const sqlite = getSqlite();
  const doc = db
    .select({ id: schema.documents.id })
    .from(schema.documents)
    .where(eq(schema.documents.id, parsed.documentId))
    .get();
  if (!doc) {
    throw new ApiError(404, "Document not found");
  }
  const now = Date.now();
  const initialFsrs = createInitialFsrsState(new Date(now));
  const inserted: Array<typeof schema.flashcards.$inferInsert> = [];
  let skippedDuplicates = 0;

  const existingFronts = parsed.deduplicate
    ? db
        .select({ front: schema.flashcards.front })
        .from(schema.flashcards)
        .where(eq(schema.flashcards.documentId, parsed.documentId))
        .all()
        .map((c) => c.front)
    : [];

  // Auto-group multiple cloze cards created together for the same unit so sibling burying works seamlessly
  const clozeCountByUnit = new Map<number, number>();
  for (const item of parsed.cards) {
    const isCloze = item.cardType === "cloze" || hasClozeSyntax(item.front);
    if (isCloze) {
      clozeCountByUnit.set(
        item.unitIndex,
        (clozeCountByUnit.get(item.unitIndex) || 0) + 1
      );
    }
  }
  const autoGroupByUnit = new Map<number, string>();
  for (const [unitIdx, cnt] of clozeCountByUnit.entries()) {
    if (cnt >= 2) {
      autoGroupByUnit.set(unitIdx, createId("sib"));
    }
  }

  for (const item of parsed.cards) {
    const cleanFront = item.front.trim();
    if (parsed.deduplicate && isDuplicateCard(cleanFront, existingFronts)) {
      skippedDuplicates += 1;
      continue;
    }
    if (parsed.deduplicate) {
      existingFronts.push(cleanFront);
    }

    const cardType =
      item.cardType === "cloze" || hasClozeSyntax(cleanFront) ? "cloze" : "qa";
    const resolvedSiblingGroup =
      item.siblingGroupId ||
      parsed.siblingGroupId ||
      (cardType === "cloze" ? autoGroupByUnit.get(item.unitIndex) || null : null);

    const record = {
      id: createId("card"),
      documentId: parsed.documentId,
      highlightId: null,
      siblingGroupId: resolvedSiblingGroup,
      sourceQuizAttemptId: parsed.sourceQuizAttemptId || null,
      front: cleanFront,
      back: item.back.trim(),
      cardType,
      unitIndex: item.unitIndex,
      unitLabel: item.unitLabel || `Mục ${item.unitIndex}`,
      ...initialFsrs,
      buriedUntil: null,
      isSuspended: 0,
      isLeech: 0,
      createdAt: now,
    };
    inserted.push(record);
  }

  const insertTx = sqlite.transaction(() => {
    for (const record of inserted) {
      db.insert(schema.flashcards).values(record).run();
    }
  });
  insertTx();

  return { flashcards: inserted, skippedDuplicates };
}

export async function generateAiFlashcards(parsed: AiGenerateFlashcardsInput) {
  const providerCfg = getActiveChatProvider();
  if (!providerCfg) {
    throw new ApiError(
      400,
      "No AI Provider configured. Please add one in Settings."
    );
  }

  const db = getDb();
  let contextText = parsed.selectedText?.trim() || "";
  let defaultUnit = parsed.startUnit ?? parsed.unitIndex;
  let defaultLabel = `Mục ${defaultUnit}`;

  if (!contextText) {
    if (parsed.source === "highlights") {
      const hls = db
        .select()
        .from(schema.highlights)
        .where(eq(schema.highlights.documentId, parsed.documentId))
        .orderBy(desc(schema.highlights.updatedAt))
        .all()
        .slice(0, 20);
      if (hls.length === 0) {
        throw new ApiError(
          400,
          parsed.locale === "vi"
            ? "Tài liệu chưa có Highlight nào để tạo thẻ."
            : "No highlights found in this document yet."
        );
      }
      defaultUnit = hls[0].unitIndex;
      defaultLabel = hls[0].unitLabel || defaultLabel;
      contextText = hls
        .map(
          (h) =>
            `[${h.unitLabel || `Mục ${h.unitIndex}`} | unitIndex=${h.unitIndex}]\n"${h.selectedText}"${h.note ? `\nNote: ${h.note}` : ""}`
        )
        .join("\n\n")
        .slice(0, 10000);
    } else if (parsed.source === "notes") {
      const noteRows = db
        .select()
        .from(schema.notes)
        .where(eq(schema.notes.documentId, parsed.documentId))
        .orderBy(desc(schema.notes.isPinned), desc(schema.notes.updatedAt))
        .all()
        .slice(0, 12);
      if (noteRows.length === 0) {
        throw new ApiError(
          400,
          parsed.locale === "vi"
            ? "Tài liệu chưa có Ghi chú nào để tạo thẻ."
            : "No notes found in this document yet."
        );
      }
      defaultUnit = noteRows[0].unitIndex || 1;
      defaultLabel = noteRows[0].unitLabel || defaultLabel;
      contextText = noteRows
        .map(
          (n) =>
            `[Note: ${n.title || "Untitled"} | ${n.unitLabel || `Mục ${n.unitIndex || 1}`} | unitIndex=${n.unitIndex || 1}]\n${n.content}`
        )
        .join("\n\n")
        .slice(0, 10000);
    } else if (parsed.source === "range") {
      const s = parsed.startUnit ?? parsed.unitIndex;
      const e = Math.max(s, parsed.endUnit ?? s);
      const chunks = getChunksForUnitRange(parsed.documentId, s, e, 10);
      defaultUnit = s;
      defaultLabel = chunks[0]?.unitLabel || `Mục ${s}`;
      contextText = chunks
        .map(
          (c) => `[${c.unitLabel} | unitIndex=${c.unitIndex}]\n${c.content}`
        )
        .join("\n\n")
        .slice(0, 10000);
    } else {
      let chunks = getChunksForUnit(parsed.documentId, parsed.unitIndex);
      if (chunks.length === 0) {
        chunks = await hybridRetrieve(parsed.documentId, "key concepts", 4);
      }
      defaultLabel = chunks[0]?.unitLabel || defaultLabel;
      contextText = chunks
        .map(
          (c) => `[${c.unitLabel} | unitIndex=${c.unitIndex}]\n${c.content}`
        )
        .join("\n\n")
        .slice(0, 9000);
    }
  }

  if (!contextText) {
    throw new ApiError(400, "No text content available to generate flashcards");
  }

  const allExistingCards = db
    .select({
      front: schema.flashcards.front,
      unitIndex: schema.flashcards.unitIndex,
    })
    .from(schema.flashcards)
    .where(eq(schema.flashcards.documentId, parsed.documentId))
    .all();

  // Prioritize existing cards from the target unit/range first so prompt dedup stays relevant on large books
  const targetStart = parsed.startUnit ?? parsed.unitIndex;
  const targetEnd = Math.max(targetStart, parsed.endUnit ?? targetStart);
  const existingFronts = [
    ...allExistingCards
      .filter((c) => c.unitIndex >= targetStart && c.unitIndex <= targetEnd)
      .map((c) => c.front),
    ...allExistingCards
      .filter((c) => c.unitIndex < targetStart || c.unitIndex > targetEnd)
      .map((c) => c.front),
  ];

  const profilePrompt = buildLearnerProfilePrompt(
    getLearnerProfile(),
    parsed.locale
  );
  const fastCfg = getActiveFastProvider();
  const model = createLanguageModelFromConfig(providerCfg);
  const repairModel = fastCfg ? createLanguageModelFromConfig(fastCfg) : model;

  const { data: generated } = await generateStructuredJson({
    model,
    repairModel,
    providerType: providerCfg.providerType,
    schema: generatedFlashcardsArraySchema,
    expectedType: "array",
    temperature: 0.35,
    maxOutputTokens: 2000,
    prompt: buildGenerateFlashcardsPrompt({
      count: parsed.count,
      locale: parsed.locale,
      cardStyle: parsed.cardStyle,
      profilePrompt,
      existingFronts,
      contextText,
    }),
  });

  // Deduplicate both against existing DB cards AND earlier drafts in this same AI batch
  const seenFronts = [...existingFronts];
  const drafts = generated.slice(0, parsed.count).map((item) => {
    const cleanFront = item.front.trim().slice(0, 2000);
    const cleanBack = item.back.trim().slice(0, 4000);
    const cardType: "qa" | "cloze" = hasClozeSyntax(cleanFront)
      ? "cloze"
      : "qa";
    const dup = isDuplicateCard(cleanFront, seenFronts);
    if (!dup) seenFronts.push(cleanFront);
    const safeUnit = Math.max(1, item.unitIndex || defaultUnit);
    return {
      front: cleanFront,
      back: cleanBack,
      cardType,
      unitIndex: safeUnit,
      unitLabel: (item.unitLabel || defaultLabel).slice(0, 100),
      isDuplicate: dup,
    };
  });

  if (parsed.previewOnly) {
    return { status: 200, body: { drafts } };
  }

  const now = Date.now();
  const initialFsrs = createInitialFsrsState(new Date(now));
  const sqlite = getSqlite();
  const toInsert = drafts.filter((d) => !d.isDuplicate);
  const clozeCountByUnit = new Map<number, number>();
  for (const item of toInsert) {
    if (item.cardType === "cloze") {
      clozeCountByUnit.set(
        item.unitIndex,
        (clozeCountByUnit.get(item.unitIndex) || 0) + 1
      );
    }
  }
  const autoGroupByUnit = new Map<number, string>();
  for (const [unitIdx, count] of clozeCountByUnit.entries()) {
    if (count >= 2) autoGroupByUnit.set(unitIdx, createId("sib"));
  }
  const inserted: Array<typeof schema.flashcards.$inferInsert> = [];
  const insertTx = sqlite.transaction(() => {
    for (const item of toInsert) {
      const record = {
        id: createId("card"),
        documentId: parsed.documentId,
        highlightId: null,
        siblingGroupId:
          item.cardType === "cloze"
            ? autoGroupByUnit.get(item.unitIndex) || null
            : null,
        front: item.front,
        back: item.back,
        cardType: item.cardType,
        unitIndex: item.unitIndex,
        unitLabel: item.unitLabel,
        ...initialFsrs,
        createdAt: now,
      };
      db.insert(schema.flashcards).values(record).run();
      inserted.push(record);
    }
  });
  insertTx();

  return { status: 201, body: { flashcards: inserted } };
}
