import { getDb, getSqlite, schema } from "@/db";

export interface FsrsPolicyConfig {
  dailyNewLimit: number;
  dailyReviewLimit: number;
  leechThreshold: number;
  burySiblings: boolean;
}

export interface DailyReviewProgress {
  newStudiedToday: number;
  reviewsDoneToday: number;
}

export interface FlashcardDailyStats {
  newStudiedToday: number;
  newLimit: number;
  newRemaining: number;
  reviewsDoneToday: number;
  reviewLimit: number;
  reviewRemaining: number;
  buriedCount: number;
  suspendedCount: number;
  leechCount: number;
  rawDueCount: number;
  cappedDueCount: number;
  waitingNew: number;
  waitingReview: number;
  burySiblingsEnabled: boolean;
  leechThreshold: number;
}

export const DEFAULT_FSRS_POLICY: FsrsPolicyConfig = {
  dailyNewLimit: 20,
  dailyReviewLimit: 150,
  leechThreshold: 5,
  burySiblings: true,
};

function clampInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (raw === undefined || raw === "") return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

export function getFsrsPolicyConfig(): FsrsPolicyConfig {
  const db = getDb();
  const rows = db.select().from(schema.appSettings).all();
  const map = new Map(rows.map((r) => [r.key, r.value]));

  const buryRaw = map.get("fsrsBurySiblings");
  const burySiblings =
    buryRaw === undefined
      ? DEFAULT_FSRS_POLICY.burySiblings
      : buryRaw !== "false" && buryRaw !== "0";

  return {
    dailyNewLimit: clampInt(
      map.get("fsrsDailyNewLimit"),
      DEFAULT_FSRS_POLICY.dailyNewLimit,
      0,
      500
    ),
    dailyReviewLimit: clampInt(
      map.get("fsrsDailyReviewLimit"),
      DEFAULT_FSRS_POLICY.dailyReviewLimit,
      1,
      2000
    ),
    leechThreshold: clampInt(
      map.get("fsrsLeechThreshold"),
      DEFAULT_FSRS_POLICY.leechThreshold,
      2,
      30
    ),
    burySiblings,
  };
}

export function getLocalDayBounds(nowMs = Date.now()): {
  startOfDayMs: number;
  endOfDayMs: number;
} {
  const d = new Date(nowMs);
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
  const end = new Date(
    d.getFullYear(),
    d.getMonth(),
    d.getDate(),
    23,
    59,
    59,
    999
  );
  return {
    startOfDayMs: start.getTime(),
    endOfDayMs: end.getTime(),
  };
}

/**
 * Counts how many distinct New cards and Review/Relearning cards the learner has
 * already studied today. Learning steps for a new card consume only the new-card
 * slot, not an extra review slot.
 * Counting distinct `flashcard_id` ensures re-studying a lapsed card within the same session
 * does not unfairly consume multiple daily slots.
 */
export function getDailyReviewProgress(opts?: {
  documentId?: string | null;
  nowMs?: number;
}): DailyReviewProgress {
  const sqlite = getSqlite();
  const { startOfDayMs } = getLocalDayBounds(opts?.nowMs ?? Date.now());

  if (opts?.documentId) {
    const row = sqlite
      .prepare(
        `SELECT
          COUNT(DISTINCT CASE WHEN state_before = 0 THEN flashcard_id END) AS newCnt,
          COUNT(DISTINCT CASE WHEN state_before IN (2, 3) THEN flashcard_id END) AS revCnt
         FROM flashcard_reviews
         WHERE document_id = ? AND reviewed_at >= ?`
      )
      .get(opts.documentId, startOfDayMs) as
      | { newCnt: number | null; revCnt: number | null }
      | undefined;
    return {
      newStudiedToday: row?.newCnt || 0,
      reviewsDoneToday: row?.revCnt || 0,
    };
  }

  const row = sqlite
    .prepare(
      `SELECT
        COUNT(DISTINCT CASE WHEN state_before = 0 THEN flashcard_id END) AS newCnt,
        COUNT(DISTINCT CASE WHEN state_before IN (2, 3) THEN flashcard_id END) AS revCnt
       FROM flashcard_reviews
       WHERE reviewed_at >= ?`
    )
    .get(startOfDayMs) as
    | { newCnt: number | null; revCnt: number | null }
    | undefined;

  return {
    newStudiedToday: row?.newCnt || 0,
    reviewsDoneToday: row?.revCnt || 0,
  };
}

