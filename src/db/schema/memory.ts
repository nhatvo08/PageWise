import { sqliteTable, text, integer, real, index } from "drizzle-orm/sqlite-core";
import { documents } from "./documents";
import { notes } from "./notes";
import { concepts } from "./concepts";

/**
 * Acquisition Context — records WHY and in WHAT context the user encountered
 * or captured a piece of knowledge (project, guiding question, intent).
 */
export const acquisitionContexts = sqliteTable(
  "acquisition_contexts",
  {
    id: text("id").primaryKey(),
    entityType: text("entity_type").notNull(), // document | note | course | claim
    entityId: text("entity_id").notNull(),
    projectOrGoal: text("project_or_goal").default("").notNull(),
    guidingQuestion: text("guiding_question").default("").notNull(),
    readingIntent: text("reading_intent").default("explore").notNull(), // explore | solve_problem | verify_claim | exam_prep | deep_synthesis
    mentalStateNote: text("mental_state_note").default("").notNull(),
    capturedAt: integer("captured_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("idx_acq_ctx_entity").on(table.entityType, table.entityId),
    index("idx_acq_ctx_captured").on(table.capturedAt),
  ]
);

/**
 * Knowledge Claims & Personal Stances — distinguishes the user's own views,
 * hypotheses, and beliefs from raw source documents.
 */
export const knowledgeClaims = sqliteTable(
  "knowledge_claims",
  {
    id: text("id").primaryKey(),
    statement: text("statement").notNull(),
    stance: text("stance").default("tentative").notNull(), // believe | tentative | questioning | rejected
    confidence: real("confidence").default(0.6).notNull(), // 0.0..1.0
    domainTag: text("domain_tag").default("").notNull(),
    originDocumentId: text("origin_document_id").references(() => documents.id, {
      onDelete: "set null",
    }),
    originNoteId: text("origin_note_id").references(() => notes.id, {
      onDelete: "set null",
    }),
    conceptId: text("concept_id").references(() => concepts.id, {
      onDelete: "set null",
    }),
    acquisitionContextId: text("acquisition_context_id").references(
      () => acquisitionContexts.id,
      { onDelete: "set null" }
    ),
    sourceExcerpt: text("source_excerpt").default("").notNull(),
    provenanceOrigin: text("provenance_origin").default("human").notNull(), // source | human | ai_inferred | ai_verified_by_human
    privacyMode: text("privacy_mode").default("standard").notNull(), // standard | local_only
    status: text("status").default("active").notNull(), // active | superseded | archived
    revisionCount: integer("revision_count").default(0).notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("idx_claims_status_updated").on(table.status, table.updatedAt),
    index("idx_claims_doc").on(table.originDocumentId),
    index("idx_claims_note").on(table.originNoteId),
    index("idx_claims_concept").on(table.conceptId),
  ]
);

/**
 * Append-only Belief Evolution & Correction Log — captures how and why a user
 * refined, corrected, or reversed a personal claim over time.
 */
export const claimRevisions = sqliteTable(
  "claim_revisions",
  {
    id: text("id").primaryKey(),
    claimId: text("claim_id")
      .notNull()
      .references(() => knowledgeClaims.id, { onDelete: "cascade" }),
    previousStatement: text("previous_statement").notNull(),
    newStatement: text("new_statement").notNull(),
    previousStance: text("previous_stance").notNull(),
    newStance: text("new_stance").notNull(),
    previousConfidence: real("previous_confidence").notNull(),
    newConfidence: real("new_confidence").notNull(),
    changeType: text("change_type").default("refinement").notNull(), // refinement | correction | reversal | evidence_update
    changeReason: text("change_reason").default("").notNull(),
    triggerEvidenceRef: text("trigger_evidence_ref").default("").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("idx_claim_revisions_claim").on(table.claimId, table.createdAt),
    index("idx_claim_revisions_type").on(table.changeType, table.createdAt),
  ]
);

/**
 * Note Version History — preserves prior snapshots of Markdown notes on edits
 * and before AI rewrites, enabling diff inspection and 1-click restore.
 */
export const noteRevisions = sqliteTable(
  "note_revisions",
  {
    id: text("id").primaryKey(),
    noteId: text("note_id")
      .notNull()
      .references(() => notes.id, { onDelete: "cascade" }),
    title: text("title").default("").notNull(),
    content: text("content").default("").notNull(),
    contentHash: text("content_hash").notNull(),
    triggerType: text("trigger_type").default("manual_edit").notNull(), // manual_edit | before_ai_edit | manual_snapshot | restore
    changeSummary: text("change_summary").default("").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("idx_note_revisions_note").on(table.noteId, table.createdAt),
    index("idx_note_revisions_hash").on(table.noteId, table.contentHash),
  ]
);

/**
 * Unified Epistemic Knowledge Graph — connects Documents, Notes, Concepts,
 * and Personal Claims with typed epistemic relations.
 */
export const knowledgeEdges = sqliteTable(
  "knowledge_edges",
  {
    id: text("id").primaryKey(),
    sourceType: text("source_type").notNull(), // document | note | concept | claim
    sourceId: text("source_id").notNull(),
    targetType: text("target_type").notNull(), // document | note | concept | claim
    targetId: text("target_id").notNull(),
    relationType: text("relation_type").notNull(), // supports | contradicts | refines | supersedes | inspired_by | evidence_for
    rationale: text("rationale").default("").notNull(),
    provenanceOrigin: text("provenance_origin").default("human").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("idx_knowledge_edges_source").on(table.sourceType, table.sourceId),
    index("idx_knowledge_edges_target").on(table.targetType, table.targetId),
    index("idx_knowledge_edges_rel").on(table.relationType),
  ]
);
