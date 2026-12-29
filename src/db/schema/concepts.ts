import {
  sqliteTable,
  text,
  integer,
  real,
  index,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { documents } from "./documents";
import { courses } from "./courses";

export const concepts = sqliteTable(
  "concepts",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    courseId: text("course_id").references(() => courses.id, {
      onDelete: "set null",
    }),
    canonicalConceptId: text("canonical_concept_id"),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    shortDefinition: text("short_definition").default("").notNull(),
    unitIndex: integer("unit_index").default(1).notNull(),
    unitLabel: text("unit_label").default("").notNull(),
    sourceQuote: text("source_quote").default("").notNull(),
    extractionSource: text("extraction_source").default("lazy_ai").notNull(), // lazy_ai | toc_fallback | manual | highlight
    importanceWeight: real("importance_weight").default(1.0).notNull(),

    // Concept-level DSR state
    stabilityDays: real("stability_days").default(0).notNull(),
    difficulty: real("difficulty").default(5.0).notNull(),
    retrievabilityCache: real("retrievability_cache").default(0).notNull(),
    nextReviewAt: integer("next_review_at"),
    lastUnassistedAt: integer("last_unassisted_at"),

    // Mastery & Fading Scaffold state
    masteryTier: text("mastery_tier").default("unseen").notNull(), // unseen | fragile | practicing | cram_ready | verified
    scaffoldLevel: integer("scaffold_level").default(4).notNull(), // 4 -> 3 -> 2 -> 1
    unassistedStreak: integer("unassisted_streak").default(0).notNull(),
    transferPassedCount: integer("transfer_passed_count").default(0).notNull(),
    verifiedAt: integer("verified_at"),

    // Calibration (kappa) state
    calibrationSamples: integer("calibration_samples").default(0).notNull(),
    brierScoreEma: real("brier_score_ema"),
    overconfidenceBias: real("overconfidence_bias").default(0).notNull(),
    provenanceOrigin: text("provenance_origin").default("ai_inferred").notNull(),
    provenanceJson: text("provenance_json").default("{}").notNull(),

    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("idx_concepts_doc").on(table.documentId),
    index("idx_concepts_doc_unit").on(table.documentId, table.unitIndex),
    index("idx_concepts_course").on(table.courseId),
    index("idx_concepts_canonical").on(table.canonicalConceptId),
    index("idx_concepts_tier").on(table.masteryTier),
    index("idx_concepts_due").on(table.nextReviewAt),
  ]
);

export const conceptEdges = sqliteTable(
  "concept_edges",
  {
    id: text("id").primaryKey(),
    sourceConceptId: text("source_concept_id")
      .notNull()
      .references(() => concepts.id, { onDelete: "cascade" }),
    targetConceptId: text("target_concept_id")
      .notNull()
      .references(() => concepts.id, { onDelete: "cascade" }),
    relationType: text("relation_type").notNull(), // prerequisite | confusable | part_of | transfers_to
    weight: real("weight").default(1.0).notNull(),
    rationale: text("rationale").default("").notNull(),
    provenanceOrigin: text("provenance_origin").default("ai_inferred").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("idx_concept_edges_source").on(table.sourceConceptId),
    index("idx_concept_edges_target").on(table.targetConceptId),
    index("idx_concept_edges_type").on(table.relationType),
  ]
);

export const misconceptions = sqliteTable(
  "misconceptions",
  {
    id: text("id").primaryKey(),
    conceptId: text("concept_id")
      .notNull()
      .references(() => concepts.id, { onDelete: "cascade" }),
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    patternSummary: text("pattern_summary").notNull(),
    learnerBelief: text("learner_belief").default("").notNull(),
    correctModel: text("correct_model").default("").notNull(),
    sourceType: text("source_type").notNull(), // quiz | feynman | chat | leech_card | transfer | manual
    sourceRefId: text("source_ref_id"),
    severity: text("severity").default("medium").notNull(), // low | medium | high
    errorCategory: text("error_category").default("uncategorized").notNull(), // ErrorTaxonomyCategory
    status: text("status").default("active").notNull(), // active | probing | resolved
    occurrences: integer("occurrences").default(1).notNull(),
    lastSeenAt: integer("last_seen_at").notNull(),
    resolvedAt: integer("resolved_at"),
    provenanceOrigin: text("provenance_origin").default("ai_inferred").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("idx_misconceptions_concept").on(table.conceptId),
    index("idx_misconceptions_doc_status").on(table.documentId, table.status),
  ]
);

