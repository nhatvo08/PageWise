import type { LearningMode } from "@/contracts";
import type { EvidenceEventType, MasteryTier } from "./schemas";

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
const VERIFIED_MIN_DELAY_HOURS = 168; // 7 days
const CRAM_READY_MIN_DELAY_HOURS = 24; // 24 hours

export interface ConceptStateSnapshot {
  stabilityDays: number;
  difficulty: number;
  retrievabilityCache: number;
  nextReviewAt: number | null;
  lastUnassistedAt: number | null;
  masteryTier: MasteryTier;
  scaffoldLevel: number;
  unassistedStreak: number;
  transferPassedCount: number;
  verifiedAt: number | null;
  calibrationSamples: number;
  brierScoreEma: number | null;
  overconfidenceBias: number;
}

export interface EvidenceTransitionInput {
  eventType: EvidenceEventType;
  assisted: boolean;
  confidenceLevel: 1 | 2 | 3 | null;
  outcomeScore: number | null;
  delayHoursSincePrev: number | null;
  learningMode: LearningMode;
}

export function slugifyConcept(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function confidenceLevelToProb(level: number | null | undefined): number | null {
  if (level === 1) return 0.25;
  if (level === 2) return 0.6;
  if (level === 3) return 0.92;
  return null;
}

export function computeCalibrationKappa(brierScoreEma: number | null): number | null {
  if (brierScoreEma === null || !Number.isFinite(brierScoreEma)) return null;
  const clamped = Math.max(0, Math.min(1, 1 - brierScoreEma / 0.25));
  return Math.round(clamped * 100) / 100;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function resolveDelayHours(
  current: ConceptStateSnapshot,
  event: EvidenceTransitionInput,
  nowMs: number
): number {
  if (event.delayHoursSincePrev !== null && Number.isFinite(event.delayHoursSincePrev)) {
    return Math.max(0, event.delayHoursSincePrev);
  }
  if (current.lastUnassistedAt !== null) {
    return Math.max(0, (nowMs - current.lastUnassistedAt) / HOUR_MS);
  }
  return 0;
}

function applyAssistedOrEscapeEvent(
  current: ConceptStateSnapshot,
  next: ConceptStateSnapshot,
  eventType: EvidenceEventType,
  activeMisconceptionsCount: number,
  nowMs: number
): ConceptStateSnapshot {
  if (eventType === "escape_hatch") {
    next.scaffoldLevel = Math.min(4, current.scaffoldLevel + 1);
    next.unassistedStreak = 0;
    next.retrievabilityCache = Math.min(current.retrievabilityCache, 0.45);
    next.nextReviewAt = nowMs + DAY_MS;
    next.masteryTier =
      current.masteryTier === "verified" || current.masteryTier === "cram_ready"
        ? "practicing"
        : "fragile";
  } else if (activeMisconceptionsCount > 0) {
    next.masteryTier = "fragile";
  }
  return next;
}

function applyCalibrationUpdate(
  current: ConceptStateSnapshot,
  next: ConceptStateSnapshot,
  score: number,
  confidenceLevel: 1 | 2 | 3 | null
): void {
  const prob = confidenceLevelToProb(confidenceLevel);
  if (prob === null) return;
  const brier = (prob - score) ** 2;
  const bias = prob - score;
  const alpha = current.calibrationSamples < 4 ? 1 / (current.calibrationSamples + 1) : 0.25;
  next.calibrationSamples = current.calibrationSamples + 1;
  next.brierScoreEma =
    current.brierScoreEma === null
      ? brier
      : current.brierScoreEma * (1 - alpha) + brier * alpha;
  next.overconfidenceBias =
    current.calibrationSamples === 0
      ? bias
      : current.overconfidenceBias * (1 - alpha) + bias * alpha;
}

function resolvePassedScaffoldLevel(
  next: ConceptStateSnapshot,
  delayHours: number
): number {
  const kappa = computeCalibrationKappa(next.brierScoreEma);
  if (next.scaffoldLevel === 4) return 3;
  if (next.scaffoldLevel === 3 && next.unassistedStreak >= 2 && delayHours >= 24) {
    return 2;
  }
  if (
    next.scaffoldLevel === 2 &&
    next.transferPassedCount >= 1 &&
    (kappa === null || kappa >= 0.7)
  ) {
    return 1;
  }
  return next.scaffoldLevel;
}

function applyPassedTransition(
  current: ConceptStateSnapshot,
  next: ConceptStateSnapshot,
  event: EvidenceTransitionInput,
  score: number,
  delayHours: number,
  nowMs: number
): void {
  next.unassistedStreak = current.unassistedStreak + 1;
  const delayBoost = delayHours >= 24 ? Math.min(2.4, 1 + delayHours / 168) : 1.15;
  const baseStability = Math.max(1, current.stabilityDays || 1);
  next.stabilityDays = Number(
    clamp(baseStability * (1.35 + (score - 0.7) * 1.5) * delayBoost, 1, 365).toFixed(2)
  );
  next.difficulty = Number(clamp(current.difficulty - 0.25, 1, 10).toFixed(2));
  next.retrievabilityCache = Number(clamp(0.85 + score * 0.15, 0, 1).toFixed(3));
  const reviewRatio = event.learningMode === "exam_cram" ? 0.55 : 0.85;
  const reviewDays = Math.max(1, Math.round(next.stabilityDays * reviewRatio));
  next.nextReviewAt = nowMs + reviewDays * DAY_MS;

  if (event.eventType === "transfer_probe") {
    next.transferPassedCount = current.transferPassedCount + 1;
  }
  next.scaffoldLevel = resolvePassedScaffoldLevel(next, delayHours);
}

function applyFailedTransition(
  current: ConceptStateSnapshot,
  next: ConceptStateSnapshot,
  score: number,
  nowMs: number
): void {
  next.unassistedStreak = 0;
  next.stabilityDays = Number(Math.max(0.5, (current.stabilityDays || 1) * 0.45).toFixed(2));
  next.difficulty = Number(clamp(current.difficulty + 0.6, 1, 10).toFixed(2));
  next.retrievabilityCache = Number(clamp(score, 0, 0.55).toFixed(3));
  next.nextReviewAt = nowMs + Math.max(4, Math.round(next.stabilityDays * 24)) * HOUR_MS;
  next.scaffoldLevel = Math.min(4, current.scaffoldLevel + 1);
}

function resolveMasteryTier(
  current: ConceptStateSnapshot,
  next: ConceptStateSnapshot,
  event: EvidenceTransitionInput,
  passed: boolean,
  delayHours: number,
  activeMisconceptionsCount: number,
  nowMs: number
): MasteryTier {
  const hasIllusionOfFluency =
    next.calibrationSamples >= 5 && next.overconfidenceBias > 0.25;
  if (activeMisconceptionsCount > 0 || !passed || hasIllusionOfFluency) {
    return "fragile";
  }

  const meetsDeepVerification =
    delayHours >= VERIFIED_MIN_DELAY_HOURS && next.transferPassedCount >= 1;
  if (meetsDeepVerification) {
    next.verifiedAt = current.verifiedAt ?? nowMs;
    return "verified";
  }
  if (current.masteryTier === "verified") {
    return "verified";
  }
  const meetsCramReady =
    event.learningMode === "exam_cram" &&
    delayHours >= CRAM_READY_MIN_DELAY_HOURS &&
    next.transferPassedCount >= 1;
  return meetsCramReady ? "cram_ready" : "practicing";
}

/**
 * Pure deterministic Learner Model state transition.
 * Enforces the 4 Necessary Conditions (N1-N4):
 * - Assisted events / escape hatches NEVER advance masteryTier to `verified` or `cram_ready`,
 *   NEVER increment unassistedStreak or transferPassedCount, and restore scaffolding support.
 * - `verified` requires: 0 active misconceptions + unassisted + delay >= 7d + transferPassed >= 1.
 * - `cram_ready` is isolated to `exam_cram` mode (delay >= 24h) and never conflated with `verified`.
 */
export function computeNextConceptState(
  current: ConceptStateSnapshot,
  event: EvidenceTransitionInput,
  activeMisconceptionsCount: number,
  nowMs = Date.now()
): ConceptStateSnapshot {
  const next: ConceptStateSnapshot = { ...current };
  const delayHours = resolveDelayHours(current, event, nowMs);

  // 1. Escape hatch or assisted event: log cognitive support, NEVER grant unassisted mastery
  if (event.assisted || event.eventType === "escape_hatch") {
    return applyAssistedOrEscapeEvent(
      current,
      next,
      event.eventType,
      activeMisconceptionsCount,
      nowMs
    );
  }

  // 2. Technical/ungraded event (outcomeScore === null): preserve state safely
  if (event.outcomeScore === null || !Number.isFinite(event.outcomeScore)) {
    if (activeMisconceptionsCount > 0) next.masteryTier = "fragile";
    return next;
  }

  const score = clamp(event.outcomeScore, 0, 1);
  const passed = score >= 0.7;

  // 3. Update Calibration (Brier EMA & Overconfidence Bias) for unassisted attempts with confidence
  applyCalibrationUpdate(current, next, score, event.confidenceLevel);

  // 4. Update DSR stability, difficulty, streak, transfer count, and Fading Scaffold (L4 -> L1)
  next.lastUnassistedAt = nowMs;
  if (passed) {
    applyPassedTransition(current, next, event, score, delayHours, nowMs);
  } else {
    applyFailedTransition(current, next, score, nowMs);
  }

  // 5. Compute Mastery Tier (Strict 2-Tier Verification Policy)
  next.masteryTier = resolveMasteryTier(
    current,
    next,
    event,
    passed,
    delayHours,
    activeMisconceptionsCount,
    nowMs
  );

  return next;
}
