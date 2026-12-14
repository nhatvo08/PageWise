import type { FsrsRatingKey } from "@/lib/learning/fsrs";
import type { FlashcardType } from "@/contracts";

export interface FlashcardItem {
  id: string;
  documentId: string;
  documentTitle?: string;
  front: string;
  back: string;
  cardType?: FlashcardType;
  unitIndex: number;
  unitLabel: string;
  reps: number;
  lapses: number;
  state: number;
  dueAt: number;
  isDue: boolean;
  nextIntervals: Record<FsrsRatingKey, string>;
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
