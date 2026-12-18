import type { CardLimits } from "@/contracts/card-limits";
import { z } from "zod";
import type { BloomLevel, TutorMode } from "@/contracts";

export const courseDocRoleSchema = z.enum([
  "core",
  "slides",
  "paper",
  "reference",
]);
export type CourseDocRole = z.infer<typeof courseDocRoleSchema>;

export const createCourseSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().max(1200).optional().default(""),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional()
    .default("#2563eb"),
  examDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  documentIds: z.array(z.string().min(1)).max(50).optional().default([]),
});

export const updateCourseSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  description: z.string().max(1200).optional(),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  examDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
});

export const setCourseDocumentsSchema = z.object({
  documents: z
    .array(
      z.object({
        documentId: z.string().min(1),
        role: courseDocRoleSchema.optional().default("core"),
        sortOrder: z.number().int().min(0).optional(),
      })
    )
    .max(50),
});

export const courseChatRequestSchema = z.object({
  message: z.string().trim().min(1).max(4000),
  sessionId: z.string().min(1).max(80).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(6000),
      })
    )
    .max(20)
    .optional()
    .default([]),
  documentIds: z.array(z.string().min(1)).max(50).optional(),
  mode: z
    .enum(["general", "standard", "socratic", "intuitive", "exam"])
    .optional()
    .default("standard"),
  providerId: z.string().optional(),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export const courseStudioKindSchema = z.enum([
  "note",
  "study_guide",
  "briefing",
  "faq",
  "comparison",
  "mindmap",
  "audio",
]);
export type CourseStudioItemKind = z.infer<typeof courseStudioKindSchema>;

export const createCourseChatSessionSchema = z.object({
  title: z.string().trim().max(160).optional().default(""),
  mode: z
    .enum(["general", "standard", "socratic", "intuitive", "exam"])
    .optional()
    .default("standard"),
  selectedDocIds: z.array(z.string().min(1)).max(50).nullable().optional(),
});

export const updateCourseChatSessionSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  mode: z.enum(["general", "standard", "socratic", "intuitive", "exam"]).optional(),
  selectedDocIds: z.array(z.string().min(1)).max(50).nullable().optional(),
});

