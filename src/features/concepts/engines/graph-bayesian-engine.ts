import { predictFromKnowledge } from "./prediction";
import type {
  ConceptBeliefEstimate,
  ConceptDiagnosisTag,
  LearnerEventRecord,
  LearnerModelEngine,
  LearnerModelInput,
  LongitudinalLearnerSnapshot,
  MissingPrerequisiteAlert,
} from "@/core";
import { aggregateRecurringErrors } from "./error-taxonomy";

const DAY_MS = 86_400_000;
const BKT_INIT = 0.28;
const BKT_SLIP = 0.12;
const BKT_GUESS = 0.2;
const BKT_TRANSIT = 0.22;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function confProb(level: 1 | 2 | 3 | null): number | null {
  if (level === 1) return 0.25;
  if (level === 2) return 0.6;
  if (level === 3) return 0.92;
  return null;
}

function fsrsRetrievability(elapsedDays: number, stabilityDays: number): number {
  const s = Math.max(0.75, stabilityDays);
  if (elapsedDays <= 0) return 0.99;
  return clamp(Math.pow(1 + elapsedDays / (9 * s), -1), 0.06, 0.99);
}

interface InternalPosterior {
  conceptId: string;
  pKnow: number;
  stabilityDays: number;
  lastUnassistedAt: number | null;
  evidenceCount: number;
  pIllusion: number;
  nearTransferScore: number | null;
  farTransferScore: number | null;
  recentFailRate: number;
}

function traceSingleConcept(
  conceptId: string,
  initialStability: number,
  activeMisconceptions: number,
  events: LearnerEventRecord[],
  nowMs: number
): InternalPosterior {
  const ordered = [...events].sort((a, b) => a.createdAt - b.createdAt);
  let pKnow = BKT_INIT;
  let stability = Math.max(1, initialStability || 1);
  let lastTs: number | null = null;
  let evidenceCount = 0;
  let highConfFails = 0;
  let biasSum = 0;
  let biasCount = 0;
  let nearSum = 0;
  let nearCount = 0;
  let farSum = 0;
  let farCount = 0;
  const recentOutcomes: number[] = [];

  for (const ev of ordered) {
    if (lastTs !== null && ev.createdAt > lastTs) {
      const deltaDays = (ev.createdAt - lastTs) / DAY_MS;
      const decay = fsrsRetrievability(deltaDays, stability);
      // Decay pulls pKnow smoothly toward baseline forgetting floor
      pKnow = clamp(0.15 + (pKnow - 0.15) * decay, 0.05, 0.98);
    }

    if (ev.assisted || ev.eventType === "escape_hatch") {
      // Assisted turns give mild learning transit but never confirm mastery
      pKnow = clamp(pKnow + (1 - pKnow) * 0.08, 0.05, 0.6);
      if (ev.eventType === "escape_hatch") {
        pKnow = Math.min(pKnow, 0.35);
      }
      lastTs = ev.createdAt;
      continue;
    }

    if (ev.outcomeScore === null || !Number.isFinite(ev.outcomeScore)) continue;
    const score = clamp(ev.outcomeScore, 0, 1);
    const correct = score >= 0.7;
    evidenceCount += 1;
    recentOutcomes.push(score);
    if (recentOutcomes.length > 4) recentOutcomes.shift();

    // Bayesian Knowledge Tracing likelihood update
    const pObsGivenKnow = correct ? 1 - BKT_SLIP : BKT_SLIP;
    const pObsGivenNot = correct ? BKT_GUESS : 1 - BKT_GUESS;
    const num = pKnow * pObsGivenKnow;
    const den = num + (1 - pKnow) * pObsGivenNot;
    const posterior = den > 0 ? num / den : pKnow;

    // Transit boost when succeeding; stability grows with spaced success
    const delayDays =
      lastTs !== null ? Math.max(0, (ev.createdAt - lastTs) / DAY_MS) : 0;
    if (correct) {
      const spacingMult = delayDays >= 1 ? Math.min(2.2, 1 + delayDays / 7) : 1.1;
      stability = clamp(stability * (1.35 * spacingMult), 1, 365);
      pKnow = clamp(posterior + (1 - posterior) * BKT_TRANSIT, 0.05, 0.98);
    } else {
      stability = clamp(stability * 0.5, 0.75, 180);
      pKnow = clamp(posterior * 0.85, 0.04, 0.95);
    }

    // Track illusion of competence (high JOL confidence + failure)
    const cp = confProb(ev.confidenceLevel);
    if (cp !== null) {
      biasSum += cp - score;
      biasCount += 1;
      if (cp >= 0.6 && score < 0.5) highConfFails += 1;
    }

    // Track near vs far transfer competence
    const scope =
      ev.transferScope ??
      (ev.eventType === "transfer_probe"
        ? "far"
        : ev.eventType === "quiz_item" || ev.eventType === "feynman"
          ? "near"
          : null);
    if (scope === "near") {
      nearSum += score;
      nearCount += 1;
    } else if (scope === "far") {
      farSum += score;
      farCount += 1;
    }

    lastTs = ev.createdAt;
  }

  // Apply forgetting decay up to `nowMs`
  if (lastTs !== null && nowMs > lastTs) {
    const elapsedDays = (nowMs - lastTs) / DAY_MS;
    const ret = fsrsRetrievability(elapsedDays, stability);
    pKnow = clamp(0.12 + (pKnow - 0.12) * ret, 0.04, 0.98);
  }

  // Active misconceptions cap mastery posterior
  if (activeMisconceptions > 0) {
    pKnow = Math.min(pKnow, 0.45);
  }

  const avgBias = biasCount > 0 ? biasSum / biasCount : 0;
  const highConfFailRate = evidenceCount > 0 ? highConfFails / evidenceCount : 0;
  const pIllusion = clamp(
    (avgBias > 0.12 ? avgBias * 1.3 : 0) + highConfFailRate * 0.75,
    0,
    1
  );
  const recentFailRate =
    recentOutcomes.length > 0
      ? recentOutcomes.filter((s) => s < 0.7).length / recentOutcomes.length
      : 0;

  return {
    conceptId,
    pKnow,
    stabilityDays: stability,
    lastUnassistedAt: lastTs,
    evidenceCount,
    pIllusion,
    nearTransferScore:
      nearCount > 0 ? Number((nearSum / nearCount).toFixed(3)) : null,
    farTransferScore: farCount > 0 ? Number((farSum / farCount).toFixed(3)) : null,
    recentFailRate,
  };
}

