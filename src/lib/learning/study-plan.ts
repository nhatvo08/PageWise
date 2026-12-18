import type { StudyPlanStep, UnitMasteryItem } from "./mastery";

export function dailyMinutes(input: unknown) {
  const n = Number(input);
  return Number.isFinite(n) && n > 0 ? Math.max(5, Math.min(480, Math.trunc(n))) : 30;
}

export function buildStudyPlan(
  units: UnitMasteryItem[], topWeak: UnitMasteryItem | undefined,
  currentUnit: number, totalUnits: number, due: number, minutes: number
) {
  const studyPlan: StudyPlanStep[] = [];
  const optionalSteps: StudyPlanStep[] = [];
  let left = minutes;
  function add(step: StudyPlanStep) {
    if (step.estimatedMinutes > left || studyPlan.length >= 4) {
      optionalSteps.push(step);
      return;
    }
    studyPlan.push(step);
    left -= step.estimatedMinutes;
  }

  if (due > 0) {
    const estimate = Math.max(1, Math.min(12, left || 12, Math.ceil(due * 0.7)));
    add({
      id: "plan-due-cards", kind: "review_flashcards", estimatedMinutes: estimate,
      count: Math.min(due, Math.floor(estimate / 0.7)),
    });
  }
  if (topWeak) {
    const focus = {
      unitIndex: topWeak.unitIndex, unitLabel: topWeak.unitLabel,
      score: topWeak.masteryScore,
      topicPreview: topWeak.missedTopics[0] || topWeak.feynmanVerdict || undefined,
    };
    add({ ...focus, id: "plan-remedial-" + topWeak.unitIndex, kind: "remedial_quiz", estimatedMinutes: 8 });
    add({ ...focus, id: "plan-socratic-" + topWeak.unitIndex, kind: "socratic_drill", estimatedMinutes: 6 });
  }
  const note = units.find(u => u.notesCount > 0 && u.latestFeynmanScore === null);
  if (note) add({
    id: "plan-feynman-" + note.unitIndex, kind: "feynman_check",
    estimatedMinutes: 6, unitIndex: note.unitIndex, unitLabel: note.unitLabel,
  });

  const current = units.find(u => u.unitIndex === currentUnit);
  if (!current || current.status === "untested") {
    add({ id: "plan-quiz-unit-" + currentUnit, kind: "build_quiz",
      estimatedMinutes: 7, unitIndex: currentUnit, unitLabel: current?.unitLabel || "#" + currentUnit });
  } else if (currentUnit < totalUnits) {
    const next = currentUnit + 1;
    add({ id: "plan-read-" + next, kind: "continue_reading",
      estimatedMinutes: Math.min(15, left || 10), unitIndex: next,
      unitLabel: units.find(u => u.unitIndex === next)?.unitLabel || "#" + next });
  }
  // A short session must still offer something useful when a full quiz won't fit.
  if (left > 0 && studyPlan.length < 4 && !studyPlan.some(s => s.kind === "continue_reading")) {
    const target = topWeak ?? current;
    add({ id: "plan-revisit", kind: "revisit", estimatedMinutes: Math.min(5, left),
      unitIndex: target?.unitIndex ?? currentUnit, unitLabel: target?.unitLabel || "#" + currentUnit });
  }
  return { studyPlan, optionalSteps };
}
