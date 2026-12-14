export type HighlightColor = "yellow" | "green" | "blue" | "pink" | "purple";

export interface HighlightItem {
  id: string;
  documentId: string;
  documentTitle?: string;
  color: HighlightColor;
  selectedText: string;
  note: string;
  unitIndex: number;
  unitLabel: string;
  locatorJson: string;
  createdAt: number;
  updatedAt: number;
}

export type NoteCategory = "general" | "key_idea" | "question" | "review";

export type NoteSourceType =
  | "manual"
  | "ai_chat"
  | "summary"
  | "merged_highlights";

export interface NoteItem {
  id: string;
  documentId: string;
  documentTitle?: string;
  title: string;
  content: string;
  category: NoteCategory;
  tags: string[];
  unitIndex: number | null;
  unitLabel: string;
  isPinned: boolean;
  sourceType: NoteSourceType;
  createdAt: number;
  updatedAt: number;
}

export type QuickAiAction =
  | "explain"
  | "summarize"
  | "translate"
  | "ask"
  | "flashcard";

export type TutorMode = "standard" | "socratic" | "intuitive" | "exam";

export type SummaryFormat =
  | "overview"
  | "study_guide"
  | "glossary"
  | "cheatsheet";

export type BloomLevel = "understand" | "apply" | "case_study";

export type FlashcardType = "qa" | "cloze";

export type StudioTab =
  | "chat"
  | "notes"
  | "flashcards"
  | "quiz"
  | "mindmap"
  | "coach";