/**
 * Engine v2 (`graph-bayesian-v2`):
 * Combines BKT posterior updates, FSRS power-law forgetting, bidirectional
 * Bayesian Prerequisite Graph Propagation, Illusion-of-Competence estimation,
 * Near/Far Transfer separation, and Recurring Cognitive Error Taxonomy.
 */
function traceConceptGraph(input: LearnerModelInput) {
  const eventsByConcept = new Map<string, LearnerEventRecord[]>();
  for (const ev of input.events) {
    const list = eventsByConcept.get(ev.conceptId) ?? [];
    list.push(ev);
    eventsByConcept.set(ev.conceptId, list);
  }

  const conceptMap = new Map(input.concepts.map((c) => [c.id, c]));
  const posteriors = new Map<string, InternalPosterior>();
  for (const c of input.concepts) {
    posteriors.set(
      c.id,
      traceSingleConcept(
        c.id,
        c.stabilityDays,
        c.activeMisconceptionsCount,
        eventsByConcept.get(c.id) ?? [],
        input.nowMs
      )
    );
  }

  // Build prerequisite adjacency: source --prerequisite--> target
  const prereqsOf = new Map<string, Array<{ prereqId: string; weight: number }>>();
  const dependentsOf = new Map<string, Array<{ depId: string; weight: number }>>();
  const confusablesOf = new Map<string, string[]>();

  for (const edge of input.edges) {
    if (
      !conceptMap.has(edge.sourceConceptId) ||
      !conceptMap.has(edge.targetConceptId)
    ) {
      continue;
    }
    if (edge.relationType === "prerequisite") {
      const pList = prereqsOf.get(edge.targetConceptId) ?? [];
      pList.push({ prereqId: edge.sourceConceptId, weight: edge.weight });
      prereqsOf.set(edge.targetConceptId, pList);

      const dList = dependentsOf.get(edge.sourceConceptId) ?? [];
      dList.push({ depId: edge.targetConceptId, weight: edge.weight });
      dependentsOf.set(edge.sourceConceptId, dList);
    } else if (edge.relationType === "confusable") {
      const aList = confusablesOf.get(edge.sourceConceptId) ?? [];
      aList.push(edge.targetConceptId);
      confusablesOf.set(edge.sourceConceptId, aList);
      const bList = confusablesOf.get(edge.targetConceptId) ?? [];
      bList.push(edge.sourceConceptId);
      confusablesOf.set(edge.targetConceptId, bList);
    }
  }

  // Pass 1 (Upstream Bayesian Pull): repeated downstream failures imply weak untested prerequisites
  for (const [prereqId, deps] of dependentsOf.entries()) {
    const prePost = posteriors.get(prereqId);
    if (!prePost) continue;
    let failingWeight = 0;
    let succeedingWeight = 0;
    for (const { depId, weight } of deps) {
      const depPost = posteriors.get(depId);
      if (!depPost || depPost.evidenceCount === 0) continue;
      if (depPost.pKnow < 0.45 && depPost.recentFailRate >= 0.5) {
        failingWeight += weight;
      } else if (depPost.pKnow >= 0.78) {
        succeedingWeight += weight;
      }
    }
    if (failingWeight > 0 && prePost.evidenceCount < 3) {
      const pull = Math.min(0.28, failingWeight * 0.14);
      prePost.pKnow = clamp(prePost.pKnow - pull, 0.05, 0.95);
    } else if (succeedingWeight > 0 && prePost.evidenceCount === 0) {
      const boost = Math.min(0.22, succeedingWeight * 0.12);
      prePost.pKnow = clamp(prePost.pKnow + boost, 0.05, 0.85);
    }
  }
  return { posteriors, prereqsOf, dependentsOf, confusablesOf, conceptMap };
}

