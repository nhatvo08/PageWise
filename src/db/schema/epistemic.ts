import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";
import { documents } from "./documents";
import { notes } from "./notes";
import { knowledgeClaims } from "./memory";

/**
 * Epistemic Partner Analyses — persists structured argument critiques, hidden
 * assumption probes, steelman counter-perspectives, and cross-memory
 * contradiction checks with strict Fact / Inference / Speculation / Limit separation.
 */
export const epistemicAnalyses = sqliteTable(
  "epistemic_analyses",
  {
    id: text("id").primaryKey(),
    mode: text("mode").notNull(), // critique | assumptions | steelman | contradictions | self_explain
    userArgument: text("user_argument").notNull(),
    documentId: text("document_id").references(() => documents.id, {
      onDelete: "set null",
    }),
    noteId: text("note_id").references(() => notes.id, {
      onDelete: "set null",
    }),
    claimId: text("claim_id").references(() => knowledgeClaims.id, {
      onDelete: "set null",
    }),
    sourceType: text("source_type").default("offline_heuristic").notNull(), // ai | offline_heuristic
    factsJson: text("facts_json").default("[]").notNull(),
    inferencesJson: text("inferences_json").default("[]").notNull(),
    speculationsJson: text("speculations_json").default("[]").notNull(),
    limitsJson: text("limits_json").default("[]").notNull(),
    findingsJson: text("findings_json").default("[]").notNull(),
    contradictionsJson: text("contradictions_json").default("[]").notNull(),
    selfExplainPrompt: text("self_explain_prompt").default("").notNull(),
    provenanceOrigin: text("provenance_origin").default("ai_inferred").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("idx_epistemic_analyses_created").on(table.createdAt),
    index("idx_epistemic_analyses_mode").on(table.mode, table.createdAt),
  ]
);

/**
 * Append-only Cognitive Independence Ledger — measures Think-First independent
 * reasoning vs. AI offloading so users stay aware of AI dependency without
 * locking down Workspace tools.
 */
export const cognitiveIndependenceEvents = sqliteTable(
  "cognitive_independence_events",
  {
    id: text("id").primaryKey(),
    eventKind: text("event_kind").notNull(), // think_first_draft | self_explanation | epistemic_critique | contradiction_resolved | ai_offload | escape_hatch
    surface: text("surface").default("mastery").notNull(), // reader | notes | chat | mastery | study
    entityId: text("entity_id"),
    userChars: integer("user_chars").default(0).notNull(),
    aiChars: integer("ai_chars").default(0).notNull(),
    metadataJson: text("metadata_json").default("{}").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("idx_cog_indep_created").on(table.createdAt),
    index("idx_cog_indep_kind").on(table.eventKind, table.createdAt),
  ]
);
