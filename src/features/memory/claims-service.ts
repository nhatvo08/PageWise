import { desc, eq } from "drizzle-orm";
import type { PrivacyScope, ProvenanceOrigin } from "@/core";
import { getDb, schema } from "@/db";
import { createId } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import type {
  ClaimChangeType,
  ClaimItem,
  ClaimRevisionItem,
  ClaimStance,
  ClaimStatus,
  CreateClaimInput,
  ReviseClaimInput,
} from "./schemas";

function buildLabelMaps() {
  const db = getDb();
  const docs = new Map(
    db
      .select({ id: schema.documents.id, title: schema.documents.title })
      .from(schema.documents)
      .all()
      .map((d) => [d.id, d.title])
  );
  const notes = new Map(
    db
      .select({ id: schema.notes.id, title: schema.notes.title })
      .from(schema.notes)
      .all()
      .map((n) => [n.id, n.title || "Untitled"])
  );
  const concepts = new Map(
    db
      .select({ id: schema.concepts.id, title: schema.concepts.title })
      .from(schema.concepts)
      .all()
      .map((c) => [c.id, c.title])
  );
  return { docs, notes, concepts };
}

function serializeClaim(
  row: typeof schema.knowledgeClaims.$inferSelect,
  labels: ReturnType<typeof buildLabelMaps>
): ClaimItem {
  return {
    id: row.id,
    statement: row.statement,
    stance: row.stance as ClaimStance,
    confidence: row.confidence,
    domainTag: row.domainTag,
    originDocumentId: row.originDocumentId,
    originNoteId: row.originNoteId,
    conceptId: row.conceptId,
    acquisitionContextId: row.acquisitionContextId,
    sourceExcerpt: row.sourceExcerpt,
    provenanceOrigin: row.provenanceOrigin as ProvenanceOrigin,
    privacyMode: row.privacyMode as PrivacyScope,
    status: row.status as ClaimStatus,
    revisionCount: row.revisionCount,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    originDocumentTitle: row.originDocumentId
      ? labels.docs.get(row.originDocumentId) ?? ""
      : undefined,
    originNoteTitle: row.originNoteId
      ? labels.notes.get(row.originNoteId) ?? ""
      : undefined,
    conceptTitle: row.conceptId
      ? labels.concepts.get(row.conceptId) ?? ""
      : undefined,
  };
}

