import { and, eq, inArray } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId } from "@/lib/utils";
import { parseLearningMode } from "@/lib/learning/retention";
import {
  resolveUnitScaffoldContext,
  type ScaffoldConfusablePair,
  type ScaffoldMisconceptionLite,
  type UnitScaffoldResolution,
} from "@/lib/learning/scaffold";
import { ApiError } from "@/shared/api/route-handler";
import { computeNextConceptState } from "./learner-model";
import { ensureTocFallbackConcepts } from "./extraction-service";
import {
  recordEvidenceSchema,
  recordMisconceptionSchema,
  type ConceptItem,
  type MasteryTier,
  type MisconceptionStatus,
  type RecordEvidenceInput,
  type RecordMisconceptionInput,
} from "./schemas";
import { serializeConceptRow } from "./graph-service";

function resolveEffectiveLearningMode(
  documentId: string,
  courseId?: string | null,
  explicit?: "deep_mastery" | "exam_cram"
): "deep_mastery" | "exam_cram" {
  if (explicit) return explicit;
  const db = getDb();
  const doc = db
    .select({ learningMode: schema.documents.learningMode })
    .from(schema.documents)
    .where(eq(schema.documents.id, documentId))
    .get();
  const fromDoc = parseLearningMode(doc?.learningMode);
  if (fromDoc) return fromDoc;

  if (courseId) {
    const course = db
      .select({ learningMode: schema.courses.learningMode })
      .from(schema.courses)
      .where(eq(schema.courses.id, courseId))
      .get();
    const fromCourse = parseLearningMode(course?.learningMode);
    if (fromCourse) return fromCourse;
  }
  const setting = db
    .select({ value: schema.appSettings.value })
    .from(schema.appSettings)
    .where(eq(schema.appSettings.key, "defaultLearningMode"))
    .get();
  return parseLearningMode(setting?.value) ?? "deep_mastery";
}

export function recordLearningEvidence(
  raw: RecordEvidenceInput,
  nowMs = Date.now()
): { eventId: string; concept: ConceptItem | null } {
  const parsed = recordEvidenceSchema.parse(raw);
  const db = getDb();
  const sqlite = getSqlite();

  const doc = db
    .select({ id: schema.documents.id, title: schema.documents.title })
    .from(schema.documents)
    .where(eq(schema.documents.id, parsed.documentId))
    .get();
  if (!doc) throw new ApiError(404, "Document not found");

  const learningMode = resolveEffectiveLearningMode(
    parsed.documentId,
    parsed.courseId,
    parsed.learningMode
  );
  const eventId = createId("evi");
  let updatedConcept: ConceptItem | null = null;

  const tx = sqlite.transaction(() => {
    const conceptRow = parsed.conceptId
      ? db
          .select()
          .from(schema.concepts)
          .where(eq(schema.concepts.id, parsed.conceptId))
          .get()
      : undefined;

    const computedDelayHours =
      parsed.delayHoursSincePrev !== undefined && parsed.delayHoursSincePrev !== null
        ? parsed.delayHoursSincePrev
        : conceptRow?.lastUnassistedAt
          ? Math.max(0, (nowMs - conceptRow.lastUnassistedAt) / 3_600_000)
          : null;

    db.insert(schema.learningEvidenceEvents)
      .values({
        id: eventId,
        conceptId: conceptRow?.id ?? null,
        documentId: parsed.documentId,
        courseId: parsed.courseId ?? conceptRow?.courseId ?? null,
        sessionId: parsed.sessionId ?? null,
        eventType: parsed.eventType,
        assisted: parsed.assisted || parsed.eventType === "escape_hatch" ? 1 : 0,
        confidenceLevel: parsed.confidenceLevel ?? null,
        outcomeScore: parsed.outcomeScore ?? null,
        delayHoursSincePrev: computedDelayHours,
        responseMs: parsed.responseMs ?? null,
        learningModeSnapshot: learningMode,
        metadataJson: JSON.stringify(parsed.metadata ?? {}),
        createdAt: nowMs,
      })
      .run();

    if (!conceptRow) return;

    const activeMiscCount = db
      .select({ id: schema.misconceptions.id })
      .from(schema.misconceptions)
      .where(
        and(
          eq(schema.misconceptions.conceptId, conceptRow.id),
          eq(schema.misconceptions.status, "active")
        )
      )
      .all().length;

    const nextState = computeNextConceptState(
      {
        stabilityDays: conceptRow.stabilityDays,
        difficulty: conceptRow.difficulty,
        retrievabilityCache: conceptRow.retrievabilityCache,
        nextReviewAt: conceptRow.nextReviewAt ?? null,
        lastUnassistedAt: conceptRow.lastUnassistedAt ?? null,
        masteryTier: (conceptRow.masteryTier || "unseen") as MasteryTier,
        scaffoldLevel: conceptRow.scaffoldLevel,
        unassistedStreak: conceptRow.unassistedStreak,
        transferPassedCount: conceptRow.transferPassedCount,
        verifiedAt: conceptRow.verifiedAt ?? null,
        calibrationSamples: conceptRow.calibrationSamples,
        brierScoreEma: conceptRow.brierScoreEma ?? null,
        overconfidenceBias: conceptRow.overconfidenceBias,
      },
      {
        eventType: parsed.eventType,
        assisted: parsed.assisted,
        confidenceLevel: parsed.confidenceLevel ?? null,
        outcomeScore: parsed.outcomeScore ?? null,
        delayHoursSincePrev: computedDelayHours,
        learningMode,
      },
      activeMiscCount,
      nowMs
    );

    db.update(schema.concepts)
      .set({
        stabilityDays: nextState.stabilityDays,
        difficulty: nextState.difficulty,
        retrievabilityCache: nextState.retrievabilityCache,
        nextReviewAt: nextState.nextReviewAt,
        lastUnassistedAt: nextState.lastUnassistedAt,
        masteryTier: nextState.masteryTier,
        scaffoldLevel: nextState.scaffoldLevel,
        unassistedStreak: nextState.unassistedStreak,
        transferPassedCount: nextState.transferPassedCount,
        verifiedAt: nextState.verifiedAt,
        calibrationSamples: nextState.calibrationSamples,
        brierScoreEma: nextState.brierScoreEma,
        overconfidenceBias: nextState.overconfidenceBias,
        updatedAt: nowMs,
      })
      .where(eq(schema.concepts.id, conceptRow.id))
      .run();

    const refreshed = db
      .select()
      .from(schema.concepts)
      .where(eq(schema.concepts.id, conceptRow.id))
      .get()!;
    updatedConcept = serializeConceptRow(refreshed, {
      documentTitle: doc.title,
      activeMisconceptionsCount: activeMiscCount,
    });
  });

  tx();
  return { eventId, concept: updatedConcept };
}

