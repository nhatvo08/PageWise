import type { LearningMode } from "@/contracts";

const DAY_MS = 86_400_000;

export interface DelayedRetentionMetric {
  rate: number | null;
  passed: number;
  eligible: number;
  minDelayDays: number;
}

export interface ReviewRetentionInput {
  flashcardId: string;
  rating: string;
  hintUsed: number;
  reviewedAt: number;
  stateBefore?: number;
  scheduledDays?: number;
}

export function parseLearningMode(raw: unknown): LearningMode | null {
  if (raw === "deep_mastery" || raw === "exam_cram") return raw;
  return null;
}

export function normalizeCompletedUnits(
  raw: unknown,
  totalUnits: number
): number[] {
  const maxUnit = Math.max(1, Math.trunc(totalUnits) || 1);
  if (!Array.isArray(raw)) return [];
  const set = new Set<number>();
  for (const item of raw) {
    const n = Math.trunc(Number(item));
    if (Number.isFinite(n) && n >= 1 && n <= maxUnit) {
      set.add(n);
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}

/**
 * Separates current reading position from overall document progress.
 * - When explicit completedUnits exist, progress reflects completedUnits / totalUnits.
 * - Otherwise, keeps a monotonic high-water mark so jumping back to an earlier
 *   citation never drops progress from 100% down to 25%.
 */
export function computeMonotonicReadingProgress(opts: {
  currentUnit: number;
  totalUnits: number;
  existingProgress: number;
  completedUnits: number[];
}): number {
  const safeTotal = Math.max(1, opts.totalUnits || 1);
  if (opts.completedUnits.length > 0) {
    return Math.min(100, Math.round((opts.completedUnits.length / safeTotal) * 100));
  }
  const safeCurrent = Math.min(safeTotal, Math.max(1, opts.currentUnit || 1));
  const positionPct = Math.round((safeCurrent / safeTotal) * 100);
  const existing = Number.isFinite(opts.existingProgress)
    ? Math.max(0, Math.min(100, opts.existingProgress))
    : 0;
  return Math.max(existing, positionPct);
}

/**
 * Measures true delayed unassisted retention:
 * For each unique card, inspects the first unassisted review (`hintUsed === 0`)
 * that occurred after at least `minDelayDays` since the card's previous review.
 * First-time reviews and hinted reviews are excluded so short-term familiarity
 * or AI hints never inflate delayed retention.
 */
export function computeDelayedRetention(
  reviews: ReviewRetentionInput[],
  nowMs = Date.now(),
  minDelayDays = 6
): DelayedRetentionMetric {
  const minDelayMs = Math.max(1, minDelayDays) * DAY_MS;
  const windowStart = nowMs - 90 * DAY_MS;

  const byCard = new Map<string, ReviewRetentionInput[]>();
  for (const r of reviews) {
    if (r.reviewedAt > nowMs) continue;
    const list = byCard.get(r.flashcardId);
    if (list) list.push(r);
    else byCard.set(r.flashcardId, [r]);
  }

  let eligible = 0;
  let passed = 0;

  for (const list of byCard.values()) {
    list.sort((a, b) => a.reviewedAt - b.reviewedAt);
    for (let i = 1; i < list.length; i += 1) {
      const prev = list[i - 1];
      const curr = list[i];
      if (curr.reviewedAt < windowStart) continue;
      if (curr.hintUsed) continue;
      const gapMs = curr.reviewedAt - prev.reviewedAt;
      if (gapMs >= minDelayMs) {
        eligible += 1;
        if (curr.rating !== "again") {
          passed += 1;
        }
        break; // Count at most once per card for the delayed checkpoint
      }
    }
  }

  return {
    rate: eligible > 0 ? Math.round((passed / eligible) * 100) : null,
    passed,
    eligible,
    minDelayDays,
  };
}
