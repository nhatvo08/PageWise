import { translations, type Locale } from "@/lib/i18n/translations";
import { buildStudyPlan } from "@/lib/learning/study-plan";
import { getDashboardSummary } from "./service";
import type { DailyMinutes, DailySession, DailyStep } from "./schemas";

export function buildDailyGuidedSession(
  minutes: DailyMinutes, nowMs = Date.now(), locale: Locale = "vi"
): DailySession {
  const { kpis, recentDocuments, weakSpots, courses, todayKey } = getDashboardSummary(nowMs);
  const goalMet = kpis.todaySeconds >= kpis.dailyGoalMinutes * 60;
  const t = translations[locale];
  const doc = recentDocuments.find(d => d.readingProgress < 100) ?? recentDocuments[0];
  const weak = weakSpots.find(s => s.reason !== "flashcards");
  const exam = courses.find(c => c.examDate && c.examDate >= todayKey);
  const steps: DailyStep[] = [];
  let left = minutes;
  function add(step: Omit<DailyStep, "id" | "estimatedMinutes" | "offlineCapable">, duration: number) {
    if (!left || steps.length === 4) return;
    const estimatedMinutes = Math.min(left, duration);
    steps.push({ ...step, id: step.kind, estimatedMinutes, offlineCapable: step.kind !== "quiz" });
    left -= estimatedMinutes;
  }
  const due = buildStudyPlan([], undefined, 1, 1, kpis.dueFlashcards, minutes).studyPlan
    .find(step => step.kind === "review_flashcards");
  if (due) add({
    kind: "cards", title: t.dailyCards, reason: kpis.dueFlashcards + " " + t.dailyReady,
    href: "/flashcards/review",
  }, Math.min(due.estimatedMinutes, Math.ceil(minutes / 2)));

  if (weak && (left >= 4 || !steps.length)) {
    const canQuiz = kpis.hasAiProvider && left >= 7;
    add({
      kind: canQuiz ? "quiz" : "read", title: (canQuiz ? t.dailyQuiz : t.dailyRead) + " · " + weak.documentTitle,
      reason: weak.unitLabel + " · " + t.dailyWeak + " " + weak.masteryScore + "%",
      documentId: weak.documentId, unitIndex: weak.unitIndex,
      href: "/reader/" + weak.documentId + "?unit=" + weak.unitIndex + (canQuiz ? "&tab=quiz" : ""),
    }, Math.min(8, left - 2));
  }
  if (exam && left >= 6) add({
    kind: "exam", title: t.dailyExam + " · " + exam.title,
    reason: exam.examDate!, href: "/courses/" + exam.id,
  }, Math.min(8, left - 3));

  if (!doc) {
    add({ kind: "library", title: t.dailyLibrary, reason: t.dailyImport, href: "/library?upload=1" }, left - 1);
  } else if (!steps.some(s => s.kind === "read") && left >= 3 && steps.length < 3) {
    add({
      kind: "read", title: t.dailyRead + " · " + doc.title,
      reason: t.dailySection + " " + doc.currentUnit + "/" + doc.totalUnits,
      href: "/reader/" + doc.id + "?unit=" + doc.currentUnit,
      documentId: doc.id, unitIndex: doc.currentUnit,
    }, Math.ceil(left * 0.6));
  }
  const target = steps.find(s => s.documentId);
  const documentId = target?.documentId ?? doc?.id;
  const unitIndex = target?.unitIndex ?? doc?.currentUnit;
  add({
    kind: "notes", title: t.dailyNotes, reason: t.dailyRecall, documentId, unitIndex,
    href: documentId ? "/reader/" + documentId + "?unit=" + unitIndex + "&tab=notes" : "/notes",
  }, left);
  return { minutes, todaySeconds: kpis.todaySeconds, goalMet, steps };
}