export function recordMisconception(
  raw: RecordMisconceptionInput,
  nowMs = Date.now()
): { id: string } {
  const parsed = recordMisconceptionSchema.parse(raw);
  const db = getDb();
  const sqlite = getSqlite();

  const concept = db
    .select()
    .from(schema.concepts)
    .where(eq(schema.concepts.id, parsed.conceptId))
    .get();
  if (!concept) throw new ApiError(404, "Concept not found");

  const normalizedSummary = parsed.patternSummary.trim().toLowerCase();
  const existing = db
    .select()
    .from(schema.misconceptions)
    .where(
      and(
        eq(schema.misconceptions.conceptId, parsed.conceptId),
        eq(schema.misconceptions.status, "active")
      )
    )
    .all()
    .find((m) => m.patternSummary.trim().toLowerCase() === normalizedSummary);

  let id = existing?.id ?? createId("misc");

  const tx = sqlite.transaction(() => {
    if (existing) {
      db.update(schema.misconceptions)
        .set({
          occurrences: existing.occurrences + 1,
          learnerBelief: parsed.learnerBelief || existing.learnerBelief,
          correctModel: parsed.correctModel || existing.correctModel,
          severity: parsed.severity,
          lastSeenAt: nowMs,
        })
        .where(eq(schema.misconceptions.id, existing.id))
        .run();
      id = existing.id;
    } else {
      db.insert(schema.misconceptions)
        .values({
          id,
          conceptId: parsed.conceptId,
          documentId: parsed.documentId,
          patternSummary: parsed.patternSummary.trim(),
          learnerBelief: parsed.learnerBelief.trim(),
          correctModel: parsed.correctModel.trim(),
          sourceType: parsed.sourceType,
          sourceRefId: parsed.sourceRefId ?? null,
          severity: parsed.severity,
          status: "active",
          occurrences: 1,
          lastSeenAt: nowMs,
          createdAt: nowMs,
        })
        .run();
    }

    // Active misconception immediately marks concept fragile & raises scaffold support
    db.update(schema.concepts)
      .set({
        masteryTier: "fragile",
        scaffoldLevel: Math.min(4, Math.max(2, concept.scaffoldLevel + 1)),
        updatedAt: nowMs,
      })
      .where(eq(schema.concepts.id, concept.id))
      .run();
  });

  tx();
  return { id };
}

export function updateMisconceptionStatus(
  misconceptionId: string,
  status: MisconceptionStatus,
  nowMs = Date.now()
): { ok: true } {
  const db = getDb();
  const existing = db
    .select()
    .from(schema.misconceptions)
    .where(eq(schema.misconceptions.id, misconceptionId))
    .get();
  if (!existing) throw new ApiError(404, "Misconception not found");

  db.update(schema.misconceptions)
    .set({
      status,
      resolvedAt: status === "resolved" ? nowMs : null,
      lastSeenAt: nowMs,
    })
    .where(eq(schema.misconceptions.id, misconceptionId))
    .run();

  return { ok: true };
}

