import crypto from "node:crypto";
import {
  sovereigntyExporterRegistry,
  type LearnerConceptNode,
  type LearnerEventRecord,
  type LearnerGraphEdge,
  type LearnerModelInput,
} from "@/core";
import { getDb, schema } from "@/db";
import {
  ensureBuiltinLearnerEnginesRegistered,
  getLearnerModelEngine,
  listLearnerModelEngines,
} from "./engines";

const DAY_MS = 86_400_000;
const RESEARCH_EXPORTER_ID = "learner-model-research-replay";

export interface EngineBenchmarkMetrics {
  engineId: string;
  engineVersion: string;
  predictionsCount: number;
  aucRoc: number;
  brierScore: number;
  ece: number;
  prereqRootCauseRecall: number;
}

export interface BenchmarkComparisonReport {
  seed: number;
  cohortSize: number;
  totalEventsEvaluated: number;
  results: EngineBenchmarkMetrics[];
}

function hashAnon(salt: string, value: string | null | undefined): string | null {
  if (!value) return null;
  return crypto
    .createHash("sha256")
    .update(`${salt}:${value}`)
    .digest("hex")
    .slice(0, 16);
}

/**
 * Exports an anonymized NDJSON event stream (zero PII, zero raw text)
 * preserving timestamps, graph topology, confidence, outcomes, and error
 * categories for offline BKT / IRT / DKT research benchmarks.
 */
export function exportAnonymizedEventStream(salt = "pagewise-research-v1"): {
  eventsJsonl: string;
  topologyJson: string;
  eventCount: number;
} {
  const db = getDb();
  const events = db.select().from(schema.learningEvidenceEvents).all();
  const edges = db.select().from(schema.conceptEdges).all();

  const anonEvents = events.map((ev) => ({
    eventHash: hashAnon(salt, ev.id),
    conceptHash: hashAnon(salt, ev.conceptId),
    docHash: hashAnon(salt, ev.documentId),
    courseHash: hashAnon(salt, ev.courseId),
    eventType: ev.eventType,
    assisted: ev.assisted === 1,
    confidenceLevel: ev.confidenceLevel,
    outcomeScore: ev.outcomeScore,
    delayHoursSincePrev: ev.delayHoursSincePrev,
    transferScope: ev.transferScope,
    responseMs: ev.responseMs,
    createdAt: ev.createdAt,
  }));

  const anonEdges = edges.map((e) => ({
    sourceHash: hashAnon(salt, e.sourceConceptId),
    targetHash: hashAnon(salt, e.targetConceptId),
    relationType: e.relationType,
    weight: e.weight,
  }));

  const eventsJsonl = anonEvents.map((e) => JSON.stringify(e)).join("\n");
  return {
    eventsJsonl: eventsJsonl ? `${eventsJsonl}\n` : "",
    topologyJson: JSON.stringify({ edges: anonEdges }, null, 2),
    eventCount: anonEvents.length,
  };
}

