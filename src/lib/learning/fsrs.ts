import {
  createEmptyCard,
  fsrs,
  Rating,
  State,
  type Card,
  type Grade,
} from "ts-fsrs";

const scheduler = fsrs({
  enable_fuzz: true,
  enable_short_term: true,
});

const previewScheduler = fsrs({
  enable_fuzz: false,
  enable_short_term: true,
});

export type FsrsRatingKey = "again" | "hard" | "good" | "easy";

export interface StoredFlashcardFsrs {
  stability: number;
  difficulty: number;
  scheduledDays: number;
  reps: number;
  lapses: number;
  learningSteps: number;
  state: number;
  dueAt: number;
  lastReviewAt: number | null;
}

const RATING_MAP: Record<FsrsRatingKey, Grade> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
};

export function createInitialFsrsState(now = new Date()): StoredFlashcardFsrs {
  const card = createEmptyCard(now);
  return {
    stability: card.stability,
    difficulty: card.difficulty,
    scheduledDays: card.scheduled_days,
    reps: card.reps,
    lapses: card.lapses,
    learningSteps: card.learning_steps ?? 0,
    state: card.state,
    dueAt: card.due.getTime(),
    lastReviewAt: null,
  };
}

export function toFsrsCard(row: StoredFlashcardFsrs): Card {
  return {
    due: new Date(row.dueAt),
    stability: row.stability,
    difficulty: row.difficulty,
    scheduled_days: row.scheduledDays,
    reps: row.reps,
    lapses: row.lapses,
    learning_steps: row.learningSteps,
    state: row.state as State,
    last_review: row.lastReviewAt ? new Date(row.lastReviewAt) : undefined,
  };
}

export interface FsrsRuntimeOptions {
  requestRetention?: number;
  maximumInterval?: number;
  enableFuzz?: boolean;
  enableShortTerm?: boolean;
  customWeights?: string;
}

export function parseFsrsWeights(raw: string | undefined): number[] | undefined {
  if (!raw || !raw.trim()) return undefined;
  const cleaned = raw.trim().replace(/^\[|\]$/g, "");
  const parts = cleaned
    .split(/[\s,;]+/)
    .map((s) => Number(s))
    .filter((n) => Number.isFinite(n));
  if (parts.length !== 17 && parts.length !== 19 && parts.length !== 21) {
    return undefined;
  }
  return parts;
}

export function createConfiguredFsrsScheduler(
  options?: FsrsRuntimeOptions,
  forceDisableFuzz = false
) {
  const weights = parseFsrsWeights(options?.customWeights);
  return fsrs({
    enable_fuzz: forceDisableFuzz ? false : (options?.enableFuzz ?? true),
    enable_short_term: options?.enableShortTerm ?? true,
    ...(typeof options?.requestRetention === "number" &&
    Number.isFinite(options.requestRetention)
      ? {
          request_retention: Math.min(
            0.99,
            Math.max(0.7, options.requestRetention)
          ),
        }
      : {}),
    ...(typeof options?.maximumInterval === "number" &&
    Number.isFinite(options.maximumInterval)
      ? {
          maximum_interval: Math.min(
            36500,
            Math.max(30, Math.trunc(options.maximumInterval))
          ),
        }
      : {}),
    ...(weights ? { w: weights } : {}),
  });
}

export function scheduleFlashcardReview(
  current: StoredFlashcardFsrs,
  ratingKey: FsrsRatingKey,
  now = new Date(),
  options?: FsrsRuntimeOptions
): StoredFlashcardFsrs {
  const card = toFsrsCard(current);
  const grade = RATING_MAP[ratingKey];
  const activeScheduler = options
    ? createConfiguredFsrsScheduler(options, false)
    : scheduler;
  const record = activeScheduler.repeat(card, now);
  const next = record[grade].card;

  return {
    stability: next.stability,
    difficulty: next.difficulty,
    scheduledDays: next.scheduled_days,
    reps: next.reps,
    lapses: next.lapses,
    learningSteps: next.learning_steps ?? 0,
    state: next.state,
    dueAt: next.due.getTime(),
    lastReviewAt: next.last_review ? next.last_review.getTime() : now.getTime(),
  };
}

/**
 * Computes estimated FSRS retrievability R(t, S) in [0, 1] for a reviewed card,
 * or `null` for brand-new cards (`reps === 0`) that have never been tested yet.
 */
export function computeCardRetrievability(
  card: StoredFlashcardFsrs,
  nowMs = Date.now()
): number | null {
  if (card.reps <= 0) return null;
  try {
    // Use the same FSRS-6 model/parameters as scheduling instead of the old
    // hard-coded R = 1/(1+t/(9S)) approximation.
    const r = scheduler.retrievability(toFsrsCard(card), new Date(nowMs));
    if (Number.isFinite(r)) return Math.max(0, Math.min(1, r));
  } catch {
    // Fall through to the conservative approximation below.
  }
  const stabilityDays = Math.max(0.1, card.stability || 0.5);
  const lastMs = card.lastReviewAt ?? nowMs;
  const elapsedDays = Math.max(0, (nowMs - lastMs) / 86_400_000);
  const fallback = 1 / (1 + elapsedDays / (9 * stabilityDays));
  return Math.max(0, Math.min(1, fallback));
}

export function previewNextIntervals(
  current: StoredFlashcardFsrs,
  now = new Date(),
  options?: FsrsRuntimeOptions
): Record<FsrsRatingKey, string> {
  const card = toFsrsCard(current);
  const activePreview = options
    ? createConfiguredFsrsScheduler(options, true)
    : previewScheduler;
  const record = activePreview.repeat(card, now);

  const fmt = (due: Date) => {
    const diffMin = Math.max(
      1,
      Math.round((due.getTime() - now.getTime()) / 60000)
    );
    if (diffMin < 60) return `${diffMin}m`;
    const diffHours = Math.round(diffMin / 60);
    if (diffHours < 24) return `${diffHours}h`;
    const diffDays = Math.round(diffHours / 24);
    if (diffDays < 30) return `${diffDays}d`;
    if (diffDays < 365) return `${Math.round(diffDays / 30)}mo`;
    return `${(diffDays / 365).toFixed(1)}y`;
  };

  return {
    again: fmt(record[Rating.Again].card.due),
    hard: fmt(record[Rating.Hard].card.due),
    good: fmt(record[Rating.Good].card.due),
    easy: fmt(record[Rating.Easy].card.due),
  };
}
