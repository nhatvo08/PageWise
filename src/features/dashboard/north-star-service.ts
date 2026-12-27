import { getSqlite } from "@/db";
import {
  computeCalibrationMetrics,
  computeDurableConceptsPerHour,
  type NorthStarSummary,
} from "@/lib/learning/calibration";
import { computeDelayedRetention } from "@/lib/learning/retention";

const DAY_MS = 86_400_000;

function dateKeyOffset(nowMs: number, daysAgo: number): string {
  const d = new Date(nowMs - daysAgo * DAY_MS);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function computeDashboardNorthStar(nowMs = Date.now()): NorthStarSummary {
  const sqlite = getSqlite();

  const tierRows = sqlite
    .prepare(
      "SELECT mastery_tier AS tier, COUNT(*) AS cnt FROM concepts GROUP BY mastery_tier"
    )
    .all() as Array<{ tier: string; cnt: number }>;

  let totalConceptsCount = 0;
  let verifiedConceptsCount = 0;
  let cramReadyConceptsCount = 0;
  for (const r of tierRows) {
    totalConceptsCount += r.cnt;
    if (r.tier === "verified") verifiedConceptsCount += r.cnt;
    if (r.tier === "cram_ready") cramReadyConceptsCount += r.cnt;
  }

  const miscRow = sqlite
    .prepare("SELECT COUNT(*) AS cnt FROM misconceptions WHERE status = 'active'")
    .get() as { cnt: number };

  const cutoffKey14d = dateKeyOffset(nowMs, 13);
  const study14Row = sqlite
    .prepare(
      "SELECT COALESCE(SUM(duration_seconds), 0) AS sec FROM reading_logs WHERE date_key >= ?"
    )
    .get(cutoffKey14d) as { sec: number };
  const activeStudySeconds14d = Math.max(0, Math.trunc(study14Row?.sec ?? 0));

  const reviewCutoff = nowMs - 180 * DAY_MS;
  const reviewRows = sqlite
    .prepare(
      `SELECT flashcard_id AS flashcardId, rating, hint_used AS hintUsed, reviewed_at AS reviewedAt
       FROM flashcard_reviews
       WHERE reviewed_at >= ?
       ORDER BY reviewed_at ASC`
    )
    .all(reviewCutoff) as Array<{
    flashcardId: string;
    rating: string;
    hintUsed: number;
    reviewedAt: number;
  }>;

  const retention30d = computeDelayedRetention(reviewRows, nowMs, 28);
  const retention90d = computeDelayedRetention(reviewRows, nowMs, 85);

  const calCutoff = nowMs - 60 * DAY_MS;
  const calRows = sqlite
    .prepare(
      `SELECT confidence_level AS confidenceLevel, outcome_score AS outcomeScore
       FROM learning_evidence_events
       WHERE assisted = 0
         AND confidence_level IS NOT NULL
         AND outcome_score IS NOT NULL
         AND created_at >= ?
       ORDER BY created_at DESC
       LIMIT 200`
    )
    .all(calCutoff) as Array<{ confidenceLevel: number; outcomeScore: number }>;

  const calibration = computeCalibrationMetrics(calRows);
  const durableConceptsPerHour = computeDurableConceptsPerHour(
    verifiedConceptsCount,
    activeStudySeconds14d
  );

  return {
    verifiedConceptsCount,
    cramReadyConceptsCount,
    totalConceptsCount,
    activeStudySeconds14d,
    durableConceptsPerHour,
    retention30d,
    retention90d,
    calibration,
    activeMisconceptionsCount: miscRow?.cnt ?? 0,
  };
}
