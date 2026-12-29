import { and, desc, eq } from "drizzle-orm";
import type { ProvenanceOrigin } from "@/core";
import { getDb, schema } from "@/db";
import { createId } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import { listBeliefEvolutionTimeline, listKnowledgeClaims } from "./claims-service";
import type {
  AcquisitionContextItem,
  CreateKnowledgeEdgeInput,
  KnowledgeEdgeItem,
  KnowledgeEdgeRelation,
  MemoryEntityType,
  MemoryOverview,
  ReadingIntent,
  UpsertAcquisitionContextInput,
} from "./schemas";

function resolveEntityLabels() {
  const db = getDb();
  const docs = db
    .select({ id: schema.documents.id, title: schema.documents.title })
    .from(schema.documents)
    .orderBy(desc(schema.documents.lastOpenedAt))
    .all();
  const notes = db
    .select({ id: schema.notes.id, title: schema.notes.title })
    .from(schema.notes)
    .orderBy(desc(schema.notes.updatedAt))
    .all();
  const concepts = db
    .select({ id: schema.concepts.id, title: schema.concepts.title })
    .from(schema.concepts)
    .orderBy(desc(schema.concepts.updatedAt))
    .all();
  const claims = db
    .select({ id: schema.knowledgeClaims.id, statement: schema.knowledgeClaims.statement })
    .from(schema.knowledgeClaims)
    .all();
  const courses = db
    .select({ id: schema.courses.id, title: schema.courses.title })
    .from(schema.courses)
    .all();

  const labelFor = (type: string, id: string): string => {
    if (type === "document") return docs.find((d) => d.id === id)?.title ?? id;
    if (type === "note") return notes.find((n) => n.id === id)?.title || id;
    if (type === "concept") return concepts.find((c) => c.id === id)?.title ?? id;
    if (type === "claim") return claims.find((c) => c.id === id)?.statement ?? id;
    if (type === "course") return courses.find((c) => c.id === id)?.title ?? id;
    return id;
  };

  return { docs, notes, concepts, labelFor };
}

export function upsertAcquisitionContext(
  input: UpsertAcquisitionContextInput
): AcquisitionContextItem {
  const db = getDb();
  const now = Date.now();

  const existing = db
    .select()
    .from(schema.acquisitionContexts)
    .where(
      and(
        eq(schema.acquisitionContexts.entityType, input.entityType),
        eq(schema.acquisitionContexts.entityId, input.entityId)
      )
    )
    .get();

  if (existing) {
    db.update(schema.acquisitionContexts)
      .set({
        projectOrGoal: input.projectOrGoal,
        guidingQuestion: input.guidingQuestion,
        readingIntent: input.readingIntent,
        mentalStateNote: input.mentalStateNote,
        updatedAt: now,
      })
      .where(eq(schema.acquisitionContexts.id, existing.id))
      .run();
    return {
      ...existing,
      entityType: existing.entityType as AcquisitionContextItem["entityType"],
      projectOrGoal: input.projectOrGoal,
      guidingQuestion: input.guidingQuestion,
      readingIntent: input.readingIntent,
      mentalStateNote: input.mentalStateNote,
      updatedAt: now,
    };
  }

  const id = createId("acq");
  const record: typeof schema.acquisitionContexts.$inferInsert = {
    id,
    entityType: input.entityType,
    entityId: input.entityId,
    projectOrGoal: input.projectOrGoal,
    guidingQuestion: input.guidingQuestion,
    readingIntent: input.readingIntent,
    mentalStateNote: input.mentalStateNote,
    capturedAt: now,
    updatedAt: now,
  };
  db.insert(schema.acquisitionContexts).values(record).run();

  return {
    id,
    entityType: input.entityType,
    entityId: input.entityId,
    projectOrGoal: input.projectOrGoal,
    guidingQuestion: input.guidingQuestion,
    readingIntent: input.readingIntent,
    mentalStateNote: input.mentalStateNote,
    capturedAt: now,
    updatedAt: now,
  };
}

