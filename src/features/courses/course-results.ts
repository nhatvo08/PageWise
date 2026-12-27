import type { CardLimits } from "@/contracts/card-limits";
import type { BloomLevel, LearningMode, TutorMode } from "@/contracts";
import type {
  ChatAttachmentItem,
  ChatMessageMeta,
  ChatMessagePart,
  ChatRuntimeOptions,
} from "@/features/chat";
import type { CourseDocRole, CourseStudioItemKind } from "./schemas";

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
  learningMode?: LearningMode;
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
  groupName?:string;notes?:string;chunkCount?:number;embedded?:number;ocrStatus?:string;sourceUrl?:string|null;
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
  notebookConfig?:import("./schemas").NotebookConfig;
  id: string;
  title: string;
  description: string;
  color: string;
  examDate: string | null;
  learningMode?: LearningMode;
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
  parts?: ChatMessagePart[];
  meta?: ChatMessageMeta;
  attachments?: ChatAttachmentItem[];
  imageDataUrl?: string | null;
  parentMessageId?: string | null;
  branchIndex?: number;
  siblingIds?: string[];
  mode?: TutorMode;
  createdAt?: number;
}

export interface CourseChatSessionSummary {
  id: string;
  courseId: string;
  title: string;
  mode: TutorMode;
  selectedDocIds: string[] | null;
  providerId?: string | null;
  settings?: ChatRuntimeOptions;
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
  sourceVerified?: boolean;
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