export function ensureLearnerResearchExporterRegistered(): void {
  if (sovereigntyExporterRegistry.has(RESEARCH_EXPORTER_ID)) return;
  sovereigntyExporterRegistry.register({
    id: RESEARCH_EXPORTER_ID,
    description:
      "Longitudinal Learner Model Research Replay: anonymized NDJSON event stream and prerequisite graph topology.",
    order: 30,
    exportFiles() {
      const exported = exportAnonymizedEventStream();
      return [
        { relPath: "anonymized-events.jsonl", content: exported.eventsJsonl },
        { relPath: "graph-topology.json", content: exported.topologyJson },
      ];
    },
  });
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface SyntheticCase {
  concepts: LearnerConceptNode[];
  edges: LearnerGraphEdge[];
  events: LearnerEventRecord[];
  hiddenWeakPrereqId: string;
}

/**
 * Generates deterministic synthetic longitudinal learner trajectories covering:
 * (1) hidden prerequisite gaps blocking downstream mastery,
 * (2) illusion of competence (high JOL confidence + failing recall),
 * (3) mastered chains where strong prerequisites enable downstream transfer.
 */
export function generateSyntheticLearnerCohort(seed = 42): SyntheticCase[] {
  const rand = mulberry32(seed);
  const cases: SyntheticCase[] = [];
  const baseTime = 1_700_000_000_000;

  for (let i = 0; i < 6; i += 1) {
    const preWeak = `syn_${i}_pre_weak`;
    const preStrong = `syn_${i}_pre_strong`;
    const depBlocked = `syn_${i}_dep_blocked`;
    const depReady = `syn_${i}_dep_ready`;

    const concepts: LearnerConceptNode[] = [
      preWeak,
      preStrong,
      depBlocked,
      depReady,
    ].map((id) => ({
      id,
      canonicalKey: id,
      title: id,
      documentId: `doc_${i}`,
      courseId: `course_${i}`,
      stabilityDays: 2,
      difficulty: 5,
      masteryTier: "practicing",
      lastUnassistedAt: null,
      nextReviewAt: null,
      activeMisconceptionsCount: 0,
      errorCategories: [],
    }));

    const edges: LearnerGraphEdge[] = [
      {
        sourceConceptId: preWeak,
        targetConceptId: depBlocked,
        relationType: "prerequisite",
        weight: 1.2,
      },
      {
        sourceConceptId: preStrong,
        targetConceptId: depReady,
        relationType: "prerequisite",
        weight: 1.2,
      },
    ];

    const events: LearnerEventRecord[] = [];
    let t = baseTime + i * 30 * DAY_MS;
    const pushEv = (
      conceptId: string,
      pTrue: number,
      conf: 1 | 2 | 3,
      dayStep: number
    ) => {
      t += dayStep * DAY_MS;
      const passed = rand() < pTrue;
      events.push({
        id: `ev_${i}_${events.length}`,
        conceptId,
        eventType: "quiz_item",
        assisted: false,
        confidenceLevel: conf,
        outcomeScore: passed ? 0.92 : 0.15,
        delayHoursSincePrev: dayStep * 24,
        transferScope: "near",
        createdAt: t,
      });
    };

    // Weak prerequisite fails early; strong prerequisite succeeds early
    pushEv(preWeak, 0.12, 3, 1);
    pushEv(preWeak, 0.15, 3, 2);
    pushEv(preStrong, 0.92, 3, 1);
    pushEv(preStrong, 0.94, 3, 3);

    // Downstream concepts: depBlocked struggles due to weak prereq; depReady succeeds
    pushEv(depBlocked, 0.18, 2, 1);
    pushEv(depBlocked, 0.22, 2, 2);
    pushEv(depReady, 0.88, 2, 1);
    pushEv(depReady, 0.92, 3, 4);

    // Delayed recall probe on preWeak and depBlocked
    pushEv(depBlocked, 0.2, 2, 5);
    pushEv(depReady, 0.9, 3, 6);

    cases.push({
      concepts,
      edges,
      events,
      hiddenWeakPrereqId: preWeak,
    });
  }

  return cases;
}

export function computeAucRoc(
  pairs: Array<{ prob: number; label: 0 | 1 }>
): number {
  const positives = pairs.filter((p) => p.label === 1);
  const negatives = pairs.filter((p) => p.label === 0);
  if (positives.length === 0 || negatives.length === 0) return 0.5;

  let wins = 0;
  for (const pos of positives) {
    for (const neg of negatives) {
      if (pos.prob > neg.prob) wins += 1;
      else if (pos.prob === neg.prob) wins += 0.5;
    }
  }
  return Number((wins / (positives.length * negatives.length)).toFixed(4));
}

export function computeEce(
  pairs: Array<{ prob: number; label: 0 | 1 }>,
  bins = 10
): number {
  if (pairs.length === 0) return 0;
  let ece = 0;
  for (let b = 0; b < bins; b += 1) {
    const lo = b / bins;
    const hi = (b + 1) / bins;
    const bucket = pairs.filter(
      (p) => p.prob >= lo && (b === bins - 1 ? p.prob <= hi : p.prob < hi)
    );
    if (bucket.length === 0) continue;
    const avgProb = bucket.reduce((s, p) => s + p.prob, 0) / bucket.length;
    const avgAcc = bucket.reduce((s, p) => s + p.label, 0) / bucket.length;
    ece += (bucket.length / pairs.length) * Math.abs(avgProb - avgAcc);
  }
  return Number(ece.toFixed(4));
}

/**
 * Replays synthetic longitudinal student trajectories chronologically across
 * registered Learner Model engines and computes AUC-ROC, Brier Score, ECE,
 * and Prerequisite Root-Cause Detection Recall.
 */
export function benchmarkLearnerEngines(
  engineIds?: string[],
  seed = 42
): BenchmarkComparisonReport {
  ensureBuiltinLearnerEnginesRegistered();
  const ids =
    engineIds && engineIds.length > 0
      ? engineIds
      : listLearnerModelEngines().map((e) => e.id);
  const cohort = generateSyntheticLearnerCohort(seed);
  const totalEvents = cohort.reduce((s, c) => s + c.events.length, 0);

  const results: EngineBenchmarkMetrics[] = ids.map((id) => {
    const engine = getLearnerModelEngine(id);
    const pairs: Array<{ prob: number; label: 0 | 1 }> = [];
    let brierSum = 0;
    let prereqHits = 0;

    for (const student of cohort) {
      const history: LearnerEventRecord[] = [];
      for (const ev of student.events) {
        const input: LearnerModelInput = {
          concepts: student.concepts,
          edges: student.edges,
          events: history,
          misconceptions: [],
          nowMs: ev.createdAt,
        };
        const prob = engine.predictNextOutcome(input, ev.conceptId, ev.createdAt);
        const label: 0 | 1 = (ev.outcomeScore ?? 0) >= 0.7 ? 1 : 0;
        pairs.push({ prob, label });
        brierSum += (prob - label) ** 2;
        history.push(ev);
      }

      const finalSnap = engine.estimate({
        concepts: student.concepts,
        edges: student.edges,
        events: history,
        misconceptions: [],
        nowMs: student.events[student.events.length - 1].createdAt + DAY_MS,
      });
      if (
        finalSnap.missingPrerequisites.some(
          (mp) => mp.prerequisiteConceptId === student.hiddenWeakPrereqId
        )
      ) {
        prereqHits += 1;
      }
    }

    return {
      engineId: engine.id,
      engineVersion: engine.version,
      predictionsCount: pairs.length,
      aucRoc: computeAucRoc(pairs),
      brierScore:
        pairs.length > 0 ? Number((brierSum / pairs.length).toFixed(4)) : 0,
      ece: computeEce(pairs),
      prereqRootCauseRecall: Number((prereqHits / cohort.length).toFixed(3)),
    };
  });

  return {
    seed,
    cohortSize: cohort.length,
    totalEventsEvaluated: totalEvents,
    results,
  };
}
