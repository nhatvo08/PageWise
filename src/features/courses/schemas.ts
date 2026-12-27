import { z } from "zod";
import { chatRuntimeOptionsSchema } from "@/features/chat";
export {
  type CrossDocCitation, type CourseOverview, type CourseSourceGuide,
  type CourseSourcePassagePreview, type CourseListItem, type CourseDocumentItem,
  type CourseWeakSpotItem, type CourseDetail, type CourseChatMessage,
  type CourseChatSessionSummary, type CourseChatSessionDetail, type CourseStudioItem,
  type CourseExamQuestion, type CourseExamResult, type RelatedConceptHit,
  type CourseExamSession,
} from "./course-results";

export const courseDocRoleSchema = z.enum([
  "core",
  "slides",
  "paper",
  "reference",
]);
export type CourseDocRole = z.infer<typeof courseDocRoleSchema>;

export const courseLearningModeSchema = z.enum(["deep_mastery", "exam_cram"]);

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
  learningMode: courseLearningModeSchema.optional(),
  documentIds: z.array(z.string().min(1)).max(50).optional().default([]),
});

export const notebookConfigSchema=z.object({
 persona:z.enum(["tutor","critic","exam","executive","custom"]).default("tutor"),
 customInstructions:z.string().max(4000).default(""),
 responseLength:z.enum(["short","balanced","deep"]).default("balanced"),
 strictGrounding:z.boolean().default(true)
});
export type NotebookConfig=z.infer<typeof notebookConfigSchema>;
export const updateCourseSchema = z.object({
  notebookConfig:notebookConfigSchema.optional(),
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
  learningMode: courseLearningModeSchema.optional(),
});

export const setCourseDocumentsSchema = z.object({
  documents: z
    .array(
      z.object({
        documentId: z.string().min(1),
        role: courseDocRoleSchema.optional().default("core"),
        groupName:z.string().trim().max(120).optional(),
        notes:z.string().max(4000).optional(),
        sortOrder: z.number().int().min(0).optional(),
      })
    )
    .max(50),
});

const courseChatAttachmentSchema = z.object({
  id: z.string().min(1).max(160),
  name: z.string().min(1).max(260),
  mediaType: z.string().min(1).max(120),
  size: z.number().int().min(0).max(50_000_000),
  url: z.string().min(1).max(500),
  kind: z.enum(["image", "pdf", "audio", "document"]),
});

export const courseChatRequestSchema = z.object({
  message: z.string().trim().min(1).max(8000),
  sessionId: z.string().min(1).max(80).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(12000),
      })
    )
    .max(30)
    .optional()
    .default([]),
  documentIds: z.array(z.string().min(1)).max(50).optional(),
  mode: z
    .enum(["general", "standard", "socratic", "intuitive", "exam"])
    .optional()
    .default("standard"),
  providerId: z.string().optional(),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
  streamFormat: z.enum(["text", "events"]).optional().default("text"),
  runtimeOptions: chatRuntimeOptionsSchema.optional(),
  deepResearch: z.boolean().optional().default(false),
  web: z.boolean().optional().default(false),
  save: z.boolean().optional().default(false),
  imageDataUrl: z.string().max(14_000_000).nullable().optional(),
  attachments: z.array(courseChatAttachmentSchema).max(6).optional().default([]),
  regenerate: z.boolean().optional().default(false),
  editMessageId: z.string().min(1).max(80).optional(),
  parentMessageId: z.string().min(1).max(80).nullable().optional(),
  backgroundRun: z.boolean().optional().default(true),
});

export const courseStudioKindSchema = z.enum([
  "note",
  "study_guide",
  "briefing",
  "faq",
  "comparison",
  "mindmap",
  "audio","knowledge_graph","study_plan",
  "slide_deck","data_table","infographic","timeline","interactive_report","slide_overview",
]);
export type CourseStudioItemKind = z.infer<typeof courseStudioKindSchema>;

export const createCourseChatSessionSchema = z.object({
  title: z.string().trim().max(160).optional().default(""),
  mode: z
    .enum(["general", "standard", "socratic", "intuitive", "exam"])
    .optional()
    .default("standard"),
  selectedDocIds: z.array(z.string().min(1)).max(50).nullable().optional(),
  providerId: z.string().nullable().optional(),
  settings: chatRuntimeOptionsSchema.optional(),
});

export const updateCourseChatSessionSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  mode: z.enum(["general", "standard", "socratic", "intuitive", "exam"]).optional(),
  selectedDocIds: z.array(z.string().min(1)).max(50).nullable().optional(),
  providerId: z.string().nullable().optional(),
  settings: chatRuntimeOptionsSchema.optional(),
});

export const switchCourseBranchSchema = z.object({
  messageId: z.string().min(1).max(120),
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
  artifactCode:z.string().max(3000000).optional(),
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
  "slide_deck","data_table","infographic","timeline","interactive_report","slide_overview",
]);
export type StudioGeneratableKind = z.infer<typeof studioGeneratableKindSchema>;

export const generateStudioArtifactSchema = z.object({
  kind: studioGeneratableKindSchema,
  count:z.number().int().min(1).max(30).optional(),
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
  unitRange:z.tuple([z.number().int().positive(),z.number().int().positive()]).optional(),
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
        unitIndex: z.number().int().optional().default(0),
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

export const examSubmissionSchema = z.object({
  id: z.string().min(1),
  answers: z.record(z.string().max(80), z.string().max(20000)),
});
