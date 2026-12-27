import type { EvalTier, PillarId } from "./core/types";

export const PILLAR_ORDER: PillarId[] = [
  "engineering",
  "functional",
  "ai_quality",
  "performance",
  "ux_a11y",
];

export const PILLAR_META: Record<
  PillarId,
  { label: string; shortLabel: string; weight: number }
> = {
  engineering: {
    label: "Engineering & Architecture",
    shortLabel: "Engineering",
    weight: 0.2,
  },
  functional: {
    label: "Functional & E2E Reliability",
    shortLabel: "Functional",
    weight: 0.25,
  },
  ai_quality: {
    label: "AI, RAG & Artifact Quality",
    shortLabel: "AI Quality",
    weight: 0.25,
  },
  performance: {
    label: "Performance & Budgets",
    shortLabel: "Performance",
    weight: 0.15,
  },
  ux_a11y: {
    label: "UI/UX & Accessibility",
    shortLabel: "UX & A11y",
    weight: 0.15,
  },
};

export const TIER_ORDER: Record<EvalTier, number> = {
  quick: 1,
  standard: 2,
  deep: 3,
};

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
  maxCases: 6,
  timeoutMsPerCase: 45_000,
  maxTotalTokensBudget: 40_000,
} as const;