export function listAcquisitionContexts(filter?: {
  entityType?: string;
  entityId?: string;
}): AcquisitionContextItem[] {
  const db = getDb();
  const { labelFor } = resolveEntityLabels();
  let rows = db
    .select()
    .from(schema.acquisitionContexts)
    .orderBy(desc(schema.acquisitionContexts.updatedAt))
    .all();

  if (filter?.entityType) {
    rows = rows.filter((r) => r.entityType === filter.entityType);
  }
  if (filter?.entityId) {
    rows = rows.filter((r) => r.entityId === filter.entityId);
  }

  return rows.map((r) => ({
    id: r.id,
    entityType: r.entityType as AcquisitionContextItem["entityType"],
    entityId: r.entityId,
    projectOrGoal: r.projectOrGoal,
    guidingQuestion: r.guidingQuestion,
    readingIntent: r.readingIntent as ReadingIntent,
    mentalStateNote: r.mentalStateNote,
    capturedAt: r.capturedAt,
    updatedAt: r.updatedAt,
    entityTitle: labelFor(r.entityType, r.entityId),
  }));
}

export function createKnowledgeEdge(
  input: CreateKnowledgeEdgeInput
): KnowledgeEdgeItem {
  const db = getDb();
  const now = Date.now();
  const id = createId("kedge");

  const record: typeof schema.knowledgeEdges.$inferInsert = {
    id,
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    targetType: input.targetType,
    targetId: input.targetId,
    relationType: input.relationType,
    rationale: input.rationale,
    provenanceOrigin: input.provenanceOrigin,
    createdAt: now,
  };
  db.insert(schema.knowledgeEdges).values(record).run();

  const { labelFor } = resolveEntityLabels();
  return {
    id,
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    sourceLabel: labelFor(input.sourceType, input.sourceId),
    targetType: input.targetType,
    targetId: input.targetId,
    targetLabel: labelFor(input.targetType, input.targetId),
    relationType: input.relationType,
    rationale: input.rationale,
    provenanceOrigin: input.provenanceOrigin,
    createdAt: now,
  };
}

export function deleteKnowledgeEdge(edgeId: string): void {
  const db = getDb();
  const existing = db
    .select({ id: schema.knowledgeEdges.id })
    .from(schema.knowledgeEdges)
    .where(eq(schema.knowledgeEdges.id, edgeId))
    .get();
  if (!existing) throw new ApiError(404, "Knowledge edge not found");
  db.delete(schema.knowledgeEdges)
    .where(eq(schema.knowledgeEdges.id, edgeId))
    .run();
}

export function listKnowledgeEdges(filter?: {
  relationType?: KnowledgeEdgeRelation;
  entityId?: string;
}): KnowledgeEdgeItem[] {
  const db = getDb();
  const { labelFor } = resolveEntityLabels();
  let rows = db
    .select()
    .from(schema.knowledgeEdges)
    .orderBy(desc(schema.knowledgeEdges.createdAt))
    .all();

  if (filter?.relationType) {
    rows = rows.filter((r) => r.relationType === filter.relationType);
  }
  if (filter?.entityId) {
    rows = rows.filter(
      (r) => r.sourceId === filter.entityId || r.targetId === filter.entityId
    );
  }

  return rows.map((r) => ({
    id: r.id,
    sourceType: r.sourceType as MemoryEntityType,
    sourceId: r.sourceId,
    sourceLabel: labelFor(r.sourceType, r.sourceId),
    targetType: r.targetType as MemoryEntityType,
    targetId: r.targetId,
    targetLabel: labelFor(r.targetType, r.targetId),
    relationType: r.relationType as KnowledgeEdgeRelation,
    rationale: r.rationale,
    provenanceOrigin: r.provenanceOrigin as ProvenanceOrigin,
    createdAt: r.createdAt,
  }));
}

export function getMemoryOverview(): MemoryOverview {
  const claims = listKnowledgeClaims();
  const timeline = listBeliefEvolutionTimeline({ limit: 40 });
  const edges = listKnowledgeEdges();
  const contexts = listAcquisitionContexts();
  const { docs, notes, concepts } = resolveEntityLabels();

  return {
    stats: {
      totalClaims: claims.length,
      activeClaims: claims.filter((c) => c.status === "active").length,
      totalRevisions: timeline.length,
      correctionsCount: timeline.filter((r) => r.changeType === "correction").length,
      reversalsCount: timeline.filter((r) => r.changeType === "reversal").length,
      totalEdges: edges.length,
      contradictionsCount: edges.filter((e) => e.relationType === "contradicts")
        .length,
      totalContexts: contexts.length,
    },
    claims,
    timeline,
    edges,
    contexts,
    linkTargets: {
      documents: docs.slice(0, 50),
      notes: notes.slice(0, 50).map((n) => ({ id: n.id, title: n.title || "Untitled" })),
      concepts: concepts.slice(0, 50),
    },
  };
}