function buildConceptEstimate(
  c: LearnerModelInput["concepts"][number],
  post: InternalPosterior,
  prereqs: Array<{ prereqId: string; weight: number }>,
  posteriors: Map<string, InternalPosterior>,
  dependentsOf: Map<string, Array<{ depId: string; weight: number }>>,
  confusablesOf: Map<string, string[]>,
  conceptMap: Map<string, LearnerModelInput["concepts"][number]>,
  blockingMap: Map<string, Set<string>>,
  nowMs: number
): ConceptBeliefEstimate {
  let maxPrereqRisk = 0;
  const rootCauseIds: string[] = [];

  for (const { prereqId, weight } of prereqs) {
    const prePost = posteriors.get(prereqId);
    if (!prePost) continue;
    const gap = Math.max(0, 0.65 - prePost.pKnow);
    const weightedRisk = clamp((gap / 0.65) * Math.min(1.3, weight), 0, 1);
    if (weightedRisk > maxPrereqRisk) maxPrereqRisk = weightedRisk;
    if (prePost.pKnow < 0.52) {
      rootCauseIds.push(prereqId);
      const blockedSet = blockingMap.get(prereqId) ?? new Set();
      blockedSet.add(c.id);
      blockingMap.set(prereqId, blockedSet);
    }
  }

  // Confusable neighbor with active misconception adds slight interference
  const hasConfusableConflict = (confusablesOf.get(c.id) ?? []).some(
    (cid) => (conceptMap.get(cid)?.activeMisconceptionsCount ?? 0) > 0
  );
  const confusablePenalty = hasConfusableConflict ? 0.08 : 0;

  // Downstream effective mastery reflects prerequisite readiness
  const effectivePKnow = clamp(
    post.pKnow * (1 - maxPrereqRisk * 0.35) - confusablePenalty,
    0.04,
    0.98
  );

  const elapsedDays =
    post.lastUnassistedAt !== null
      ? Math.max(0, (nowMs - post.lastUnassistedAt) / DAY_MS)
      : 0;
  const predictedRetentionNow =
    post.evidenceCount > 0
      ? fsrsRetrievability(elapsedDays, post.stabilityDays)
      : clamp(effectivePKnow, 0.1, 0.6);

  // Diagnosis classification
  let diagnosisTag: ConceptDiagnosisTag = "unseen";
  if (post.pIllusion >= 0.35) {
    diagnosisTag = "illusion_of_competence";
  } else if (rootCauseIds.length > 0 && effectivePKnow < 0.65) {
    diagnosisTag = "prerequisite_blocked";
  } else if (post.evidenceCount === 0) {
    diagnosisTag = "unseen";
  } else if (
    post.farTransferScore !== null &&
    post.farTransferScore < 0.6 &&
    effectivePKnow >= 0.55
  ) {
    diagnosisTag = "weak_transfer";
  } else if (effectivePKnow >= 0.78 && predictedRetentionNow >= 0.72) {
    diagnosisTag = "mastered";
  } else {
    diagnosisTag = "needs_review";
  }

  const prereqCentralityBonus = (dependentsOf.get(c.id)?.length ?? 0) * 8;
  const illusionBonus = post.pIllusion * 25;
  const reviewPriority = Math.round(
    clamp(
      (1 - effectivePKnow) * 65 +
        (1 - predictedRetentionNow) * 20 +
        prereqCentralityBonus +
        illusionBonus,
      0,
      100
    )
  );

  return {
    conceptId: c.id,
    canonicalKey: c.canonicalKey,
    title: c.title,
    pKnow: Number(effectivePKnow.toFixed(3)),
    pIllusion: Number(post.pIllusion.toFixed(3)),
    predictedRetentionNow: Number(predictedRetentionNow.toFixed(3)),
    nearTransferScore: post.nearTransferScore,
    farTransferScore: post.farTransferScore,
    prerequisiteRisk: Number(maxPrereqRisk.toFixed(3)),
    rootCausePrerequisiteIds: rootCauseIds,
    reviewPriority,
    diagnosisTag,
    evidenceCount: post.evidenceCount,
  };
}

