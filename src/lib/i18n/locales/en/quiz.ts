import type { viQuiz } from "../vi/quiz";

export const enQuiz = {
  quizScopeNotes: "From my notes & highlights",
  quizGenerate: "Generate AI Quiz",
  quizCount: "Questions",
  quizType: "Question Type",
  quizTypeMcq: "Multiple Choice",
  quizTypeOpen: "Short Answer",
  quizTypeMixed: "Mixed",
  quizSubmit: "Submit & Grade",
  quizScore: "Score",
  quizExplanation: "Explanation",
} as const satisfies Record<keyof typeof viQuiz, string>;
