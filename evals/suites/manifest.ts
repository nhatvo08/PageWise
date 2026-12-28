import type { EvalSuite, EvalTier, PillarId } from "../core";

export interface EvalSuiteManifestEntry {
  id: string;
  name: string;
  pillar: PillarId;
  minTier: EvalTier;
  load: () => Promise<EvalSuite>;
}

/**
 * Lazy-loading suite manifest used by the CLI so targeted runs
 * (e.g. `npm run eval:codebase`) avoid importing heavy runtime dependencies
 * like Playwright, SQLite, or PDF/Office libraries.
 * Keep in sync with `evals/suites/index.ts`.
 */
export const EVAL_SUITE_MANIFEST: EvalSuiteManifestEntry[] = [
  {
    id: "engineering-health",
    name: "Engineering & Architecture Health",
    pillar: "engineering",
    minTier: "quick",
    load: () => import("./engineering").then((m) => m.engineeringSuite),
  },
  {
    id: "codebase-audit",
    name: "Codebase Cleanliness & Anti-Bloat Audit",
    pillar: "engineering",
    minTier: "quick",
    load: () => import("./codebase-audit").then((m) => m.codebaseAuditSuite),
  },
  {
    id: "sandbox",
    name: "Comprehensive Sandbox Security & Bundler Gates",
    pillar: "engineering",
    minTier: "quick",
    load: () => import("./sandbox.eval").then((m) => m.sandboxSuite),
  },
  {
    id: "harness",
    name: "Agent Harness & 100% Workspace Coverage Gates",
    pillar: "engineering",
    minTier: "quick",
    load: () => import("./harness.eval").then((m) => m.harnessSuite),
  },
  {
    id: "ai-quality-offline",
    name: "AI, RAG & Artifact Quality (Offline)",
    pillar: "ai_quality",
    minTier: "quick",
    load: () => import("./ai-quality").then((m) => m.aiQualityOfflineSuite),
  },
  {
    id: "study-core-offline",
    name: "Deterministic 0-AI Study Core & Two-Way Flywheel Gates",
    pillar: "ai_quality",
    minTier: "quick",
    load: () =>
      import("./study-core-offline.eval").then((m) => m.studyCoreOfflineSuite),
  },
  {
    id: "learning-efficacy",
    name: "Learning Efficacy & 4 Falsification Tests",
    pillar: "ai_quality",
    minTier: "quick",
    load: () =>
      import("./learning-efficacy").then((m) => m.learningEfficacySuite),
  },
  {
    id: "performance-micro",
    name: "Performance Micro-Benchmarks",
    pillar: "performance",
    minTier: "quick",
    load: () => import("./performance").then((m) => m.performanceMicroSuite),
  },
  {
    id: "functional-e2e",
    name: "Functional Build, Smoke & E2E Journeys",
    pillar: "functional",
    minTier: "standard",
    load: () => import("./functional").then((m) => m.functionalSuite),
  },
  {
    id: "performance-runtime",
    name: "Runtime Performance & Bundle Budgets",
    pillar: "performance",
    minTier: "standard",
    load: () => import("./performance").then((m) => m.performanceRuntimeSuite),
  },
  {
    id: "ux-a11y",
    name: "UI/UX Regressions & WCAG Accessibility",
    pillar: "ux_a11y",
    minTier: "standard",
    load: () => import("./ux-a11y").then((m) => m.uxA11ySuite),
  },
  {
    id: "ai-live-llm",
    name: "Live LLM Quality & Judge Rubric",
    pillar: "ai_quality",
    minTier: "deep",
    load: () => import("./ai-live-llm").then((m) => m.aiLiveLlmSuite),
  },
];

export async function loadEvalSuites(opts?: {
  selectedPillars?: Set<PillarId>;
  selectedSuites?: Set<string>;
  tier?: EvalTier;
}): Promise<EvalSuite[]> {
  const suites: EvalSuite[] = [];
  for (const entry of EVAL_SUITE_MANIFEST) {
    if (opts?.selectedPillars && !opts.selectedPillars.has(entry.pillar)) {
      continue;
    }
    if (opts?.selectedSuites && !opts.selectedSuites.has(entry.id)) {
      continue;
    }
    suites.push(await entry.load());
  }
  return suites;
}