export const studySessions = sqliteTable(
  "study_sessions",
  {
    id: text("id").primaryKey(),
    scopeType: text("scope_type").notNull(), // global | course | document
    scopeId: text("scope_id"),
    learningMode: text("learning_mode").default("deep_mastery").notNull(), // deep_mastery | exam_cram
    budgetMinutes: integer("budget_minutes").default(15).notNull(),
    status: text("status").default("active").notNull(), // active | completed | abandoned
    planJson: text("plan_json").default("[]").notNull(),
    progressJson: text("progress_json").default("{}").notNull(),
    receiptJson: text("receipt_json"),
    activeSeconds: integer("active_seconds").default(0).notNull(),
    startedAt: integer("started_at").notNull(),
    completedAt: integer("completed_at"),
  },
  (table) => [
    index("idx_study_sessions_status").on(table.status, table.startedAt),
    index("idx_study_sessions_scope").on(table.scopeType, table.scopeId),
  ]
);

export const learningEvidenceEvents = sqliteTable(
  "learning_evidence_events",
  {
    id: text("id").primaryKey(),
    conceptId: text("concept_id").references(() => concepts.id, {
      onDelete: "set null",
    }),
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    courseId: text("course_id").references(() => courses.id, {
      onDelete: "set null",
    }),
    sessionId: text("session_id").references(() => studySessions.id, {
      onDelete: "set null",
    }),
    eventType: text("event_type").notNull(), // flashcard_review | quiz_item | feynman | transfer_probe | micro_retrieval | escape_hatch | diagnostic_repair
    assisted: integer("assisted").default(0).notNull(), // 1 = hinted / escape_hatch -> NEVER counts as verified mastery
    confidenceLevel: integer("confidence_level"), // 1 (Low=0.25) | 2 (Mid=0.60) | 3 (High=0.92)
    outcomeScore: real("outcome_score"), // 0.0..1.0 (null if ungraded/error)
    delayHoursSincePrev: real("delay_hours_since_prev"),
    transferScope: text("transfer_scope"), // near | far | null
    methodTag: text("method_tag"), // fsrs_qa | cloze | occlusion | quiz_mcq | quiz_open | feynman | socratic | retrieval_first | transfer | analyze | evaluate | create
    bloomStage: integer("bloom_stage"), // 1..7 (Access -> Understand -> Remember -> Apply -> Analyze -> Evaluate -> Create)
    responseMs: integer("response_ms"),
    learningModeSnapshot: text("learning_mode_snapshot")
      .default("deep_mastery")
      .notNull(),
    metadataJson: text("metadata_json").default("{}").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("idx_evidence_concept").on(table.conceptId, table.createdAt),
    index("idx_evidence_doc").on(table.documentId, table.createdAt),
    index("idx_evidence_session").on(table.sessionId),
    index("idx_evidence_created").on(table.createdAt),
  ]
);

/**
 * Account-wide Longitudinal Canonical Concept Identity — links occurrences of
 * the same concept across multiple documents, courses, and years.
 */
export const canonicalConcepts = sqliteTable(
  "canonical_concepts",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    domainTag: text("domain_tag").default("").notNull(),
    documentCount: integer("document_count").default(1).notNull(),
    courseCount: integer("course_count").default(0).notNull(),
    firstSeenAt: integer("first_seen_at").notNull(),
    lastSeenAt: integer("last_seen_at").notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("uq_canonical_concepts_slug").on(table.slug),
    index("idx_canonical_concepts_seen").on(table.lastSeenAt),
  ]
);
