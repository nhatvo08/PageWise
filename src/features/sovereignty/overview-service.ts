import { desc, eq } from "drizzle-orm";
import {
  isPrivacyScope,
  type PrivacyScope,
  type ProvenanceOrigin,
  type SovereigntyEntityType,
} from "@/core";
import { getDb, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import {
  buildVerifiedProvenanceJson,
  inferConceptProvenanceOrigin,
  inferNoteProvenanceOrigin,
} from "./provenance";
import type {
  LocalOnlyItemSummary,
  ProvenanceCounts,
  SovereigntyOverview,
} from "./schemas";

function normalizePrivacy(val: string | null | undefined): PrivacyScope {
  return isPrivacyScope(val) ? val : "standard";
}

export function updateEntityPrivacyOrProvenance(input: {
  entityType: SovereigntyEntityType;
  entityId: string;
  privacyMode?: PrivacyScope;
  verifyProvenance?: boolean;
  verifiedNote?: string;
}): {
  entityType: SovereigntyEntityType;
  entityId: string;
  privacyMode?: PrivacyScope;
  provenanceOrigin?: ProvenanceOrigin;
} {
  const db = getDb();
  const now = Date.now();

  if (input.entityType === "document") {
    const doc = db
      .select()
      .from(schema.documents)
      .where(eq(schema.documents.id, input.entityId))
      .get();
    if (!doc) throw new ApiError(404, "Document not found");
    const nextPrivacy = input.privacyMode ?? normalizePrivacy(doc.privacyMode);
    const nextProvJson = input.verifyProvenance
      ? buildVerifiedProvenanceJson(doc.provenanceJson, input.verifiedNote, now)
      : doc.provenanceJson;
    db.update(schema.documents)
      .set({ privacyMode: nextPrivacy, provenanceJson: nextProvJson })
      .where(eq(schema.documents.id, input.entityId))
      .run();
    return {
      entityType: "document",
      entityId: input.entityId,
      privacyMode: nextPrivacy,
      ...(input.verifyProvenance
        ? { provenanceOrigin: "ai_verified_by_human" as const }
        : {}),
    };
  }

  if (input.entityType === "note") {
    const note = db
      .select()
      .from(schema.notes)
      .where(eq(schema.notes.id, input.entityId))
      .get();
    if (!note) throw new ApiError(404, "Note not found");
    const nextPrivacy = input.privacyMode ?? normalizePrivacy(note.privacyMode);
    const nextOrigin: ProvenanceOrigin = input.verifyProvenance
      ? "ai_verified_by_human"
      : inferNoteProvenanceOrigin(note.provenanceOrigin, note.sourceType);
    const nextProvJson = input.verifyProvenance
      ? buildVerifiedProvenanceJson(note.provenanceJson, input.verifiedNote, now)
      : note.provenanceJson;
    db.update(schema.notes)
      .set({
        privacyMode: nextPrivacy,
        provenanceOrigin: nextOrigin,
        provenanceJson: nextProvJson,
        updatedAt: now,
      })
      .where(eq(schema.notes.id, input.entityId))
      .run();
    return {
      entityType: "note",
      entityId: input.entityId,
      privacyMode: nextPrivacy,
      provenanceOrigin: nextOrigin,
    };
  }

  if (input.entityType === "course") {
    const course = db
      .select()
      .from(schema.courses)
      .where(eq(schema.courses.id, input.entityId))
      .get();
    if (!course) throw new ApiError(404, "Course not found");
    const nextPrivacy =
      input.privacyMode ?? normalizePrivacy(course.privacyMode);
    db.update(schema.courses)
      .set({ privacyMode: nextPrivacy, updatedAt: now })
      .where(eq(schema.courses.id, input.entityId))
      .run();
    return {
      entityType: "course",
      entityId: input.entityId,
      privacyMode: nextPrivacy,
    };
  }

  const concept = db
    .select()
    .from(schema.concepts)
    .where(eq(schema.concepts.id, input.entityId))
    .get();
  if (!concept) throw new ApiError(404, "Concept not found");
  const nextOrigin: ProvenanceOrigin = input.verifyProvenance
    ? "ai_verified_by_human"
    : inferConceptProvenanceOrigin(
        concept.provenanceOrigin,
        concept.extractionSource
      );
  const nextProvJson = input.verifyProvenance
    ? buildVerifiedProvenanceJson(concept.provenanceJson, input.verifiedNote, now)
    : concept.provenanceJson;
  db.update(schema.concepts)
    .set({
      provenanceOrigin: nextOrigin,
      provenanceJson: nextProvJson,
      updatedAt: now,
    })
    .where(eq(schema.concepts.id, input.entityId))
    .run();
  return {
    entityType: "concept",
    entityId: input.entityId,
    provenanceOrigin: nextOrigin,
  };
}

export function getSovereigntyOverview(): SovereigntyOverview {
  const db = getDb();
  const breakdown: ProvenanceCounts = {
    source: 0,
    human: 0,
    ai_inferred: 0,
    ai_verified_by_human: 0,
  };

  const docs = db
    .select({
      id: schema.documents.id,
      title: schema.documents.title,
      privacyMode: schema.documents.privacyMode,
      lastOpenedAt: schema.documents.lastOpenedAt,
    })
    .from(schema.documents)
    .orderBy(desc(schema.documents.lastOpenedAt))
    .all();
  breakdown.source += docs.length;

  const hlRows = db
    .select({ provenanceOrigin: schema.highlights.provenanceOrigin })
    .from(schema.highlights)
    .all();
  for (const h of hlRows) {
    const key = h.provenanceOrigin as keyof ProvenanceCounts;
    breakdown[key in breakdown ? key : "source"] += 1;
  }

  const noteRows = db
    .select({
      id: schema.notes.id,
      title: schema.notes.title,
      sourceType: schema.notes.sourceType,
      privacyMode: schema.notes.privacyMode,
      provenanceOrigin: schema.notes.provenanceOrigin,
      updatedAt: schema.notes.updatedAt,
    })
    .from(schema.notes)
    .orderBy(desc(schema.notes.updatedAt))
    .all();
  for (const n of noteRows) {
    breakdown[inferNoteProvenanceOrigin(n.provenanceOrigin, n.sourceType)] += 1;
  }

  const conceptRows = db
    .select({
      extractionSource: schema.concepts.extractionSource,
      provenanceOrigin: schema.concepts.provenanceOrigin,
    })
    .from(schema.concepts)
    .all();
  for (const c of conceptRows) {
    breakdown[
      inferConceptProvenanceOrigin(c.provenanceOrigin, c.extractionSource)
    ] += 1;
  }

  const courseRows = db
    .select({
      id: schema.courses.id,
      title: schema.courses.title,
      privacyMode: schema.courses.privacyMode,
      updatedAt: schema.courses.updatedAt,
    })
    .from(schema.courses)
    .orderBy(desc(schema.courses.updatedAt))
    .all();

  const localOnlyItems: LocalOnlyItemSummary[] = [
    ...docs
      .filter((d) => d.privacyMode === "local_only")
      .map((d) => ({
        entityType: "document" as const,
        id: d.id,
        title: d.title,
        updatedAt: d.lastOpenedAt,
      })),
    ...noteRows
      .filter((n) => n.privacyMode === "local_only")
      .map((n) => ({
        entityType: "note" as const,
        id: n.id,
        title: n.title || "Untitled",
        updatedAt: n.updatedAt,
      })),
    ...courseRows
      .filter((c) => c.privacyMode === "local_only")
      .map((c) => ({
        entityType: "course" as const,
        id: c.id,
        title: c.title,
        updatedAt: c.updatedAt,
      })),
  ].sort((a, b) => b.updatedAt - a.updatedAt);

  const exportRows = db
    .select()
    .from(schema.sovereigntyExports)
    .orderBy(desc(schema.sovereigntyExports.createdAt))
    .limit(12)
    .all();

  const purgeRows = db
    .select()
    .from(schema.dataPurgeLogs)
    .orderBy(desc(schema.dataPurgeLogs.createdAt))
    .limit(12)
    .all();

  return {
    provenanceBreakdown: breakdown,
    localOnlyItems,
    recentExports: exportRows.map((row) => ({
      id: row.id,
      formatVersion: row.formatVersion,
      targetDir: row.targetDir,
      mode: row.mode,
      itemCounts: safeJsonParse<Record<string, number>>(row.itemCountsJson, {}),
      checksumSha256: row.checksumSha256,
      status: row.status,
      errorMessage: row.errorMessage,
      createdAt: row.createdAt,
    })),
    recentPurges: purgeRows.map((row) => ({
      id: row.id,
      entityType: row.entityType,
      entityIdHash: row.entityIdHash,
      removedFilesCount: row.removedFilesCount,
      purgedAiLogsCount: row.purgedAiLogsCount,
      vacuumed: row.vacuumed === 1,
      createdAt: row.createdAt,
    })),
    manageableEntities: {
      documents: docs.slice(0, 40).map((d) => ({
        id: d.id,
        title: d.title,
        privacyMode: normalizePrivacy(d.privacyMode),
      })),
      notes: noteRows.slice(0, 40).map((n) => ({
        id: n.id,
        title: n.title || "Untitled",
        privacyMode: normalizePrivacy(n.privacyMode),
        provenanceOrigin: inferNoteProvenanceOrigin(
          n.provenanceOrigin,
          n.sourceType
        ),
      })),
      courses: courseRows.slice(0, 40).map((c) => ({
        id: c.id,
        title: c.title,
        privacyMode: normalizePrivacy(c.privacyMode),
      })),
    },
  };
}
