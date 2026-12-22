import { parseFsrsAdvancedSettings, resolveSetting } from "@/features/settings/server";
import fs from "fs";
import path from "path";
import { asc, desc, eq, like } from "drizzle-orm";
import { getDb, getNoteAssetsDir, getSqlite, schema } from "@/db";
import { createId } from "@/lib/utils";
import { createInitialFsrsState, previewNextIntervals } from "@/lib/learning/fsrs";
import { hasClozeSyntax, isDuplicateCard } from "@/lib/learning/cloze";
import {
  evaluateCardQueueEligibility, getDailyReviewProgress, getFsrsPolicyConfig,
  getLocalDayBounds,
} from "./fsrs-policy";
import { ApiError } from "@/shared/api/route-handler";
import {
  parseImageOcclusionData, type BatchCreateFlashcardsInput, type CreateFlashcardInput,
} from "./schemas";
export { updateOrReviewFlashcard } from "./review-service";
export { generateAiFlashcards } from "./generation-service";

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
