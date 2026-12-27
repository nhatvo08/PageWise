import type { DelayedRetentionMetric } from "./retention";

export type ConfidenceLevel = 1 | 2 | 3;

export type CalibrationStatus =
  | "insufficient"
  | "calibrated"
  | "overconfident"
  | "underconfident";

export interface CalibrationSample {
  confidenceLevel: number;
  outcomeScore: number;
}

export interface CalibrationSummary {
  kappa: number | null;
  brierScore: number | null;
  overconfidenceBias: number;
  sampleCount: number;
  status: CalibrationStatus;
}

export interface NorthStarSummary {
  verifiedConceptsCount: number;
  cramReadyConceptsCount: number;
  totalConceptsCount: number;
  activeStudySeconds14d: number;
  durableConceptsPerHour: number | null;
  retention30d: DelayedRetentionMetric;
  retention90d: DelayedRetentionMetric;
  calibration: CalibrationSummary;
  activeMisconceptionsCount: number;
}

export function confidenceToProbability(level: number | null | undefined): number | null {
  if (level === 1) return 0.25;
  if (level === 2) return 0.6;
  if (level === 3) return 0.92;
  return null;
}

export function ratingToOutcomeScore(
  rating: "again" | "hard" | "good" | "easy"
): number {
  if (rating === "again") return 0;
  if (rating === "hard") return 0.65;
  if (rating === "good") return 0.9;
  return 1;
}

/**
 * Deterministic ~25% low-friction sampling for FSRS review cards.
 * Always prompts when a review card is crossing the >=6d delayed checkpoint or has lapses >= 2,
 * and otherwise samples ~25% of review cards so the learner never suffers survey fatigue (N5).
 */
export function shouldPromptReviewConfidence(opts: {
  cardId: string;
  state: number;
  scheduledDays: number;
  lapses: number;
  reps: number;
}): boolean {
  // Only prompt on Review/Relearning cards (never new cards the learner hasn't seen yet)
  if (opts.state < 2 && opts.reps === 0) return false;
  if (opts.scheduledDays >= 6 || opts.lapses >= 2) return true;

  let hash = 0;
  const seed = `${opts.cardId}:${opts.reps}`;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash % 4 === 0; // 25% sample
}

export function computeCalibrationMetrics(
  samples: CalibrationSample[]
): CalibrationSummary {
  let brierSum = 0;
  let biasSum = 0;
  let count = 0;

  for (const s of samples) {
    const p = confidenceToProbability(s.confidenceLevel);
    if (p === null || !Number.isFinite(s.outcomeScore)) continue;
    const y = Math.max(0, Math.min(1, s.outcomeScore));
    brierSum += (p - y) ** 2;
    biasSum += p - y;
    count += 1;
  }

  if (count === 0) {
    return {
      kappa: null,
      brierScore: null,
      overconfidenceBias: 0,
      sampleCount: 0,
      status: "insufficient",
    };
  }

  const brier = brierSum / count;
  const bias = biasSum / count;
  const kappa = Math.round(Math.max(0, Math.min(1, 1 - brier / 0.25)) * 100) / 100;

  let status: CalibrationStatus = "insufficient";
  if (count >= 5) {
    if (bias > 0.2) status = "overconfident";
    else if (bias < -0.2) status = "underconfident";
    else status = "calibrated";
  }

  return {
    kappa,
    brierScore: Math.round(brier * 1000) / 1000,
    overconfidenceBias: Math.round(bias * 1000) / 1000,
    sampleCount: count,
    status,
  };
}

export function computeDurableConceptsPerHour(
  verifiedCount: number,
  activeStudySeconds14d: number
): number | null {
  const hours = activeStudySeconds14d / 3600;
  if (hours < 0.1) return null;
  return Math.round((verifiedCount / hours) * 10) / 10;
}
