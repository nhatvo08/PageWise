import { safeJsonParse } from "@/lib/utils";

interface Result {
  questionId: string;
  isCorrect: boolean;
  score: number;
  gradingStatus?: "graded" | "failed";
}

// Attempts must be sorted newest first. A grading outage cannot erase earlier evidence.
export function* latestGradedResults(
  attempts: readonly {quizId: string; resultsJson: string; createdAt: number}[]
) {
  const seen = new Map<string, Set<string>>();
  const pending = new Map<string, Set<string>>();
  for (const attempt of attempts) {
    const id = attempt.quizId;
    const graded = seen.get(id) ?? new Set<string>();
    const failed = pending.get(id) ?? new Set<string>();
    seen.set(id, graded);
    pending.set(id, failed);
    for (const result of safeJsonParse<Result[]>(attempt.resultsJson, [])) {
      if (graded.has(result.questionId)) continue;
      if (result.gradingStatus === "failed") {
        failed.add(result.questionId);
        continue;
      }
      graded.add(result.questionId);
      yield { quizId: id, createdAt: attempt.createdAt, result, fallback: failed.has(result.questionId) };
    }
  }
}
