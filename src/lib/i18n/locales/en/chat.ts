import type { viChat } from "../vi/chat";

export const enChat = {
  chatPlaceholder: "Ask anything about this document...",
  chatSend: "Send",
  chatNewSession: "New chat",
  chatRenameSession: "Rename chat session",
  chatRenamePlaceholder: "Enter chat session name...",
  chatScopeSelection: "Selection",
  chatScopeUnit: "Current Page/Section",
  chatScopeBook: "Whole Book (Hybrid Search)",
  socraticMode: "Socratic Tutor",
  socraticHint:
    "AI asks guiding questions so you discover the answer yourself",
  tutorModeStandard: "Standard Tutor",
  tutorModeSocratic: "Socratic",
  tutorModeIntuitive: "Intuitive & Analogies",
  tutorModeExam: "Exam & Deep Dive",
  stopGenerating: "Stop",
  regenerateResponse: "Regenerate",
  followUpTitle: "Explore deeper",
  continueInChat: "Continue in Chat",
  quickCardAiFlashcard: "AI Flashcards",
  quickCardGenerating: "Analyzing...",
  noProviderWarning:
    "No AI Provider configured yet. Open Settings to add an API Key or Custom Base URL.",
  goToSettings: "Open Settings",
  citationsLabel: "Sources",
  includeNotesInChat: "Include my notes",
  includeNotesInChatHint:
    "Let AI reference your personal lesson notes when answering",
} as const satisfies Record<keyof typeof viChat, string>;
