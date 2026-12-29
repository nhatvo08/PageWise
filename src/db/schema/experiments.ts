import { sqliteTable, text, integer, real, index } from "drizzle-orm/sqlite-core";
import { documents } from "./documents";
import { courses } from "./courses";
import { knowledgeClaims } from "./memory";

/**
 * Higher-Order Bloom Submissions (Stages 5-7: Analyze, Evaluate, Create).
 * Enforces metacognitive self-rubric grading before AI/final scoring and can
 * promote Bloom-7 creations directly into Personal Intellectual Memory claims.
 */
export const higherOrderSubmissions = sqliteTable(
  "higher_order_submissions",
  {
    id: text("id").primaryKey(),
    stage: text("stage").notNull(), // analyze | evaluate | create
    bloomStageNumber: integer("bloom_stage_number").notNull(), // 5 | 6 | 7
    documentId: text("document_id").references(() => documents.id, {
      onDelete: "set null",
    }),
    courseId: text("course_id").references(() => courses.id, {
      onDelete: "set null",
    }),
    conceptIdsJson: text("concept_ids_json").default("[]").notNull(),
    promptText: text("prompt_text").notNull(),
    rubricJson: text("rubric_json").default("[]").notNull(),
    learnerResponse: text("learner_response").notNull(),
    selfRubricScoresJson: text("self_rubric_scores_json").default("[]").notNull(),
    selfConfidence: integer("self_confidence"), // 1 | 2 | 3
    evaluatedScore: real("evaluated_score").notNull(), // 0.0..1.0
    feedbackMarkdown: text("feedback_markdown").default("").notNull(),
    gradingMode: text("grading_mode").default("self_rubric").notNull(), // ai | self_rubric
    linkedClaimId: text("linked_claim_id").references(() => knowledgeClaims.id, {
      onDelete: "set null",
    }),
    provenanceOrigin: text("provenance_origin").default("human").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("idx_ho_submissions_stage").on(table.stage, table.createdAt),
    index("idx_ho_submissions_doc").on(table.documentId),
  ]
);

/**
 * N-of-1 Personal Learning-Efficacy Self-Experiments.
 * Allows learners to deterministically split concepts 50/50 across Method A vs
 * Method B over 14-30 days and measure real outcome/retention/calibration lift.
 */
export const learningExperiments = sqliteTable(
  "learning_experiments",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    hypothesis: text("hypothesis").default("").notNull(),
    scopeType: text("scope_type").default("global").notNull(), // global | course | document
    scopeId: text("scope_id"),
    methodA: text("method_a").notNull(),
    methodB: text("method_b").notNull(),
    metricTarget: text("metric_target").default("outcome_score").notNull(), // outcome_score | retention_30d | transfer_score | calibration_kappa
    status: text("status").default("running").notNull(), // draft | running | completed
    assignmentSeed: integer("assignment_seed").default(42).notNull(),
    startedAt: integer("started_at").notNull(),
    endedAt: integer("ended_at"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("idx_learning_experiments_status").on(table.status, table.updatedAt),
  ]
);
