import type {
  ConceptBeliefEstimate,
  ConceptDiagnosisTag,
  LearnerModelEngine,
  LearnerModelInput,
  LongitudinalLearnerSnapshot,
} from "@/core";
import { aggregateRecurringErrors } from "./error-taxonomy";

const DAY_MS = 86_400_000;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function confidenceProb(level: 1 | 2 | 3 | null): number | null {
  if (level === 1) return 0.25;
  if (level === 2) return 0.6;
  if (level === 3) return 0.92;
  return null;
}

function powerLawRetention(elapsedDays: number, stabilityDays: number): number {
  if (stabilityDays <= 0) return 0.35;
  if (elapsedDays <= 0) return 0.98;
  return clamp(Math.pow(1 + elapsedDays / (9 * stabilityDays), -1), 0.05, 0.99);
}

/**
 * Engine v1 (Independent Heuristic Baseline):
 * Evaluates each concept solely from its own independent event history,
 * ignoring prerequisite graph topology. Serves as the scientific control
 * baseline for comparing against `graph-bayesian-v2` and future research models.
 */
export const heuristicV1Engine: LearnerModelEngine = {
  id: "heuristic-v1",
  name: "Independent Heuristic (v1 Baseline)",
  version: "1.0.0",
  description:
    "Per-concept independent moving-average + forgetting curve baseline without graph prerequisite propagation.",

  estimate(input: LearnerModelInput): LongitudinalLearnerSnapshot {
    const eventsByConcept = new Map<string, LearnerModelInput["events"]>();
    for (const ev of input.events) {
      const list = eventsByConcept.get(ev.conceptId) ?? [];
      list.push(ev);
      eventsByConcept.set(ev.conceptId, list);
    }

    const estimates: ConceptBeliefEstimate[] = input.concepts.map((c) => {
      const evs = (eventsByConcept.get(c.id) ?? []).sort(
        (a, b) => a.createdAt - b.createdAt
      );
      let scoreSum = 0;
      let scoreCount = 0;
      let biasSum = 0;
      let biasCount = 0;
      let lastTs = c.lastUnassistedAt ?? 0;

      for (const ev of evs) {
        if (ev.assisted || ev.outcomeScore === null) continue;
        scoreSum += ev.outcomeScore;
        scoreCount += 1;
        lastTs = Math.max(lastTs, ev.createdAt);
        const cp = confidenceProb(ev.confidenceLevel);
        if (cp !== null) {
          biasSum += cp - ev.outcomeScore;
          biasCount += 1;
        }
      }

      const rawMean = scoreCount > 0 ? scoreSum / scoreCount : 0.35;
      const elapsedDays = lastTs > 0 ? Math.max(0, (input.nowMs - lastTs) / DAY_MS) : 0;
      const retNow =
        scoreCount > 0
          ? powerLawRetention(elapsedDays, Math.max(1, c.stabilityDays))
          : 0.35;
      const pKnow = clamp(rawMean * 0.7 + retNow * 0.3, 0.05, 0.98);
      const bias = biasCount > 0 ? biasSum / biasCount : 0;
      const pIllusion = clamp(bias > 0.15 ? bias * 1.4 : 0, 0, 1);

      let diagnosisTag: ConceptDiagnosisTag = "unseen";
      if (scoreCount === 0) diagnosisTag = "unseen";
      else if (pIllusion >= 0.35) diagnosisTag = "illusion_of_competence";
      else if (pKnow >= 0.78 && retNow >= 0.75) diagnosisTag = "mastered";
      else diagnosisTag = "needs_review";

      return {
        conceptId: c.id,
        canonicalKey: c.canonicalKey,
        title: c.title,
        pKnow: Number(pKnow.toFixed(3)),
        pIllusion: Number(pIllusion.toFixed(3)),
        predictedRetentionNow: Number(retNow.toFixed(3)),
        nearTransferScore: null,
        farTransferScore: null,
        prerequisiteRisk: 0,
        rootCausePrerequisiteIds: [],
        reviewPriority: Math.round((1 - pKnow) * 100),
        diagnosisTag,
        evidenceCount: scoreCount,
      };
    });

    const recurringErrors = aggregateRecurringErrors(input.misconceptions);
    const illusionConcepts = estimates.filter(
      (e) => e.diagnosisTag === "illusion_of_competence"
    );
    const reviewQueue = [...estimates]
      .sort((a, b) => b.reviewPriority - a.reviewPriority)
      .slice(0, 15);
    const avgPKnow =
      estimates.length > 0
        ? Number(
            (
              estimates.reduce((s, e) => s + e.pKnow, 0) / estimates.length
            ).toFixed(3)
          )
        : 0;

    return {
      engineId: this.id,
      engineVersion: this.version,
      evaluatedAt: input.nowMs,
      estimates,
      missingPrerequisites: [],
      illusionConcepts,
      recurringErrors,
      reviewQueue,
      summary: {
        totalConcepts: estimates.length,
        masteredCount: estimates.filter((e) => e.diagnosisTag === "mastered").length,
        illusionCount: illusionConcepts.length,
        prerequisiteBlockedCount: 0,
        weakTransferCount: 0,
        avgPKnow,
        avgTransferCompetence: null,
      },
    };
  },

  predictNextOutcome(
    input: LearnerModelInput,
    targetConceptId: string,
    nowMs: number
  ): number {
    const snap = this.estimate({ ...input, nowMs });
    const est = snap.estimates.find((e) => e.conceptId === targetConceptId);
    if (!est) return 0.5;
    return clamp(est.pKnow * 0.85 + 0.08, 0.05, 0.95);
  },
};
