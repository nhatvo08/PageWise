import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { computeCalibrationMetrics } from "@/lib/learning/calibration";
import { createId } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import { serializeHigherOrderRow } from "./bloom-service";
import {
  createExperimentSchema,
  type BloomLadderStageStat,
  type CreateExperimentInput,
  type EfficacyLabOverview,
  type ExperimentArmMetrics,
  type ExperimentEvaluationItem,
  type ExperimentMetricTarget,
  type ExperimentStatus,
  type MethodAttributionRow,
} from "./schemas";

const BLOOM_STAGE_META: Array<{ stageNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7; key: string }> = [
  { stageNumber: 1, key: "access" },
  { stageNumber: 2, key: "understand" },
  { stageNumber: 3, key: "remember" },
  { stageNumber: 4, key: "apply" },
  { stageNumber: 5, key: "analyze" },
  { stageNumber: 6, key: "evaluate" },
  { stageNumber: 7, key: "create" },
];

export function inferMethodTagFromEvent(ev: {
  methodTag: string | null;
  eventType: string;
}): string {
  if (ev.methodTag) return ev.methodTag;
  if (ev.eventType === "flashcard_review") return "fsrs_qa";
  if (ev.eventType === "quiz_item") return "quiz_mcq";
  if (ev.eventType === "feynman") return "feynman";
  if (ev.eventType === "transfer_probe") return "transfer";
  if (ev.eventType === "micro_retrieval") return "retrieval_first";
  if (ev.eventType === "diagnostic_repair") return "socratic";
  return ev.eventType;
}

export function inferBloomStageFromEvent(ev: {
  bloomStage: number | null;
  methodTag: string | null;
  eventType: string;
}): 1 | 2 | 3 | 4 | 5 | 6 | 7 {
  if (ev.bloomStage && ev.bloomStage >= 1 && ev.bloomStage <= 7) {
    return ev.bloomStage as 1 | 2 | 3 | 4 | 5 | 6 | 7;
  }
  const tag = inferMethodTagFromEvent(ev);
  if (tag === "create") return 7;
  if (tag === "evaluate") return 6;
  if (tag === "analyze") return 5;
  if (tag === "transfer") return 4;
  if (tag === "fsrs_qa" || tag === "cloze" || tag === "occlusion") return 3;
  if (tag === "feynman" || tag === "quiz_mcq" || tag === "quiz_open" || tag === "socratic") {
    return 2;
  }
  return 1;
}

/**
 * Deterministic 50/50 concept arm assignment for N-of-1 Self-Experiments.
 * Stable across sessions for the same `(experimentId, seed, conceptId)`.
 */
export function assignConceptToExperimentArm(
  experimentId: string,
  seed: number,
  conceptId: string
): "A" | "B" {
  const key = `${experimentId}:${seed}:${conceptId}`;
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 2 === 0 ? "A" : "B";
}

