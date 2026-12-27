import type { FsrsRatingKey } from "@/lib/learning/fsrs";
import type { FlashcardType, ImageOcclusionData } from "@/contracts";

export interface FlashcardItem {
  id: string;
  documentId: string;
  documentTitle?: string;
  front: string;
  back: string;
  cardType?: FlashcardType;
  occlusionData?: ImageOcclusionData | null;
  unitIndex: number;
  unitLabel: string;
  reps: number;
  lapses: number;
  scheduledDays?: number;
  state: number;
  dueAt: number;
  isDue: boolean;
  siblingGroupId?: string | null;
  buriedUntil?: number | null;
  isBuried?: boolean;
  isSuspended?: boolean;
  isLeech?: boolean;
  sourceQuizAttemptId?: string | null;
  nextIntervals: Record<FsrsRatingKey, string>;
}

export interface FlashcardDailyStatsClient {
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

export interface DraftCard {
  front: string;
  back: string;
  cardType: FlashcardType;
  unitIndex: number;
  unitLabel: string;
  isDuplicate: boolean;
  selected: boolean;
}

export interface PrefillFlashcard {
  front: string;
  back: string;
  unitIndex: number;
  unitLabel?: string;
  nonce: number;
}
