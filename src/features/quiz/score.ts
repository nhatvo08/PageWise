import type { QuizAttempt } from "./types";
import type { TranslationKey } from "@/lib/i18n/translations";

export function quizScoreLabel(attempt: QuizAttempt, t: (key: TranslationKey) => string) {
  const pending = attempt.results.filter(r => r.gradingStatus === "failed").length;
  const graded = attempt.results.length - pending;
  const score = graded ? attempt.score + "/" + graded : t("quizNoScore");
  return pending ? score + " · " + pending + " " + t("quizWaiting") : score;
}
