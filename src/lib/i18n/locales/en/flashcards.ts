import type { viFlashcards } from "../vi/flashcards";

export const enFlashcards = {
  createCard: "New Card",
  aiGenerateCards: "AI Generate from Section",
  frontLabel: "Front (Question / Concept)",
  backLabel: "Back (Answer / Explanation)",
  reviewNow: "Start Review",
  showAnswer: "Show Answer",
  rateAgain: "Again",
  rateHard: "Hard",
  rateGood: "Good",
  rateEasy: "Easy",
  allCaughtUp: "All caught up! No cards due right now.",
  cardsCount: "cards",
  dueCount: "due",
} as const satisfies Record<keyof typeof viFlashcards, string>;
