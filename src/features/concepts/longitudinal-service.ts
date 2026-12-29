import { eq } from "drizzle-orm";
import type {
  ErrorTaxonomyCategory,
  LearnerConceptNode,
  LearnerEventRecord,
  LearnerGraphEdge,
  LearnerMisconceptionRecord,
  LongitudinalLearnerSnapshot,
  TransferScope,
} from "@/core";
import { getDb, getSqlite, schema } from "@/db";
import { createId } from "@/lib/utils";
import { slugifyConcept } from "./learner-model";
import {
  classifyMisconceptionCategory,
  getLearnerModelEngine,
  listLearnerModelEngines,
} from "./engines";

export interface CanonicalConceptSummary {
  id: string;
  slug: string;
  title: string;
  documentCount: number;
  courseCount: number;
  firstSeenAt: number;
  lastSeenAt: number;
}

/**
 * Links matching concepts across ALL documents, courses, and years into
 * account-wide `canonical_concepts` identities (0 LLM tokens, deterministic).
 */
export function syncLongitudinalCanonicalConcepts(): {
  canonicalCount: number;
  linkedConceptsCount: number;
} {
  const db = getDb();
  const sqlite = getSqlite();
  const rows = db.select().from(schema.concepts).all();

  const bySlug = new Map<string, Array<typeof schema.concepts.$inferSelect>>();
  for (const row of rows) {
    const slug = slugifyConcept(row.title) || row.slug;
    if (!slug) continue;
    const bucket = bySlug.get(slug) ?? [];
    bucket.push(row);
    bySlug.set(slug, bucket);
  }

  const existingCanonicals = new Map(
    db
      .select()
      .from(schema.canonicalConcepts)
      .all()
      .map((c) => [c.slug, c])
  );

  const now = Date.now();
  let linkedConceptsCount = 0;

  sqlite.transaction(() => {
    for (const [slug, group] of bySlug.entries()) {
      const docIds = new Set(group.map((g) => g.documentId));
      const courseIds = new Set(
        group.map((g) => g.courseId).filter((v): v is string => Boolean(v))
      );
      const firstSeenAt = Math.min(...group.map((g) => g.createdAt));
      const lastSeenAt = Math.max(...group.map((g) => g.updatedAt));
      const existing = existingCanonicals.get(slug);
      const canonicalId = existing?.id ?? createId("canon");

      if (existing) {
        db.update(schema.canonicalConcepts)
          .set({
            documentCount: docIds.size,
            courseCount: courseIds.size,
            firstSeenAt: Math.min(existing.firstSeenAt, firstSeenAt),
            lastSeenAt: Math.max(existing.lastSeenAt, lastSeenAt),
            updatedAt: now,
          })
          .where(eq(schema.canonicalConcepts.id, canonicalId))
          .run();
      } else {
        db.insert(schema.canonicalConcepts)
          .values({
            id: canonicalId,
            slug,
            title: group[0].title,
            domainTag: "",
            documentCount: docIds.size,
            courseCount: courseIds.size,
            firstSeenAt,
            lastSeenAt,
            createdAt: now,
            updatedAt: now,
          })
          .run();
      }

      for (const item of group) {
        if (item.canonicalConceptId !== canonicalId) {
          db.update(schema.concepts)
            .set({ canonicalConceptId: canonicalId, updatedAt: now })
            .where(eq(schema.concepts.id, item.id))
            .run();
          linkedConceptsCount += 1;
        }
      }
    }
  })();

  return {
    canonicalCount: bySlug.size,
    linkedConceptsCount,
  };
}

export interface LongitudinalDiagnosticsResponse {
  snapshot: LongitudinalLearnerSnapshot;
  availableEngines: ReturnType<typeof listLearnerModelEngines>;
  canonicalConcepts: CanonicalConceptSummary[];
}