export function createKnowledgeClaim(input: CreateClaimInput): ClaimItem {
  const db = getDb();
  const now = Date.now();
  const id = createId("claim");

  const record: typeof schema.knowledgeClaims.$inferInsert = {
    id,
    statement: input.statement,
    stance: input.stance,
    confidence: Math.round(input.confidence * 100) / 100,
    domainTag: input.domainTag,
    originDocumentId: input.originDocumentId ?? null,
    originNoteId: input.originNoteId ?? null,
    conceptId: input.conceptId ?? null,
    acquisitionContextId: input.acquisitionContextId ?? null,
    sourceExcerpt: input.sourceExcerpt,
    provenanceOrigin: input.provenanceOrigin,
    privacyMode: input.privacyMode,
    status: "active",
    revisionCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  db.insert(schema.knowledgeClaims).values(record).run();
  const created = db
    .select()
    .from(schema.knowledgeClaims)
    .where(eq(schema.knowledgeClaims.id, id))
    .get();
  if (!created) throw new ApiError(500, "Failed to persist knowledge claim");
  return serializeClaim(created, buildLabelMaps());
}

/**
 * Revises a personal claim while ALWAYS appending an immutable revision record
 * to `claim_revisions` so the user's cognitive evolution and self-corrections
 * remain permanently inspectable.
 */
export function reviseKnowledgeClaim(
  claimId: string,
  input: ReviseClaimInput
): { claim: ClaimItem; revision: ClaimRevisionItem } {
  const db = getDb();
  const existing = db
    .select()
    .from(schema.knowledgeClaims)
    .where(eq(schema.knowledgeClaims.id, claimId))
    .get();
  if (!existing) throw new ApiError(404, "Knowledge claim not found");

  const now = Date.now();
  const nextStatement = input.statement ?? existing.statement;
  const nextStance = input.stance ?? (existing.stance as ClaimStance);
  const nextConfidence =
    input.confidence !== undefined
      ? Math.round(input.confidence * 100) / 100
      : existing.confidence;
  const nextStatus = input.status ?? (existing.status as ClaimStatus);
  const nextDomain = input.domainTag ?? existing.domainTag;

  const revId = createId("crev");
  const revRecord: typeof schema.claimRevisions.$inferInsert = {
    id: revId,
    claimId,
    previousStatement: existing.statement,
    newStatement: nextStatement,
    previousStance: existing.stance,
    newStance: nextStance,
    previousConfidence: existing.confidence,
    newConfidence: nextConfidence,
    changeType: input.changeType,
    changeReason: input.changeReason,
    triggerEvidenceRef: input.triggerEvidenceRef,
    createdAt: now,
  };

  db.insert(schema.claimRevisions).values(revRecord).run();
  db.update(schema.knowledgeClaims)
    .set({
      statement: nextStatement,
      stance: nextStance,
      confidence: nextConfidence,
      status: nextStatus,
      domainTag: nextDomain,
      revisionCount: existing.revisionCount + 1,
      updatedAt: now,
    })
    .where(eq(schema.knowledgeClaims.id, claimId))
    .run();

  const updated = db
    .select()
    .from(schema.knowledgeClaims)
    .where(eq(schema.knowledgeClaims.id, claimId))
    .get();
  if (!updated) throw new ApiError(500, "Failed to read revised claim");

  return {
    claim: serializeClaim(updated, buildLabelMaps()),
    revision: {
      id: revId,
      claimId,
      claimStatement: updated.statement,
      previousStatement: existing.statement,
      newStatement: nextStatement,
      previousStance: existing.stance as ClaimStance,
      newStance: nextStance,
      previousConfidence: existing.confidence,
      newConfidence: nextConfidence,
      changeType: input.changeType,
      changeReason: input.changeReason,
      triggerEvidenceRef: input.triggerEvidenceRef,
      createdAt: now,
    },
  };
}

export function deleteKnowledgeClaim(claimId: string): void {
  const db = getDb();
  const existing = db
    .select({ id: schema.knowledgeClaims.id })
    .from(schema.knowledgeClaims)
    .where(eq(schema.knowledgeClaims.id, claimId))
    .get();
  if (!existing) throw new ApiError(404, "Knowledge claim not found");
  db.delete(schema.knowledgeClaims)
    .where(eq(schema.knowledgeClaims.id, claimId))
    .run();
}

export function listKnowledgeClaims(filter?: {
  status?: ClaimStatus | "all";
  stance?: ClaimStance | "all";
  documentId?: string;
  noteId?: string;
  conceptId?: string;
}): ClaimItem[] {
  const db = getDb();
  const labels = buildLabelMaps();
  let rows = db
    .select()
    .from(schema.knowledgeClaims)
    .orderBy(desc(schema.knowledgeClaims.updatedAt))
    .all();

  if (filter?.status && filter.status !== "all") {
    rows = rows.filter((r) => r.status === filter.status);
  }
  if (filter?.stance && filter.stance !== "all") {
    rows = rows.filter((r) => r.stance === filter.stance);
  }
  if (filter?.documentId) {
    rows = rows.filter((r) => r.originDocumentId === filter.documentId);
  }
  if (filter?.noteId) {
    rows = rows.filter((r) => r.originNoteId === filter.noteId);
  }
  if (filter?.conceptId) {
    rows = rows.filter((r) => r.conceptId === filter.conceptId);
  }

  return rows.map((r) => serializeClaim(r, labels));
}

export function listBeliefEvolutionTimeline(opts?: {
  claimId?: string;
  changeType?: ClaimChangeType;
  limit?: number;
}): ClaimRevisionItem[] {
  const db = getDb();
  const claimMap = new Map(
    db
      .select({
        id: schema.knowledgeClaims.id,
        statement: schema.knowledgeClaims.statement,
      })
      .from(schema.knowledgeClaims)
      .all()
      .map((c) => [c.id, c.statement])
  );

  let rows = opts?.claimId
    ? db
        .select()
        .from(schema.claimRevisions)
        .where(eq(schema.claimRevisions.claimId, opts.claimId))
        .orderBy(desc(schema.claimRevisions.createdAt))
        .all()
    : db
        .select()
        .from(schema.claimRevisions)
        .orderBy(desc(schema.claimRevisions.createdAt))
        .all();

  if (opts?.changeType) {
    rows = rows.filter((r) => r.changeType === opts.changeType);
  }

  return rows.slice(0, opts?.limit ?? 60).map((r) => ({
    id: r.id,
    claimId: r.claimId,
    claimStatement: claimMap.get(r.claimId) ?? r.newStatement,
    previousStatement: r.previousStatement,
    newStatement: r.newStatement,
    previousStance: r.previousStance as ClaimStance,
    newStance: r.newStance as ClaimStance,
    previousConfidence: r.previousConfidence,
    newConfidence: r.newConfidence,
    changeType: r.changeType as ClaimChangeType,
    changeReason: r.changeReason,
    triggerEvidenceRef: r.triggerEvidenceRef,
    createdAt: r.createdAt,
  }));
}