export const courseOverviewRequestSchema = z.object({
  documentIds: z.array(z.string().min(1)).max(50).optional(),
  force: z.boolean().optional().default(false),
  providerId: z.string().optional(),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export const courseOverviewGeneratedSchema = z.object({
  summary: z.string().min(10).max(2000),
  themes: z.array(z.string().min(1).max(120)).min(1).max(8),
  suggestedQuestions: z.array(z.string().min(5).max(300)).min(1).max(6),
});

export const courseSourceGuideRequestSchema = z.object({
  force: z.boolean().optional().default(false),
  providerId: z.string().optional(),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export const courseSourceGuideGeneratedSchema = z.object({
  summary: z.string().min(10).max(1800),
  keyTopics: z.array(z.string().min(1).max(100)).min(1).max(8),
  keyQuestions: z.array(z.string().min(5).max(260)).min(1).max(5),
});

export const attachCourseSourceSchema = z.union([
  z.object({
    type: z.literal("document"),
    documentId: z.string().min(1),
    role: courseDocRoleSchema.optional().default("core"),
  }),
  z.object({
    type: z.literal("text"),
    title: z.string().trim().min(1).max(200),
    content: z.string().trim().min(10).max(500_000),
    role: courseDocRoleSchema.optional().default("reference"),
  }),
]);

export const createCourseStudioNoteSchema = z.object({
  title: z.string().trim().min(1).max(200),
  contentMarkdown: z.string().max(200_000).optional().default(""),
  sourceDocIds: z.array(z.string().min(1)).max(50).optional().default([]),
  citations: z
    .array(
      z.object({
        index: z.number().int().min(1).optional(),
        documentId: z.string(),
        documentTitle: z.string(),
        unitIndex: z.number().int().min(1),
        unitLabel: z.string(),
        heading: z.string().default(""),
        snippet: z.string().default(""),
      })
    )
    .max(20)
    .optional()
    .default([]),
  isPinned: z.boolean().optional().default(false),
});

export const updateCourseStudioItemSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  contentMarkdown: z.string().max(200_000).optional(),
  isPinned: z.boolean().optional(),
});

export const studioGeneratableKindSchema = z.enum([
  "study_guide",
  "briefing",
  "faq",
  "comparison",
  "mindmap",
]);
export type StudioGeneratableKind = z.infer<typeof studioGeneratableKindSchema>;

export const generateStudioArtifactSchema = z.object({
  kind: studioGeneratableKindSchema,
  documentIds: z.array(z.string().min(1)).max(50).optional(),
  customInstructions: z.string().max(1000).optional().default(""),
  providerId: z.string().optional(),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export const courseFlashcardDraftSchema = z.object({
  front: z.string().trim().min(2).max(1200),
  back: z.string().trim().min(1).max(2000),
  cardType: z.enum(["qa", "cloze"]).optional().default("qa"),
  documentId: z.string().min(1),
  documentTitle: z.string().optional().default(""),
  unitIndex: z.number().int().min(1).optional().default(1),
  unitLabel: z.string().optional().default(""),
});

export const courseFlashcardsRequestSchema = z.union([
  z.object({
    action: z.literal("preview"),
    count: z.number().int().min(3).max(20).optional().default(8),
    cardStyle: z.enum(["mixed", "qa", "cloze"]).optional().default("mixed"),
    focusWeakSpots: z.boolean().optional().default(true),
    documentIds: z.array(z.string().min(1)).max(50).optional(),
    providerId: z.string().optional(),
    locale: z.enum(["vi", "en"]).optional().default("vi"),
  }),
  z.object({
    action: z.literal("commit"),
    cards: z.array(courseFlashcardDraftSchema).min(1).max(30),
  }),
]);

export type GenerateStudioArtifactInput = z.infer<
  typeof generateStudioArtifactSchema
>;
export type CourseFlashcardDraft = z.infer<typeof courseFlashcardDraftSchema>;
export type CourseFlashcardsRequestInput = z.infer<
  typeof courseFlashcardsRequestSchema
>;

export const audioOverviewLengthSchema = z.enum(["short", "medium", "deep"]);
export type AudioOverviewLength = z.infer<typeof audioOverviewLengthSchema>;

export const generateCourseAudioSchema = z.object({
  length: audioOverviewLengthSchema.optional().default("short"),
  focusPrompt: z.string().max(600).optional().default(""),
  documentIds: z.array(z.string().min(1)).max(50).optional(),
  providerId: z.string().optional(),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export type GenerateCourseAudioInput = z.infer<
  typeof generateCourseAudioSchema
>;

export interface AudioDialogueTurn {
  speaker: "A" | "B";
  style: string;
  text: string;
  citationIndex?: number | null;
}

export interface AudioOverviewPayload {
  audioEngine: "gemini_tts" | "openai_tts" | "browser_tts";
  hosts: { a: string; b: string };
  summary: string;
  turns: AudioDialogueTurn[];
  length: AudioOverviewLength;
  locale: "vi" | "en";
  ttsFallbackReason?: string;
}

export const courseExamRequestSchema = z.object({
  count: z.number().int().min(3).max(15).optional().default(6),
  quizType: z.enum(["mcq", "open", "mixed"]).optional().default("mixed"),
  bloomLevel: z
    .enum(["understand", "apply", "case_study", "adaptive_mix"])
    .optional()
    .default("adaptive_mix"),
  focusWeakSpots: z.boolean().optional().default(true),
  documentIds: z.array(z.string().min(1)).max(50).optional(),
  providerId: z.string().optional(),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export const courseExamGeneratedSchema = z.object({
  title: z.string().min(2).max(200),
  questions: z
    .array(
      z.object({
        type: z.enum(["mcq", "open"]),
        question: z.string().min(5),
        options: z.array(z.string()).optional(),
        correctAnswer: z.string().min(1),
        explanation: z.string().optional().default(""),
        bloomLevel: z
          .enum(["understand", "apply", "case_study", "adaptive_mix"])
          .optional()
          .default("apply"),
        sourceDocumentId: z.string().optional().default(""),
        unitIndex: z.number().int().min(1).optional().default(1),
        unitLabel: z.string().optional().default(""),
      })
    )
    .min(1),
});

export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;
export type SetCourseDocumentsInput = z.infer<typeof setCourseDocumentsSchema>;
export type CourseChatRequestInput = z.infer<typeof courseChatRequestSchema>;
export type CourseExamRequestInput = z.infer<typeof courseExamRequestSchema>;
export type CreateCourseChatSessionInput = z.infer<
  typeof createCourseChatSessionSchema
>;
export type UpdateCourseChatSessionInput = z.infer<
  typeof updateCourseChatSessionSchema
>;
export type CourseOverviewRequestInput = z.infer<
  typeof courseOverviewRequestSchema
>;
export type CourseSourceGuideRequestInput = z.infer<
  typeof courseSourceGuideRequestSchema
>;
export type AttachCourseSourceInput = z.infer<typeof attachCourseSourceSchema>;
export type CreateCourseStudioNoteInput = z.infer<
  typeof createCourseStudioNoteSchema
>;
export type UpdateCourseStudioItemInput = z.infer<
  typeof updateCourseStudioItemSchema
>;

export interface CrossDocCitation {
  index?: number;
  documentId: string;
  documentTitle: string;
  unitIndex: number;
  unitLabel: string;
  heading: string;
  snippet: string;
}

export interface CourseOverview {
  summary: string;
  themes: string[];
  suggestedQuestions: string[];
  docSignature: string;
  updatedAt: number;
}

export interface CourseSourceGuide {
  summary: string;
  keyTopics: string[];
  keyQuestions: string[];
  updatedAt: number;
}

export interface CourseSourcePassagePreview {
  documentId: string;
  documentTitle: string;
  fileType: string;
  role: CourseDocRole;
  totalUnits: number;
  unitIndex: number;
  unitLabel: string;
  heading: string;
  content: string;
  highlightSnippet: string;
  guide: CourseSourceGuide | null;
}

export interface CourseListItem {
  id: string;
  title: string;
  description: string;
  color: string;
  examDate: string | null;
  documentCount: number;
  studioCount?: number;
  masteryScore?: number | null;
  cardLimits?: CardLimits;
  avgReadingProgress: number;
  dueFlashcardsCount: number;
  totalFlashcardsCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface CourseDocumentItem {
  id: string;
  title: string;
  author: string;
  fileType: string;
  totalUnits: number;
  currentUnit: number;
  readingProgress: number;
  role: CourseDocRole;
  sortOrder: number;
  hasGuide?: boolean;
  dueFlashcardsCount: number;
  totalFlashcardsCount: number;
  masteryScore: number | null;
  weakSpotCount: number;
}

export interface CourseWeakSpotItem {
  documentId: string;
  documentTitle: string;
  unitIndex: number;
  unitLabel: string;
  masteryScore: number | null;
  missedTopics: string[];
  flashcardsDue: number;
}

export interface CourseDetail {
  id: string;
  title: string;
  description: string;
  color: string;
  examDate: string | null;
  overview?: CourseOverview | null;
  createdAt: number;
  updatedAt: number;
  documents: CourseDocumentItem[];
  mastery: {
    overallScore: number | null;
    avgReadingProgress: number;
    cardLimits?: CardLimits;
    dueFlashcardsCount: number;
    totalFlashcardsCount: number;
    weakSpotCount: number;
    weakSpots: CourseWeakSpotItem[];
  };
}

export interface CourseChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: CrossDocCitation[];
  followups?: string[];
  mode?: TutorMode;
  createdAt?: number;
}

export interface CourseChatSessionSummary {
  id: string;
  courseId: string;
  title: string;
  mode: TutorMode;
  selectedDocIds: string[] | null;
  messageCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface CourseChatSessionDetail extends CourseChatSessionSummary {
  messages: CourseChatMessage[];
}

export interface CourseStudioItem {
  id: string;
  courseId: string;
  kind: CourseStudioItemKind;
  title: string;
  contentMarkdown: string;
  payload: Record<string, unknown>;
  sourceDocIds: string[];
  citations: CrossDocCitation[];
  audioFilePath: string | null;
  audioMimeType: string | null;
  isPinned: boolean;
  exportedNoteId: string | null;
  convertedDocumentId: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface CourseExamQuestion {
  id: string;
  type: "mcq" | "open";
  question: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
  bloomLevel: BloomLevel;
  sourceDocumentId: string;
  sourceDocumentTitle: string;
  unitIndex: number;
  unitLabel: string;
}

export interface CourseExamResult {
  title: string;
  questions: CourseExamQuestion[];
}

export interface RelatedConceptHit {
  documentId: string;
  documentTitle: string;
  inSameCourse: boolean;
  unitIndex: number;
  unitLabel: string;
  heading: string;
  snippet: string;
  score: number;
  notesCount: number;
  flashcardsCount: number;
}

export interface CourseExamSession {
  id: string;
  exam: CourseExamResult;
  answers: Record<string, string>;
  createdAt: number;
  submittedAt: number | null;
}

export const examSubmissionSchema = z.object({
  id: z.string().min(1),
  answers: z.record(z.string().max(80), z.string().max(20000)),
});