export function evaluateLongitudinalLearnerModel(opts?: {
  engineId?: string;
  documentId?: string;
  courseId?: string;
  nowMs?: number;
}): LongitudinalDiagnosticsResponse {
  const db = getDb();
  const nowMs = opts?.nowMs ?? Date.now();
  const engine = getLearnerModelEngine(opts?.engineId);

  let rawConcepts = db.select().from(schema.concepts).all();
  if (opts?.documentId) {
    rawConcepts = rawConcepts.filter((c) => c.documentId === opts.documentId);
  }
  if (opts?.courseId) {
    rawConcepts = rawConcepts.filter((c) => c.courseId === opts.courseId);
  }

  const conceptIdSet = new Set(rawConcepts.map((c) => c.id));

  const rawMiscs = db
    .select()
    .from(schema.misconceptions)
    .all()
    .filter((m) => conceptIdSet.has(m.conceptId));

  const activeMiscByConcept = new Map<string, number>();
  const catsByConcept = new Map<string, Set<ErrorTaxonomyCategory>>();

  const misconceptions: LearnerMisconceptionRecord[] = rawMiscs.map((m) => {
    const cat = classifyMisconceptionCategory({
      explicitCategory: m.errorCategory,
      patternSummary: m.patternSummary,
      learnerBelief: m.learnerBelief,
      correctModel: m.correctModel,
    });
    if (m.status === "active") {
      activeMiscByConcept.set(
        m.conceptId,
        (activeMiscByConcept.get(m.conceptId) ?? 0) + 1
      );
      const set = catsByConcept.get(m.conceptId) ?? new Set();
      set.add(cat);
      catsByConcept.set(m.conceptId, set);
    }
    return {
      id: m.id,
      conceptId: m.conceptId,
      patternSummary: m.patternSummary,
      errorCategory: cat,
      severity: m.severity,
      status: m.status,
      occurrences: m.occurrences,
    };
  });

  const concepts: LearnerConceptNode[] = rawConcepts.map((c) => ({
    id: c.id,
    canonicalKey: c.canonicalConceptId || c.slug || c.id,
    title: c.title,
    documentId: c.documentId,
    courseId: c.courseId ?? null,
    stabilityDays: c.stabilityDays,
    difficulty: c.difficulty,
    masteryTier: c.masteryTier,
    lastUnassistedAt: c.lastUnassistedAt ?? null,
    nextReviewAt: c.nextReviewAt ?? null,
    activeMisconceptionsCount: activeMiscByConcept.get(c.id) ?? 0,
    errorCategories: Array.from(catsByConcept.get(c.id) ?? []),
  }));

  const edges: LearnerGraphEdge[] = db
    .select()
    .from(schema.conceptEdges)
    .all()
    .filter(
      (e) =>
        conceptIdSet.has(e.sourceConceptId) &&
        conceptIdSet.has(e.targetConceptId)
    )
    .map((e) => ({
      sourceConceptId: e.sourceConceptId,
      targetConceptId: e.targetConceptId,
      relationType: e.relationType as LearnerGraphEdge["relationType"],
      weight: e.weight,
    }));

  const events: LearnerEventRecord[] = db
    .select()
    .from(schema.learningEvidenceEvents)
    .all()
    .filter((ev): ev is typeof ev & { conceptId: string } =>
      Boolean(ev.conceptId && conceptIdSet.has(ev.conceptId))
    )
    .map((ev) => ({
      id: ev.id,
      conceptId: ev.conceptId,
      eventType: ev.eventType,
      assisted: ev.assisted === 1,
      confidenceLevel:
        ev.confidenceLevel === 1 ||
        ev.confidenceLevel === 2 ||
        ev.confidenceLevel === 3
          ? ev.confidenceLevel
          : null,
      outcomeScore: ev.outcomeScore ?? null,
      delayHoursSincePrev: ev.delayHoursSincePrev ?? null,
      transferScope:
        ev.transferScope === "near" || ev.transferScope === "far"
          ? (ev.transferScope as TransferScope)
          : null,
      createdAt: ev.createdAt,
    }));

  const snapshot = engine.estimate({
    concepts,
    edges,
    events,
    misconceptions,
    nowMs,
  });

  const canonicalRows = db.select().from(schema.canonicalConcepts).all();

  return {
    snapshot,
    availableEngines: listLearnerModelEngines(),
    canonicalConcepts: canonicalRows.map((c) => ({
      id: c.id,
      slug: c.slug,
      title: c.title,
      documentCount: c.documentCount,
      courseCount: c.courseCount,
      firstSeenAt: c.firstSeenAt,
      lastSeenAt: c.lastSeenAt,
    })),
  };
}