export interface PolicyCardInput {
  id: string;
  state: number;
  lastReviewAt?: number | null;
  lapses: number;
  dueAt: number;
  buriedUntil: number | null;
  isSuspended: number;
  isLeech: number;
}

export function remainingLimits(
  policy: FsrsPolicyConfig, progress: DailyReviewProgress,
  extraNew = 0, extraReview = 0, ignore = false
) {
  return {
    newRemaining: ignore ? Infinity : Math.max(0, policy.dailyNewLimit + extraNew - progress.newStudiedToday),
    reviewRemaining: ignore ? Infinity : Math.max(0, policy.dailyReviewLimit + extraReview - progress.reviewsDoneToday),
  };
}

export function evaluateCardQueueEligibility<T extends PolicyCardInput>(
  rows: T[],
  policy: FsrsPolicyConfig,
  progress: DailyReviewProgress,
  opts?: {
    nowMs?: number;
    extraNew?: number;
    extraReview?: number;
    ignoreDailyCaps?: boolean;
  }
): {
  eligibleIds: Set<string>;
  dailyStats: FlashcardDailyStats;
} {
  const nowMs = opts?.nowMs ?? Date.now();
  const extraNew = Math.max(0, opts?.extraNew ?? 0);
  const extraReview = Math.max(0, opts?.extraReview ?? 0);

  const effectiveNewLimit = policy.dailyNewLimit + extraNew;
  const effectiveReviewLimit = policy.dailyReviewLimit + extraReview;
  const { startOfDayMs } = getLocalDayBounds(nowMs);
  const { newRemaining, reviewRemaining } = remainingLimits(policy, progress, extraNew, extraReview, opts?.ignoreDailyCaps);

  let buriedCount = 0;
  let suspendedCount = 0;
  let leechCount = 0;
  let rawDueCount = 0;

  const dueNew: T[] = [];
  const dueReview: T[] = [];
  const learning: T[] = [];

  for (const r of rows) {
    const suspended = r.isSuspended === 1;
    const buried = Boolean(r.buriedUntil && r.buriedUntil > nowMs);
    if (suspended) suspendedCount += 1;
    if (buried) buriedCount += 1;
    if (r.isLeech === 1) leechCount += 1;

    if (suspended || buried) continue;
    if (r.dueAt > nowMs) continue;

    rawDueCount += 1;
    if (r.state === 0) {
      dueNew.push(r);
    } else if (r.state === 1 || (r.state === 3 && (r.lastReviewAt ?? 0) >= startOfDayMs)) {
      // Same-day relearning already used this card's distinct review slot.
      learning.push(r);
    } else {
      dueReview.push(r);
    }
  }

  // Prioritize overdue review cards first (oldest dueAt first), then new cards (oldest first)
  dueReview.sort((a, b) => a.dueAt - b.dueAt);
  dueNew.sort((a, b) => a.dueAt - b.dueAt);

  const eligibleIds = new Set(learning.map(r => r.id));
  for (const r of dueReview.slice(0, reviewRemaining)) {
    eligibleIds.add(r.id);
  }
  for (const r of dueNew.slice(0, newRemaining)) {
    eligibleIds.add(r.id);
  }

  return {
    eligibleIds,
    dailyStats: {
      newStudiedToday: progress.newStudiedToday,
      newLimit: effectiveNewLimit,
      newRemaining: Math.max(0, effectiveNewLimit - progress.newStudiedToday),
      reviewsDoneToday: progress.reviewsDoneToday,
      reviewLimit: effectiveReviewLimit,
      reviewRemaining: Math.max(
        0,
        effectiveReviewLimit - progress.reviewsDoneToday
      ),
      buriedCount,
      suspendedCount,
      leechCount,
      rawDueCount,
      cappedDueCount: eligibleIds.size,
      waitingNew: Math.max(0, dueNew.length - newRemaining),
      waitingReview: Math.max(0, dueReview.length - reviewRemaining),
      burySiblingsEnabled: policy.burySiblings,
      leechThreshold: policy.leechThreshold,
    },
  };
}
