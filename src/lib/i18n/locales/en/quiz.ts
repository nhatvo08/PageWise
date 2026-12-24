import type { viQuiz } from "../vi/quiz";

export const enQuiz = {
  quizPartialResult: "The AI generated {actual} of {requested} valid questions. You can answer these or try a wider scope.",
  quizGenerationTimeout: "Quiz generation timed out. Try fewer questions, or increase/disable the timeout in AI settings and retry.",
  quizGenerationInvalid: "The AI returned an invalid quiz format. Try fewer questions or choose a different model.",
  quizWaiting: "pending",
  quizNoScore: "Not graded yet",
  quizUnscored: "Grading unavailable. Your answer is saved and excluded from the score. Check your AI settings and retry grading.",
  quizRetryFailed: "Some answers are still ungraded. Check your connection and AI settings.",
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
