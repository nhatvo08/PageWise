import { z } from "zod";
import type { CardLimits } from "@/contracts/card-limits";

export const cardLimitsSchema = z.object({
  newStudiedToday: z.number().int().min(0),
  newLimit: z.number().int().min(0),
  reviewsDoneToday: z.number().int().min(0),
  reviewLimit: z.number().int().min(0),
  waitingNew: z.number().int().min(0),
  waitingReview: z.number().int().min(0),
}) satisfies z.ZodType<CardLimits>;

export const dashboardKpisSchema = z.object({
  todaySeconds: z.number().int().min(0),
  dailyGoalMinutes: z.number().int().min(5).max(480),
  streakDays: z.number().int().min(0),
  bestStreakDays: z.number().int().min(0),
  dueFlashcards: z.number().int().min(0),
  waitingFlashcards: z.number().int().min(0),
  totalFlashcards: z.number().int().min(0),
  cardLimits: cardLimitsSchema,
  retentionRate7d: z.number().int().min(0).max(100).nullable(),
  reviews7d: z.number().int().min(0),
  totalDocuments: z.number().int().min(0),
  totalHighlights: z.number().int().min(0),
  hasAiProvider: z.boolean(),
});

export const activityDayPointSchema = z.object({
  dateKey: z.string(),
  readingSeconds: z.number().int().min(0),
  reviewsCount: z.number().int().min(0),
  goalMet: z.boolean(),
});

export const recentDocumentItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  author: z.string(),
  fileType: z.string(),
  folder: z.string(),
  currentUnit: z.number().int().min(1),
  totalUnits: z.number().int().min(1),
  readingProgress: z.number().min(0).max(100),
  dueFlashcards: z.number().int().min(0),
  lastOpenedAt: z.number().int(),
});

export const weakSpotReasonSchema = z.enum(["quiz", "flashcards", "feynman"]);

export const dashboardWeakSpotSchema = z.object({
  documentId: z.string(),
  documentTitle: z.string(),
  unitIndex: z.number().int().min(1),
  unitLabel: z.string(),
  masteryScore: z.number().int().min(0).max(100),
  reason: weakSpotReasonSchema,
  topicPreview: z.string(),
});

export const dashboardCourseItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  color: z.string(),
  examDate: z.string().nullable(),
  documentCount: z.number().int().min(0),
  dueFlashcardsCount: z.number().int().min(0),
  avgReadingProgress: z.number().int().min(0).max(100),
});

export const recentNoteItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  category: z.string(),
  isPinned: z.boolean(),
  documentId: z.string().nullable(),
  documentTitle: z.string(),
  updatedAt: z.number().int(),
});

export const dashboardSummarySchema = z.object({
  todayKey: z.string(),
  todayDailyNoteId: z.string().nullable(),
  kpis: dashboardKpisSchema,
  activityDays: z.array(activityDayPointSchema),
  recentDocuments: z.array(recentDocumentItemSchema),
  weakSpots: z.array(dashboardWeakSpotSchema),
  courses: z.array(dashboardCourseItemSchema),
  recentNotes: z.array(recentNoteItemSchema),
});

export type DashboardKpis = z.infer<typeof dashboardKpisSchema>;
export type ActivityDayPoint = z.infer<typeof activityDayPointSchema>;
export type RecentDocumentItem = z.infer<typeof recentDocumentItemSchema>;
export type WeakSpotReason = z.infer<typeof weakSpotReasonSchema>;
export type DashboardWeakSpot = z.infer<typeof dashboardWeakSpotSchema>;
export type DashboardCourseItem = z.infer<typeof dashboardCourseItemSchema>;
export type RecentNoteItem = z.infer<typeof recentNoteItemSchema>;
export type DashboardSummary = z.infer<typeof dashboardSummarySchema>;

export const dailyMinutesSchema = z.union([z.literal(5), z.literal(10), z.literal(20), z.literal(30)]);
export type DailyMinutes = z.infer<typeof dailyMinutesSchema>;
export interface DailyStep {
  id: string;
  kind: "cards" | "quiz" | "read" | "notes" | "exam" | "library";
  title: string;
  reason: string;
  estimatedMinutes: number;
  href: string;
  documentId?: string;
  unitIndex?: number;
  offlineCapable: boolean;
}
export interface DailySession {
  minutes: DailyMinutes;
  goalMet: boolean;
  todaySeconds: number;
  steps: DailyStep[];
}
