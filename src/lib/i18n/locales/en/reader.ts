import type { viReader } from "../vi/reader";

export const enReader = {
  backToLibrary: "Library",
  toc: "Contents",
  swapPanes: "Swap left/right panes",
  toggleStudio: "Toggle AI studio",
  typography: "Typography",
  exportNotes: "Export Markdown",
  exportAnki: "Export Anki (.tsv)",
  tabChat: "AI Chat",
  tabNotes: "Notes",
  tabFlashcards: "Flashcards",
  tabQuiz: "Quiz",
  tabMindmap: "Summary & Mindmap",
  tabCoach: "Coach",
  actionHighlight: "Highlight",
  actionNote: "Note",
  actionExplain: "Explain",
  actionSummarize: "Summarize",
  actionTranslate: "Translate",
  actionAskAi: "Ask AI",
  actionFlashcard: "Flashcard",
} as const satisfies Record<keyof typeof viReader, string>;