export const graphBayesianV2Engine: LearnerModelEngine = {
  id: "graph-bayesian-v2",
  name: "Graph-Bayesian Longitudinal Model (v2)",
  version: "2.0.0",
  description:
    "BKT + FSRS forgetting + bidirectional prerequisite graph propagation + illusion & transfer diagnostics.",

  estimate(input: LearnerModelInput): LongitudinalLearnerSnapshot {
    const { posteriors, prereqsOf, dependentsOf, confusablesOf, conceptMap } = traceConceptGraph(input);

    // Pass 2 (Downstream Readiness & Root-Cause Attribution)
    const blockingMap = new Map<string, Set<string>>();
    const estimates: ConceptBeliefEstimate[] = input.concepts.map((c) =>
      buildConceptEstimate(
        c,
        posteriors.get(c.id)!,
        prereqsOf.get(c.id) ?? [],
        posteriors,
        dependentsOf,
        confusablesOf,
        conceptMap,
        blockingMap,
        input.nowMs
      )
    );

    const missingPrerequisites: MissingPrerequisiteAlert[] = Array.from(
      blockingMap.entries()
    )
      .map(([prereqId, blockedIds]) => {
        const preEst = estimates.find((e) => e.conceptId === prereqId);
        const ids = Array.from(blockedIds);
        const pKnow = preEst?.pKnow ?? 0.25;
        return {
          prerequisiteConceptId: prereqId,
          prerequisiteTitle: conceptMap.get(prereqId)?.title ?? prereqId,
          pKnow,
          blockingConceptIds: ids,
          blockingTitles: ids.map((id) => conceptMap.get(id)?.title ?? id),
          severityScore: Number(((1 - pKnow) * ids.length).toFixed(2)),
        };
      })
      .sort((a, b) => b.severityScore - a.severityScore);

    const recurringErrors = aggregateRecurringErrors(input.misconceptions);
    const illusionConcepts = estimates
      .filter((e) => e.diagnosisTag === "illusion_of_competence")
      .sort((a, b) => b.pIllusion - a.pIllusion);
    const reviewQueue = [...estimates]
      .sort((a, b) => b.reviewPriority - a.reviewPriority)
      .slice(0, 15);

    const transferValues = estimates
      .map((e) => e.farTransferScore ?? e.nearTransferScore)
      .filter((v): v is number => v !== null);
    const avgTransferCompetence =
      transferValues.length > 0
        ? Number(
            (
              transferValues.reduce((s, v) => s + v, 0) / transferValues.length
            ).toFixed(3)
          )
        : null;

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
      missingPrerequisites,
      illusionConcepts,
      recurringErrors,
      reviewQueue,
      summary: {
        totalConcepts: estimates.length,
        masteredCount: estimates.filter((e) => e.diagnosisTag === "mastered").length,
        illusionCount: illusionConcepts.length,
        prerequisiteBlockedCount: estimates.filter(
          (e) => e.diagnosisTag === "prerequisite_blocked"
        ).length,
        weakTransferCount: estimates.filter(
          (e) => e.diagnosisTag === "weak_transfer"
        ).length,
        avgPKnow,
        avgTransferCompetence,
      },
    };
  },

  predictNextOutcome(input, targetConceptId, nowMs) {
    return predictFromKnowledge(this, input, targetConceptId, nowMs, (pKnow) => {
      const pCorrect = pKnow * (1 - BKT_SLIP) + (1 - pKnow) * BKT_GUESS;
      return clamp(Number(pCorrect.toFixed(4)), 0.04, 0.96);
    });
  },
};
