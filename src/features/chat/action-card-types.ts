import type { NoteAction, NoteActionResult } from "./note-actions";
import type { HighlightColor } from "@/contracts";

export type WorkspaceProposalAction =
  | {
      kind: "update_flashcard";
      flashcardId: string;
      frontPreview: string;
      front?: string;
      back?: string;
      isSuspended?: boolean;
      buryHours?: number;
      reason?: string;
    }
  | {
      kind: "delete_flashcard";
      flashcardId: string;
      frontPreview: string;
      reason?: string;
    }
  | {
      kind: "create_quiz";
      documentId: string;
      title: string;
      scopeLabel?: string;
      questions: Array<{
        id: string;
        type: "mcq" | "short_answer";
        question: string;
        options?: string[];
        correctAnswer: string;
        explanation: string;
        unitIndex: number;
      }>;
    }
  | {
      kind: "create_summary";
      documentId: string;
      scopeKey: string;
      scopeLabel: string;
      format: "overview" | "study_guide" | "glossary" | "cheatsheet";
      summaryMarkdown: string;
      mermaidCode?: string;
    }
  | {
      kind: "update_highlight";
      highlightId: string;
      quotePreview: string;
      color?: HighlightColor;
      note?: string;
    }
  | {
      kind: "delete_highlight";
      highlightId: string;
      quotePreview: string;
    }
  | {
      kind: "update_document_metadata";
      documentId: string;
      documentTitle: string;
      title?: string;
      folder?: string;
      tags?: string[];
    }
  | {
      kind: "update_learner_profile";
      dailyGoalMinutes?: number;
      learnerLevel?: "beginner" | "intermediate" | "advanced";
      explanationStyle?: "concise" | "balanced" | "academic";
      customStudyInstructions?: string;
      reason?: string;
    }
  | {
      kind: "create_course_studio_item";
      courseId: string;
      courseTitle: string;
      itemKind: "note" | "study_guide" | "briefing" | "faq" | "comparison" | "mindmap";
      title: string;
      contentMarkdown: string;
      sourceDocIds?: string[];
      citations?: Array<{
        index?: number;
        documentId: string;
        documentTitle: string;
        unitIndex: number;
        unitLabel: string;
        heading: string;
        snippet: string;
      }>;
      payload?: Record<string, unknown>;
    }
  | {
      kind: "create_course_flashcards";
      courseId: string;
      courseTitle: string;
      cards: Array<{
        front: string;
        back: string;
        cardType?: "qa" | "cloze";
        documentId: string;
        documentTitle?: string;
        unitIndex: number;
        unitLabel?: string;
      }>;
    }
  | {
      kind: "update_course_study_plan_step";
      courseId: string;
      courseTitle: string;
      stepId: string;
      stepGoal?: string;
      status: "todo" | "in_progress" | "done";
      reason?: string;
    };

export type ChatActionCardData =
  | import("@/features/chat-extensions").ExtensionAction
  | NoteAction
  | WorkspaceProposalAction
  | {
      kind: "create_flashcards";
      /** Target document for standalone chats that are not bound to a document session. */
      documentId?: string;
      cards: Array<{
        front: string;
        back: string;
        unitIndex: number;
        cardType?: "qa" | "cloze";
      }>;
    }
  | {
      kind: "create_bookmark";
      documentId?: string;
      unitIndex: number;
      title: string;
      note?: string;
    }
  | {
      kind: "create_highlight";
      documentId?: string;
      unitIndex: number;
      exactQuote: string;
      color?: HighlightColor;
      note?: string;
    };

export interface ChatActionCardPart {
  type: "action-card";
  id: string;
  data: ChatActionCardData;
  status?: "pending" | "saved" | "dismissed";
  savedTarget?: NoteActionResult;
  stepIndex?: number;
}
