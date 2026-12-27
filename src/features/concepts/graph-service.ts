import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId } from "@/lib/utils";
import { parseLearningMode } from "@/lib/learning/retention";
import { ApiError } from "@/shared/api/route-handler";
import { computeCalibrationKappa, slugifyConcept } from "./learner-model";
import type {
  ConceptDetailResponse,
  ConceptEdgeItem,
  ConceptItem,
  ConceptMasteryOverview,
  ConceptRelationType,
  CreateConceptInput,
  EvidenceEventItem,
  EvidenceEventType,
  ExtractionSource,
  MasteryTier,
  MisconceptionItem,
  MisconceptionSourceType,
  MisconceptionStatus,
  UpdateConceptInput,
} from "./schemas";
import { createConceptSchema, updateConceptSchema } from "./schemas";

export function serializeConceptRow(
  row: typeof schema.concepts.$inferSelect,
  opts?: {
    documentTitle?: string;
    activeMisconceptionsCount?: number;
    prerequisiteGapsCount?: number;
  }
): ConceptItem {
  return {
    id: row.id,
    documentId: row.documentId,
    documentTitle: opts?.documentTitle,
    courseId: row.courseId ?? null,
    canonicalConceptId: row.canonicalConceptId ?? null,
    slug: row.slug,
    title: row.title,
    shortDefinition: row.shortDefinition,
    unitIndex: row.unitIndex,
    unitLabel: row.unitLabel,
    sourceQuote: row.sourceQuote,
    extractionSource: (row.extractionSource || "lazy_ai") as ExtractionSource,
    importanceWeight: row.importanceWeight,
    stabilityDays: row.stabilityDays,
    difficulty: row.difficulty,
    retrievabilityCache: row.retrievabilityCache,
    nextReviewAt: row.nextReviewAt ?? null,
    lastUnassistedAt: row.lastUnassistedAt ?? null,
    masteryTier: (row.masteryTier || "unseen") as MasteryTier,
    scaffoldLevel: row.scaffoldLevel,
    unassistedStreak: row.unassistedStreak,
    transferPassedCount: row.transferPassedCount,
    verifiedAt: row.verifiedAt ?? null,
    calibrationSamples: row.calibrationSamples,
    brierScoreEma: row.brierScoreEma ?? null,
    calibrationKappa: computeCalibrationKappa(row.brierScoreEma ?? null),
    overconfidenceBias: row.overconfidenceBias,
    activeMisconceptionsCount: opts?.activeMisconceptionsCount ?? 0,
    prerequisiteGapsCount: opts?.prerequisiteGapsCount ?? 0,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function createManualConcept(raw: CreateConceptInput): ConceptItem {
  const parsed = createConceptSchema.parse(raw);
  const db = getDb();
  const doc = db
    .select({ id: schema.documents.id, title: schema.documents.title, totalUnits: schema.documents.totalUnits })
    .from(schema.documents)
    .where(eq(schema.documents.id, parsed.documentId))
    .get();
  if (!doc) throw new ApiError(404, "Document not found");

  const now = Date.now();
  const id = createId("cnc");
  const slug = slugifyConcept(parsed.title) || id;
  const unitIndex = Math.min(Math.max(1, parsed.unitIndex), Math.max(1, doc.totalUnits));

  db.insert(schema.concepts)
    .values({
      id,
      documentId: parsed.documentId,
      courseId: parsed.courseId ?? null,
      slug,
      title: parsed.title,
      shortDefinition: parsed.shortDefinition.trim(),
      unitIndex,
      unitLabel: parsed.unitLabel.trim() || `#${unitIndex}`,
      sourceQuote: parsed.sourceQuote.trim(),
      extractionSource: "manual",
      importanceWeight: parsed.importanceWeight,
      createdAt: now,
      updatedAt: now,
    })
    .run();

  const created = db.select().from(schema.concepts).where(eq(schema.concepts.id, id)).get()!;
  return serializeConceptRow(created, { documentTitle: doc.title });
}

export function updateConcept(id: string, raw: UpdateConceptInput): ConceptItem {
  const parsed = updateConceptSchema.parse(raw);
  const db = getDb();
  const existing = db.select().from(schema.concepts).where(eq(schema.concepts.id, id)).get();
  if (!existing) throw new ApiError(404, "Concept not found");

  const updates: Partial<typeof schema.concepts.$inferInsert> = { updatedAt: Date.now() };
  if (parsed.title !== undefined) {
    updates.title = parsed.title;
    updates.slug = slugifyConcept(parsed.title) || existing.slug;
  }
  if (parsed.shortDefinition !== undefined) updates.shortDefinition = parsed.shortDefinition.trim();
  if (parsed.importanceWeight !== undefined) updates.importanceWeight = parsed.importanceWeight;
  if (parsed.unitIndex !== undefined) updates.unitIndex = parsed.unitIndex;
  if (parsed.unitLabel !== undefined) updates.unitLabel = parsed.unitLabel.trim();

  db.update(schema.concepts).set(updates).where(eq(schema.concepts.id, id)).run();
  const row = db.select().from(schema.concepts).where(eq(schema.concepts.id, id)).get()!;
  return serializeConceptRow(row);
}

export function deleteConcept(id: string): { ok: true } {
  const db = getDb();
  const existing = db.select({ id: schema.concepts.id }).from(schema.concepts).where(eq(schema.concepts.id, id)).get();
  if (!existing) throw new ApiError(404, "Concept not found");
  db.delete(schema.concepts).where(eq(schema.concepts.id, id)).run();
  return { ok: true };
}

/**
 * Links matching concepts across documents inside a Course under a shared canonicalConceptId.
 * Uses normalized Vietnamese/English slug matching (0 LLM tokens, fast & deterministic).
 */
export function linkCourseConcepts(courseId: string): { linkedCount: number; canonicalGroups: number } {
  const db = getDb();
  const sqlite = getSqlite();

  const links = db
    .select({ documentId: schema.courseDocuments.documentId })
    .from(schema.courseDocuments)
    .where(eq(schema.courseDocuments.courseId, courseId))
    .all();
  const docIds = links.map((l) => l.documentId);
  if (docIds.length === 0) return { linkedCount: 0, canonicalGroups: 0 };

  const rows = db
    .select()
    .from(schema.concepts)
    .where(inArray(schema.concepts.documentId, docIds))
    .all();

  const bySlug = new Map<string, Array<typeof schema.concepts.$inferSelect>>();
  for (const r of rows) {
    const key = slugifyConcept(r.title) || r.slug;
    if (!key) continue;
    const bucket = bySlug.get(key);
    if (bucket) bucket.push(r);
    else bySlug.set(key, [r]);
  }

  let linkedCount = 0;
  let canonicalGroups = 0;
  const now = Date.now();

  const tx = sqlite.transaction(() => {
    for (const group of bySlug.values()) {
      const distinctDocs = new Set(group.map((g) => g.documentId));
      if (distinctDocs.size < 2) {
        for (const item of group) {
          if (item.courseId !== courseId) {
            db.update(schema.concepts)
              .set({ courseId, updatedAt: now })
              .where(eq(schema.concepts.id, item.id))
              .run();
          }
        }
        continue;
      }
      canonicalGroups += 1;
      const existingCanonical = group.find((g) => g.canonicalConceptId)?.canonicalConceptId;
      const canonicalId = existingCanonical || createId("canon");
      for (const item of group) {
        db.update(schema.concepts)
          .set({ courseId, canonicalConceptId: canonicalId, updatedAt: now })
          .where(eq(schema.concepts.id, item.id))
          .run();
        linkedCount += 1;
      }
    }
  });
  tx();

  return { linkedCount, canonicalGroups };
}

export function getMasteryOverview(filter?: {
  documentId?: string;
  courseId?: string;
  tier?: MasteryTier;
}): ConceptMasteryOverview {
  const db = getDb();
  const docs = db
    .select({ id: schema.documents.id, title: schema.documents.title, totalUnits: schema.documents.totalUnits })
    .from(schema.documents)
    .orderBy(desc(schema.documents.lastOpenedAt))
    .all();
  const docTitleMap = new Map(docs.map((d) => [d.id, d.title]));

  const courseRows = db
    .select({ id: schema.courses.id, title: schema.courses.title, learningMode: schema.courses.learningMode })
    .from(schema.courses)
    .orderBy(desc(schema.courses.updatedAt))
    .all();

  let scopedDocIds: string[] | null = null;
  if (filter?.documentId) {
    scopedDocIds = [filter.documentId];
  } else if (filter?.courseId) {
    scopedDocIds = db
      .select({ documentId: schema.courseDocuments.documentId })
      .from(schema.courseDocuments)
      .where(eq(schema.courseDocuments.courseId, filter.courseId))
      .all()
      .map((r) => r.documentId);
  }

  const allRows =
    scopedDocIds === null
      ? db.select().from(schema.concepts).orderBy(desc(schema.concepts.updatedAt)).all()
      : scopedDocIds.length === 0
        ? []
        : db
            .select()
            .from(schema.concepts)
            .where(inArray(schema.concepts.documentId, scopedDocIds))
            .orderBy(schema.concepts.unitIndex, desc(schema.concepts.importanceWeight))
            .all();

  const conceptIds = allRows.map((r) => r.id);
  const conceptMap = new Map(allRows.map((r) => [r.id, r]));

  const activeMiscRows =
    conceptIds.length > 0
      ? db
          .select()
          .from(schema.misconceptions)
          .where(
            and(
              inArray(schema.misconceptions.conceptId, conceptIds),
              eq(schema.misconceptions.status, "active")
            )
          )
          .orderBy(desc(schema.misconceptions.lastSeenAt))
          .all()
      : [];

  const miscCountByConcept = new Map<string, number>();
  for (const m of activeMiscRows) {
    miscCountByConcept.set(m.conceptId, (miscCountByConcept.get(m.conceptId) ?? 0) + 1);
  }

  const prereqEdges =
    conceptIds.length > 0
      ? db
          .select()
          .from(schema.conceptEdges)
          .where(
            and(
              inArray(schema.conceptEdges.targetConceptId, conceptIds),
              eq(schema.conceptEdges.relationType, "prerequisite")
            )
          )
          .all()
      : [];

  const prereqGapByConcept = new Map<string, number>();
  for (const e of prereqEdges) {
    const src = conceptMap.get(e.sourceConceptId);
    if (src && (src.masteryTier === "unseen" || src.masteryTier === "fragile")) {
      prereqGapByConcept.set(e.targetConceptId, (prereqGapByConcept.get(e.targetConceptId) ?? 0) + 1);
    }
  }

  const tierCounts: Record<MasteryTier, number> = {
    unseen: 0,
    fragile: 0,
    practicing: 0,
    cram_ready: 0,
    verified: 0,
  };

  let kappaSum = 0;
  let kappaCount = 0;
  let overconfidentConceptsCount = 0;

  const serializedAll = allRows.map((row) => {
    const item = serializeConceptRow(row, {
      documentTitle: docTitleMap.get(row.documentId),
      activeMisconceptionsCount: miscCountByConcept.get(row.id) ?? 0,
      prerequisiteGapsCount: prereqGapByConcept.get(row.id) ?? 0,
    });
    tierCounts[item.masteryTier] += 1;
    if (item.calibrationKappa !== null) {
      kappaSum += item.calibrationKappa;
      kappaCount += 1;
    }
    if (item.calibrationSamples >= 5 && item.overconfidenceBias > 0.2) {
      overconfidentConceptsCount += 1;
    }
    return item;
  });

  const filteredConcepts = filter?.tier
    ? serializedAll.filter((c) => c.masteryTier === filter.tier)
    : serializedAll;

  const activeMisconceptions: MisconceptionItem[] = activeMiscRows.map((m) => ({
    id: m.id,
    conceptId: m.conceptId,
    conceptTitle: conceptMap.get(m.conceptId)?.title,
    documentId: m.documentId,
    documentTitle: docTitleMap.get(m.documentId),
    patternSummary: m.patternSummary,
    learnerBelief: m.learnerBelief,
    correctModel: m.correctModel,
    sourceType: m.sourceType as MisconceptionSourceType,
    sourceRefId: m.sourceRefId ?? null,
    severity: m.severity as "low" | "medium" | "high",
    status: m.status as MisconceptionStatus,
    occurrences: m.occurrences,
    lastSeenAt: m.lastSeenAt,
    resolvedAt: m.resolvedAt ?? null,
    createdAt: m.createdAt,
  }));

  return {
    totalConcepts: allRows.length,
    tierCounts,
    activeMisconceptionsCount: activeMiscRows.length,
    avgCalibrationKappa: kappaCount > 0 ? Math.round((kappaSum / kappaCount) * 100) / 100 : null,
    overconfidentConceptsCount,
    concepts: filteredConcepts,
    activeMisconceptions,
    documents: docs,
    courses: courseRows.map((c) => ({
      id: c.id,
      title: c.title,
      learningMode: parseLearningMode(c.learningMode) ?? "deep_mastery",
    })),
  };
}

export function getConceptDetail(conceptId: string): ConceptDetailResponse {
  const db = getDb();
  const row = db.select().from(schema.concepts).where(eq(schema.concepts.id, conceptId)).get();
  if (!row) throw new ApiError(404, "Concept not found");

  const doc = db
    .select({ title: schema.documents.title })
    .from(schema.documents)
    .where(eq(schema.documents.id, row.documentId))
    .get();

  const miscRows = db
    .select()
    .from(schema.misconceptions)
    .where(eq(schema.misconceptions.conceptId, conceptId))
    .orderBy(desc(schema.misconceptions.lastSeenAt))
    .all();

  const outEdges = db
    .select()
    .from(schema.conceptEdges)
    .where(eq(schema.conceptEdges.sourceConceptId, conceptId))
    .all();
  const inEdges = db
    .select()
    .from(schema.conceptEdges)
    .where(eq(schema.conceptEdges.targetConceptId, conceptId))
    .all();

  const allEdgeRows = [...outEdges, ...inEdges];
  const relatedIds = Array.from(
    new Set(allEdgeRows.flatMap((e) => [e.sourceConceptId, e.targetConceptId]))
  );
  const relatedRows =
    relatedIds.length > 0
      ? db
          .select({ id: schema.concepts.id, title: schema.concepts.title, masteryTier: schema.concepts.masteryTier })
          .from(schema.concepts)
          .where(inArray(schema.concepts.id, relatedIds))
          .all()
      : [];
  const relatedMap = new Map(relatedRows.map((r) => [r.id, r]));

  const prereqGaps = inEdges.filter((e) => {
    if (e.relationType !== "prerequisite") return false;
    const src = relatedMap.get(e.sourceConceptId);
    return src && (src.masteryTier === "unseen" || src.masteryTier === "fragile");
  }).length;

  const activeMiscCount = miscRows.filter((m) => m.status === "active").length;

  const evidenceRows = db
    .select()
    .from(schema.learningEvidenceEvents)
    .where(eq(schema.learningEvidenceEvents.conceptId, conceptId))
    .orderBy(desc(schema.learningEvidenceEvents.createdAt))
    .limit(25)
    .all();

  const edges: ConceptEdgeItem[] = allEdgeRows.map((e) => ({
    id: e.id,
    sourceConceptId: e.sourceConceptId,
    targetConceptId: e.targetConceptId,
    sourceTitle: relatedMap.get(e.sourceConceptId)?.title,
    targetTitle: relatedMap.get(e.targetConceptId)?.title,
    relationType: e.relationType as ConceptRelationType,
    weight: e.weight,
    rationale: e.rationale,
    createdAt: e.createdAt,
  }));

  const misconceptions: MisconceptionItem[] = miscRows.map((m) => ({
    id: m.id,
    conceptId: m.conceptId,
    conceptTitle: row.title,
    documentId: m.documentId,
    documentTitle: doc?.title,
    patternSummary: m.patternSummary,
    learnerBelief: m.learnerBelief,
    correctModel: m.correctModel,
    sourceType: m.sourceType as MisconceptionSourceType,
    sourceRefId: m.sourceRefId ?? null,
    severity: m.severity as "low" | "medium" | "high",
    status: m.status as MisconceptionStatus,
    occurrences: m.occurrences,
    lastSeenAt: m.lastSeenAt,
    resolvedAt: m.resolvedAt ?? null,
    createdAt: m.createdAt,
  }));

  const recentEvidence: EvidenceEventItem[] = evidenceRows.map((ev) => ({
    id: ev.id,
    conceptId: ev.conceptId ?? null,
    documentId: ev.documentId,
    courseId: ev.courseId ?? null,
    sessionId: ev.sessionId ?? null,
    eventType: ev.eventType as EvidenceEventType,
    assisted: Boolean(ev.assisted),
    confidenceLevel: ev.confidenceLevel ?? null,
    outcomeScore: ev.outcomeScore ?? null,
    delayHoursSincePrev: ev.delayHoursSincePrev ?? null,
    responseMs: ev.responseMs ?? null,
    learningModeSnapshot: parseLearningMode(ev.learningModeSnapshot) ?? "deep_mastery",
    createdAt: ev.createdAt,
  }));

  return {
    concept: serializeConceptRow(row, {
      documentTitle: doc?.title,
      activeMisconceptionsCount: activeMiscCount,
      prerequisiteGapsCount: prereqGaps,
    }),
    edges,
    misconceptions,
    recentEvidence,
  };
}