export function computeMethodEfficacyAnalytics(opts?: {
  documentId?: string;
  courseId?: string;
}): {
  bloomLadder: BloomLadderStageStat[];
  methodAttribution: MethodAttributionRow[];
} {
  const db = getDb();
  let events = db.select().from(schema.learningEvidenceEvents).all();
  if (opts?.documentId) {
    events = events.filter((e) => e.documentId === opts.documentId);
  }
  if (opts?.courseId) {
    events = events.filter((e) => e.courseId === opts.courseId);
  }

  const unassisted = events.filter(
    (e) => e.assisted === 0 && e.outcomeScore !== null && Number.isFinite(e.outcomeScore)
  );

  // 1. 7-Stage Bloom Ladder Coverage
  const byStage = new Map<number, { count: number; sum: number }>();
  for (const ev of unassisted) {
    const stage = inferBloomStageFromEvent(ev);
    const cur = byStage.get(stage) ?? { count: 0, sum: 0 };
    cur.count += 1;
    cur.sum += ev.outcomeScore ?? 0;
    byStage.set(stage, cur);
  }
  // Stage 1 (Access) counts documents read / chunks touched even without quiz
  const docCount = db.select({ id: schema.documents.id }).from(schema.documents).all().length;
  const bloomLadder: BloomLadderStageStat[] = BLOOM_STAGE_META.map((m) => {
    const stat = byStage.get(m.stageNumber);
    if (m.stageNumber === 1) {
      return {
        stageNumber: 1,
        key: m.key,
        evidenceCount: (stat?.count ?? 0) + docCount,
        avgScore: stat && stat.count > 0 ? Number((stat.sum / stat.count).toFixed(3)) : null,
      };
    }
    return {
      stageNumber: m.stageNumber,
      key: m.key,
      evidenceCount: stat?.count ?? 0,
      avgScore: stat && stat.count > 0 ? Number((stat.sum / stat.count).toFixed(3)) : null,
    };
  });

  // 2. Method Attribution & Lift vs Overall Baseline
  const overallMean =
    unassisted.length > 0
      ? unassisted.reduce((s, e) => s + (e.outcomeScore ?? 0), 0) / unassisted.length
      : 0;

  const byMethod = new Map<string, typeof unassisted>();
  for (const ev of unassisted) {
    const tag = inferMethodTagFromEvent(ev);
    const list = byMethod.get(tag) ?? [];
    list.push(ev);
    byMethod.set(tag, list);
  }

  const methodAttribution: MethodAttributionRow[] = Array.from(byMethod.entries())
    .map(([methodTag, list]) => {
      const avgOutcome =
        list.reduce((s, e) => s + (e.outcomeScore ?? 0), 0) / list.length;
      const delayed = list.filter((e) => (e.delayHoursSincePrev ?? 0) >= 168);
      const delayedRetention7d =
        delayed.length > 0
          ? Number(
              (
                delayed.filter((e) => (e.outcomeScore ?? 0) >= 0.7).length /
                delayed.length
              ).toFixed(3)
            )
          : null;
      const far = list.filter((e) => e.transferScope === "far");
      const farTransferMean =
        far.length > 0
          ? Number(
              (far.reduce((s, e) => s + (e.outcomeScore ?? 0), 0) / far.length).toFixed(3)
            )
          : null;
      const cal = computeCalibrationMetrics(
        list
          .filter((e) => e.confidenceLevel !== null)
          .map((e) => ({
            confidenceLevel: e.confidenceLevel!,
            outcomeScore: e.outcomeScore!,
          }))
      );

      return {
        methodTag,
        sampleCount: list.length,
        avgOutcome: Number(avgOutcome.toFixed(3)),
        delayedRetention7d,
        delayedSampleCount: delayed.length,
        farTransferMean,
        calibrationKappa: cal.kappa,
        liftVsBaseline: Number((avgOutcome - overallMean).toFixed(3)),
        lowSampleWarning: list.length < 5,
      };
    })
    .sort((a, b) => b.sampleCount - a.sampleCount);

  return { bloomLadder, methodAttribution };
}

export function createLearningExperiment(
  raw: CreateExperimentInput,
  nowMs = Date.now()
): ExperimentEvaluationItem {
  const input = createExperimentSchema.parse(raw);
  const db = getDb();
  const id = createId("exp");

  db.insert(schema.learningExperiments)
    .values({
      id,
      title: input.title,
      hypothesis: input.hypothesis,
      scopeType: input.scopeType,
      scopeId: input.scopeId ?? null,
      methodA: input.methodA,
      methodB: input.methodB,
      metricTarget: input.metricTarget,
      status: "running",
      assignmentSeed: input.assignmentSeed,
      startedAt: nowMs,
      endedAt: null,
      createdAt: nowMs,
      updatedAt: nowMs,
    })
    .run();

  return evaluateExperimentById(id);
}

export function updateExperimentStatus(
  id: string,
  status: ExperimentStatus
): ExperimentEvaluationItem {
  const db = getDb();
  const row = db
    .select()
    .from(schema.learningExperiments)
    .where(eq(schema.learningExperiments.id, id))
    .get();
  if (!row) throw new ApiError(404, "Learning experiment not found");

  const now = Date.now();
  db.update(schema.learningExperiments)
    .set({
      status,
      endedAt: status === "completed" ? now : null,
      updatedAt: now,
    })
    .where(eq(schema.learningExperiments.id, id))
    .run();

  return evaluateExperimentById(id);
}

function summarizeArm(
  method: string,
  assignedConceptCount: number,
  events: Array<typeof schema.learningEvidenceEvents.$inferSelect>
): ExperimentArmMetrics {
  const valid = events.filter(
    (e) => e.assisted === 0 && e.outcomeScore !== null && Number.isFinite(e.outcomeScore)
  );
  const avgOutcome =
    valid.length > 0
      ? Number(
          (valid.reduce((s, e) => s + (e.outcomeScore ?? 0), 0) / valid.length).toFixed(3)
        )
      : null;
  const delayed = valid.filter((e) => (e.delayHoursSincePrev ?? 0) >= 168);
  const delayedRetention7d =
    delayed.length > 0
      ? Number(
          (
            delayed.filter((e) => (e.outcomeScore ?? 0) >= 0.7).length /
            delayed.length
          ).toFixed(3)
        )
      : null;
  const cal = computeCalibrationMetrics(
    valid
      .filter((e) => e.confidenceLevel !== null)
      .map((e) => ({
        confidenceLevel: e.confidenceLevel!,
        outcomeScore: e.outcomeScore!,
      }))
  );
  return {
    method,
    assignedConceptCount,
    sampleCount: valid.length,
    avgOutcome,
    delayedRetention7d,
    calibrationKappa: cal.kappa,
  };
}