/**
 * Finds the best matching concept for `(documentId, unitIndex)` — seeding an offline
 * `toc_fallback` concept if the unit has no concepts yet so Quiz/Feynman/Chat evidence
 * always attaches to a real Learner Model node.
 */
export function resolveOrSeedUnitConcept(
  documentId: string,
  unitIndex: number | null | undefined
): string | null {
  const db = getDb();
  const safeUnit = Math.max(1, unitIndex || 1);
  let rows = db
    .select({ id: schema.concepts.id, importanceWeight: schema.concepts.importanceWeight })
    .from(schema.concepts)
    .where(
      and(
        eq(schema.concepts.documentId, documentId),
        eq(schema.concepts.unitIndex, safeUnit)
      )
    )
    .all();

  if (rows.length === 0) {
    try {
      const seeded = ensureTocFallbackConcepts(documentId, { unitIndex: safeUnit });
      if (seeded.length > 0) return seeded[0].id;
    } catch {
      return null;
    }
    rows = db
      .select({ id: schema.concepts.id, importanceWeight: schema.concepts.importanceWeight })
      .from(schema.concepts)
      .where(eq(schema.concepts.documentId, documentId))
      .all();
  }

  if (rows.length === 0) return null;
  rows.sort((a, b) => b.importanceWeight - a.importanceWeight);
  return rows[0].id;
}

export interface UnitScaffoldSnapshot {
  resolution: UnitScaffoldResolution;
  learningMode: "deep_mastery" | "exam_cram";
  unitConcepts: Array<{
    id: string;
    title: string;
    masteryTier: string;
    scaffoldLevel: number;
    calibrationSamples: number;
    overconfidenceBias: number;
  }>;
  activeMisconceptions: ScaffoldMisconceptionLite[];
  confusablePairs: ScaffoldConfusablePair[];
}

export function getUnitScaffoldSnapshot(
  documentId: string,
  unitIndex: number
): UnitScaffoldSnapshot {
  const db = getDb();
  const safeUnit = Math.max(1, unitIndex || 1);
  const learningMode = resolveEffectiveLearningMode(documentId);

  const unitConcepts = db
    .select({
      id: schema.concepts.id,
      title: schema.concepts.title,
      masteryTier: schema.concepts.masteryTier,
      scaffoldLevel: schema.concepts.scaffoldLevel,
      calibrationSamples: schema.concepts.calibrationSamples,
      overconfidenceBias: schema.concepts.overconfidenceBias,
    })
    .from(schema.concepts)
    .where(
      and(
        eq(schema.concepts.documentId, documentId),
        eq(schema.concepts.unitIndex, safeUnit)
      )
    )
    .all();

  const conceptIds = unitConcepts.map((c) => c.id);
  const conceptTitleById = new Map(unitConcepts.map((c) => [c.id, c.title]));

  const activeMiscRows =
    conceptIds.length > 0
      ? db
          .select({
            conceptId: schema.misconceptions.conceptId,
            patternSummary: schema.misconceptions.patternSummary,
            correctModel: schema.misconceptions.correctModel,
          })
          .from(schema.misconceptions)
          .where(
            and(
              inArray(schema.misconceptions.conceptId, conceptIds),
              eq(schema.misconceptions.status, "active")
            )
          )
          .all()
      : [];

  const activeMisconceptions: ScaffoldMisconceptionLite[] = activeMiscRows.map((m) => ({
    conceptTitle: conceptTitleById.get(m.conceptId) ?? "",
    patternSummary: m.patternSummary,
    correctModel: m.correctModel,
  }));

  const confusablePairs: ScaffoldConfusablePair[] = [];
  if (conceptIds.length > 0) {
    const edgeRows = db
      .select()
      .from(schema.conceptEdges)
      .where(
        and(
          inArray(schema.conceptEdges.sourceConceptId, conceptIds),
          eq(schema.conceptEdges.relationType, "confusable")
        )
      )
      .all();
    const targetIds = Array.from(new Set(edgeRows.map((e) => e.targetConceptId)));
    const targetTitles = new Map(
      targetIds.length > 0
        ? db
            .select({ id: schema.concepts.id, title: schema.concepts.title })
            .from(schema.concepts)
            .where(inArray(schema.concepts.id, targetIds))
            .all()
            .map((r) => [r.id, r.title])
        : []
    );
    for (const e of edgeRows) {
      const srcTitle = conceptTitleById.get(e.sourceConceptId);
      const dstTitle = targetTitles.get(e.targetConceptId);
      if (srcTitle && dstTitle) {
        confusablePairs.push({
          sourceTitle: srcTitle,
          targetTitle: dstTitle,
          rationale: e.rationale,
        });
      }
    }
  }

  const resolution = resolveUnitScaffoldContext({
    concepts: unitConcepts,
    activeMisconceptions,
  });

  return {
    resolution,
    learningMode,
    unitConcepts,
    activeMisconceptions,
    confusablePairs,
  };
}
