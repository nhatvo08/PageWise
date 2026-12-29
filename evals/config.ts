import type { EvalTier, PillarId } from "./core/types";

export const PILLAR_ORDER: PillarId[] = [
  "engineering", "architecture", "functional", "security", "integrity",
  "ai_quality", "learning", "independence", "performance", "ux_a11y",
];

export const PILLAR_META: Record<PillarId, { label: string; shortLabel: string; weight: number }> = {
  engineering: { label: "Engineering Quality", shortLabel: "Engineering", weight: 0.10 },
  architecture: { label: "Architecture & Maintenance", shortLabel: "Architecture", weight: 0.10 },
  functional: { label: "Functional Reliability", shortLabel: "Functional", weight: 0.10 },
  security: { label: "Security & Privacy", shortLabel: "Security", weight: 0.10 },
  integrity: { label: "Data Integrity & Longevity", shortLabel: "Integrity", weight: 0.10 },
  ai_quality: { label: "AI & RAG Quality", shortLabel: "AI Quality", weight: 0.15 },
  learning: { label: "Learning Efficacy", shortLabel: "Learning", weight: 0.15 },
  independence: { label: "Cognitive Independence", shortLabel: "Independence", weight: 0.05 },
  performance: { label: "Performance & Efficiency", shortLabel: "Performance", weight: 0.07 },
  ux_a11y: { label: "UX & Accessibility", shortLabel: "UX & A11y", weight: 0.08 },
};

export const TIER_ORDER: Record<EvalTier, number> = {
  quick: 1, standard: 2, deep: 3, nightly: 4, release: 5, longitudinal: 6,
};

export const RELEASE_MIN_SCORE = 90;

/**
 * Central quality thresholds & budgets for PageWise.
 * Adjust deliberately via PRs; do not loosen gates without documented justification.
 */
export const EVAL_BUDGETS = {
  engineering: {
    maxLintErrors: 0,
    maxLintWarningsSoft: 40,
    maxOversizedFilesSoft: 25,
    maxLineTarget: 450,
    maxI18nMissingKeys: 0,
  },
  codebase: {
    maxFileLoc: 450,
    nearLimitFileLoc: 350,
    maxFunctionLoc: 150,
    maxComponentLoc: 250,
    maxCyclomatic: 35,
    maxApiRouteLoc: 150,
    maxExplicitAnyHard: 0,
    maxTsSuppressionsHard: 0,
    maxUnusedDependenciesHard: 0,
    maxRawReactMarkdownHard: 0,
    maxFeaturesMissingBarrelHard: 0,
    maxDeadFilesHard: 5,
    maxDeadFilesSoft: 0,
    maxDuplicationPercentHard: 2.0,
    maxDuplicationPercentSoft: 1.0,
    maxRuntimeCyclesSoft: 4,
    maxUnusedValueExportsSoft: 320,
    maxBloatedFunctionsSoft: 310,
    maxHighComplexityFunctionsSoft: 135,
    maxBloatedApiRoutesSoft: 8,
    maxEslintDisablesSoft: 40,
  },
  aiQuality: {
    minRagRecallAt5: 0.9,
    minRagMrr: 0.85,
    minRagGroundedAnchorRate: 0.85,
    minJsonRepairPassRate: 1.0,
    minMermaidSanitizePassRate: 1.0,
    minOfficeQaPassRate: 1.0,
    minLiveLlmPassRate: 0.8,
    minLiveLlmJudgeScore: 3.8,
  },
  performance: {
    maxCanvasGroupScanMs: 15,
    maxCanvasPanCullingMs: 30,
    maxRagQueryP95Ms: 80,
    maxFsrsBatchMs: 25,
    maxNextStaticJsKb: 16500,
    maxServerColdStartMs: 15000,
    maxApiHealthP95Ms: 250,
  },
  uxA11y: {
    maxConsoleErrors: 0,
    maxPageErrors: 0,
    maxHorizontalOverflowRoutes: 0,
    maxAxeCriticalViolations: 0,
    maxAxeSeriousViolations: 0,
    maxAxeModerateSoft: 10,
  },
} as const;

export const LIVE_LLM_DEFAULTS = {
  timeoutMsPerCase: 45_000,
  maxTotalTokensBudget: 40_000,
} as const;