export function evaluateExperimentById(id: string): ExperimentEvaluationItem {
  const db = getDb();
  const exp = db
    .select()
    .from(schema.learningExperiments)
    .where(eq(schema.learningExperiments.id, id))
    .get();
  if (!exp) throw new ApiError(404, "Learning experiment not found");

  let concepts = db.select({ id: schema.concepts.id, documentId: schema.concepts.documentId, courseId: schema.concepts.courseId }).from(schema.concepts).all();
  if (exp.scopeType === "document" && exp.scopeId) {
    concepts = concepts.filter((c) => c.documentId === exp.scopeId);
  } else if (exp.scopeType === "course" && exp.scopeId) {
    concepts = concepts.filter((c) => c.courseId === exp.scopeId);
  }

  let armACount = 0;
  let armBCount = 0;
  const armMap = new Map<string, "A" | "B">();
  for (const c of concepts) {
    const arm = assignConceptToExperimentArm(exp.id, exp.assignmentSeed, c.id);
    armMap.set(c.id, arm);
    if (arm === "A") armACount += 1;
    else armBCount += 1;
  }

  let events = db.select().from(schema.learningEvidenceEvents).all();
  if (exp.scopeType === "document" && exp.scopeId) {
    events = events.filter((e) => e.documentId === exp.scopeId);
  } else if (exp.scopeType === "course" && exp.scopeId) {
    events = events.filter((e) => e.courseId === exp.scopeId);
  }

  const armAEvents = events.filter((e) => {
    const tag = inferMethodTagFromEvent(e);
    if (tag === exp.methodA) return true;
    return e.conceptId ? armMap.get(e.conceptId) === "A" && tag === exp.methodA : false;
  });
  const armBEvents = events.filter((e) => {
    const tag = inferMethodTagFromEvent(e);
    if (tag === exp.methodB) return true;
    return e.conceptId ? armMap.get(e.conceptId) === "B" && tag === exp.methodB : false;
  });

  const armA = summarizeArm(exp.methodA, armACount, armAEvents);
  const armB = summarizeArm(exp.methodB, armBCount, armBEvents);

  let winner: ExperimentEvaluationItem["winner"] = "insufficient";
  let deltaOutcome: number | null = null;
  if (armA.avgOutcome !== null && armB.avgOutcome !== null) {
    deltaOutcome = Number((armA.avgOutcome - armB.avgOutcome).toFixed(3));
    if (armA.sampleCount >= 3 && armB.sampleCount >= 3) {
      if (deltaOutcome >= 0.05) winner = "methodA";
      else if (deltaOutcome <= -0.05) winner = "methodB";
      else winner = "tie";
    }
  }

  return {
    id: exp.id,
    title: exp.title,
    hypothesis: exp.hypothesis,
    scopeType: exp.scopeType as ExperimentEvaluationItem["scopeType"],
    scopeId: exp.scopeId,
    methodA: exp.methodA,
    methodB: exp.methodB,
    metricTarget: exp.metricTarget as ExperimentMetricTarget,
    status: exp.status as ExperimentStatus,
    assignmentSeed: exp.assignmentSeed,
    startedAt: exp.startedAt,
    endedAt: exp.endedAt,
    armA,
    armB,
    winner,
    deltaOutcome,
  };
}

export function getEfficacyLabOverview(opts?: {
  documentId?: string;
  courseId?: string;
}): EfficacyLabOverview {
  const db = getDb();
  const { bloomLadder, methodAttribution } = computeMethodEfficacyAnalytics(opts);

  const expRows = db
    .select({ id: schema.learningExperiments.id })
    .from(schema.learningExperiments)
    .orderBy(desc(schema.learningExperiments.updatedAt))
    .limit(12)
    .all();
  const experiments = expRows.map((r) => evaluateExperimentById(r.id));

  const recentSubmissions = db
    .select()
    .from(schema.higherOrderSubmissions)
    .orderBy(desc(schema.higherOrderSubmissions.createdAt))
    .limit(15)
    .all()
    .map(serializeHigherOrderRow);

  const selectableConcepts = db
    .select({
      id: schema.concepts.id,
      title: schema.concepts.title,
      documentId: schema.concepts.documentId,
      courseId: schema.concepts.courseId,
      masteryTier: schema.concepts.masteryTier,
    })
    .from(schema.concepts)
    .orderBy(desc(schema.concepts.updatedAt))
    .limit(60)
    .all();

  return {
    bloomLadder,
    methodAttribution,
    experiments,
    recentSubmissions,
    selectableConcepts,
  };
}
