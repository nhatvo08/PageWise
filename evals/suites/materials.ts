import { getDb, schema } from "@/db";
import { generateDeterministicSummary } from "@/features/mindmap/server";
import { generateOfflineQuiz } from "@/features/quiz/server";
import { buildBatchCardsFromHighlights } from "@/lib/learning/highlight-to-card";
import { buildStudyPlan } from "@/lib/learning/study-plan";
import type { EvalSuite } from "../core";
import { Evidence } from "../core/evidence";
import { isolated } from "../core/isolated";
import { included, partition, subjects } from "../datasets/benchmark";

export function atomicCard(front: string, back: string, term: string, expected: string) {
  return front.length <= 120 && front.includes(term) && !front.includes(expected) &&
    front.split("?").length === 2 && back === expected;
}

export function validOptions(options: string[], correct: string, explanation: string, expected: string) {
  return options.length >= 3 && new Set(options.map(o => o.trim().toLowerCase())).size === options.length &&
    options.every(o => o.length > 0 && o.length < expected.length * 2) &&
    options.filter(o => o === expected).length === 1 && correct === expected && explanation.includes(expected);
}

export const materialsSuite: EvalSuite = {
  id: "learning-materials", name: "Learning material quality", pillar: "ai_quality", minTier: "quick",
  description: "Generate grounded cards, distractors, summaries, mindmaps and time-bounded study plans.",
  async run(ctx) {
    const e = new Evidence(this);
    return isolated(async () => {
      const db = getDb();
      let total = 0, cardsPassed = 0, quizPassed = 0, maps = 0, summaries = 0, plans = 0;
      for (let i = 0; i < 30; i++) {
        if (!included(partition(i), ctx.tier)) continue;
        const locale = i % 2 ? "vi" : "en";
        const documentId = "lab" + i;
        db.insert(schema.documents).values({ id: documentId, title: "Lab " + i,
          fileType: "md", fileName: "lab.md", filePath: documentId + ".md", createdAt: i, lastOpenedAt: i }).run();
        const facts = subjects.map(([vi, en, unit], j) => ({
          term: (locale === "vi" ? vi : en) + " " + documentId,
          value: (locale === "vi" ? "Số đo " : "Reading ") + (100 + 10 * i + j) + " " + unit,
        }));
        const highlights = facts.map(({ term, value }, j) => ({
          id: documentId + "-" + j, documentId, selectedText: term + ": " + value, color: "blue" as const,
          unitLabel: "Lab", unitIndex: 1, note: "", createdAt: j, updatedAt: j,
        }));
        db.insert(schema.highlights).values(highlights).run();
        const { cards } = buildBatchCardsFromHighlights(highlights, undefined, [], locale);
        const quiz = generateOfflineQuiz({ documentId, scope: "book", sources: ["highlights"], count: 10, quizType: "mcq", locale });
        for (const [index, { term, value }] of facts.entries()) {
          const card = cards.find(c => c.highlightId === highlights[index].id);
          if (card && atomicCard(card.front, card.back, term, value)) cardsPassed++;
          const q = quiz.questions.find(q => q.question.includes(term));
          if (q && q.type === "mcq" && q.sourceQuote === highlights[index].selectedText &&
            validOptions(q.options ?? [], q.correctAnswer, q.explanation, value)) quizPassed++;
          total++;
        }
        const { summary } = generateDeterministicSummary({ documentId, scope: "book", unitIndex: 1, format: "study_guide", locale });
        const covered = facts.filter(f => summary.summaryMarkdown.includes(f.term)).length;
        if (covered >= 5 && !/undefined|NaN/.test(summary.summaryMarkdown)) summaries++;
        if (/^mindmap/.test(summary.mermaidCode) && summary.mermaidCode.split("\n").length > 3 &&
          facts.some(f => summary.mermaidCode.includes(f.term))) maps++;
        const minutes = 1 + i;
        const { studyPlan } = buildStudyPlan([], undefined, 1, 1, 12, minutes);
        if (studyPlan.some(s => s.kind === "review_flashcards") &&
          studyPlan.reduce((sum, x) => sum + x.estimatedMinutes, 0) <= minutes) plans++;
      }
      e.metric("materials.cases_per_task", total, "cases");
      for (const [key, value] of Object.entries({ atomic_cards: cardsPassed / total, grounded_quiz: quizPassed / total,
        summary_coverage: summaries / (total / 10), mindmap: maps / (total / 10), plan_budget: plans / (total / 10) })) {
        e.target("materials." + key, value, 1);
      }
      e.notes.push("Offline generators. Content checks cover reference facts, source links, option uniqueness, hierarchy and time budget.");
      return e.finish();
    });
  },
};
