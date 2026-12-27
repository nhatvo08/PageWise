import type { CardLimits } from "@/contracts/card-limits";
import type { WebDocumentSummary } from "@/core";

export interface LibraryDoc {
  id: string;
  title: string;
  author: string;
  fileType: string;
  fileName: string;
  fileSize: number;
  sourceUrl: string | null;
  totalUnits: number;
  currentUnit: number;
  readingProgress: number;
  tags: string[];
  folder: string;
  webMeta?: WebDocumentSummary | null;
  highlightCount: number;
  flashcardCount: number;
  createdAt: number;
  lastOpenedAt: number;
}

export interface LibraryStats {
  totalDocuments: number;
  totalHighlights: number;
  totalFlashcards: number;
  dueFlashcards: number;
  cardLimits?: CardLimits;
  waitingFlashcards?: number;
  todaySeconds: number;
  dailyGoalMinutes: number;
  streakDays: number;
}
