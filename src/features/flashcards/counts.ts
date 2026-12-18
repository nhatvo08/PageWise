import { getSqlite } from "@/db";
import { getLocalDayBounds, getDailyReviewProgress, getFsrsPolicyConfig, remainingLimits } from "./fsrs-policy";

interface Counts {
  docId: string;
  totalCnt: number;
  fresh: number;
  learning: number;
  review: number;
}

// Cap once for the selected scope. Two books cannot each spend the same slot.
export function getCardCounts(now = Date.now()) {
  const rows = getSqlite().prepare(`
    SELECT document_id AS docId, COUNT(*) AS totalCnt,
      SUM(ready AND state = 0) AS fresh,
      SUM(ready AND in_step) AS learning,
      SUM(ready AND state != 0 AND NOT in_step) AS review
    FROM (
      SELECT document_id, state,
        state = 1 OR (state = 3 AND COALESCE(last_review_at, 0) >= ?) AS in_step,
        due_at <= ? AND is_suspended = 0 AND (buried_until IS NULL OR buried_until <= ?) AS ready
      FROM flashcards
    ) GROUP BY document_id
  `).all(getLocalDayBounds(now).startOfDayMs, now, now) as Counts[];
  const byId = new Map(rows.map(r => [r.docId, r]));
  const policy = getFsrsPolicyConfig();
  const progress = getDailyReviewProgress({ nowMs: now });
  const limits = remainingLimits(policy, progress);
  return (ids?: string[]) => {
    let totalCnt = 0, fresh = 0, learning = 0, review = 0;
    for (const row of ids ? ids.map(id => byId.get(id)) : rows) {
      if (!row) continue;
      totalCnt += row.totalCnt;
      fresh += row.fresh;
      learning += row.learning;
      review += row.review;
    }
    return {
      cardLimits: {
        ...progress,
        newLimit: policy.dailyNewLimit, reviewLimit: policy.dailyReviewLimit,
        waitingNew: Math.max(0, fresh - limits.newRemaining),
        waitingReview: Math.max(0, review - limits.reviewRemaining),
      },
      totalCnt, rawDue: fresh + learning + review,
      dueCnt: learning + Math.min(fresh, limits.newRemaining) + Math.min(review, limits.reviewRemaining),
    };
  };
}
