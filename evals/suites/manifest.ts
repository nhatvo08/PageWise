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
    pillar: "architecture",
    minTier: "quick",
    load: () => import("./codebase-audit").then((m) => m.codebaseAuditSuite),
  },
  {
    id: "sandbox",
    name: "Comprehensive Sandbox Security & Bundler Gates",
    pillar: "security",
    minTier: "quick",
    load: () => import("./sandbox.eval").then((m) => m.sandboxSuite),
  },
  {
    id: "harness",
    name: "Agent Harness & 100% Workspace Coverage Gates",
    pillar: "security",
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
    pillar: "learning",
    minTier: "quick",
    load: () =>
      import("./study-core-offline.eval").then((m) => m.studyCoreOfflineSuite),
  },
  {
    id: "sovereignty",
    name: "Knowledge Sovereignty (pwkb-v1, Local-Only Guard & Cascade Purge)",
    pillar: "integrity",
    minTier: "quick",
    load: () => import("./sovereignty.eval").then((m) => m.sovereigntySuite),
  },
  {
    id: "memory",
    name: "Personal Intellectual Memory (Claims, Revisions, Contexts & pwkb-v1 Plugin)",
    pillar: "integrity",
    minTier: "quick",
    load: () => import("./memory.eval").then((m) => m.memorySuite),
  },
  {
    id: "learner-model",
    name: "Longitudinal Learner Model v2 & Research Replay Benchmark",
    pillar: "learning",
    minTier: "quick",
    load: () => import("./learner-model.eval").then((m) => m.learnerModelSuite),
  },
  {
    id: "epistemic",
    name: "Cognitive Augmentation & Independent Thinking Gates",
    pillar: "independence",
    minTier: "quick",
    load: () => import("./epistemic.eval").then((m) => m.epistemicSuite),
  },
  {
    id: "pedagogy-v2",
    name: "Higher-Order Bloom (5-7) & Personal Efficacy Lab (N-of-1)",
    pillar: "learning",
    minTier: "quick",
    load: () => import("./pedagogy-v2.eval").then((m) => m.pedagogyV2Suite),
  },
  {
    id: "learning-efficacy",
    name: "Learning Efficacy & 4 Falsification Tests",
    pillar: "learning",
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
  { id: "plugin-contracts", name: "Document plugin compatibility", pillar: "architecture", minTier: "quick",
    load: () => import("./guardrails").then(m => m.pluginSuite) },
  { id: "privacy-matrix", name: "Privacy and permissions", pillar: "security", minTier: "quick",
    load: () => import("./guardrails").then(m => m.guardSuite) },
  { id: "critical-journeys", name: "Critical study journeys", pillar: "functional", minTier: "quick",
    load: () => import("./journeys").then(m => m.journeySuite) },
  { id: "durability", name: "Migration and restore", pillar: "integrity", minTier: "standard",
    load: () => import("./durability").then(m => m.durabilitySuite) },
  { id: "rag-pipeline", name: "Hybrid RAG and extraction", pillar: "ai_quality", minTier: "quick",
    load: () => import("./pipeline").then(m => m.pipelineSuite) },
  { id: "critical-mutation", name: "Retention mutations", pillar: "engineering", minTier: "quick",
    load: () => import("./mutation").then(m => m.mutationSuite) },
  { id: "repeated-tests", name: "Repeated tests", pillar: "engineering", minTier: "nightly",
    load: () => import("./mutation").then(m => m.stabilitySuite) },
  { id: "document-ingestion", name: "Document fidelity", pillar: "ai_quality", minTier: "quick",
    load: () => import("./ingestion").then(m => m.ingestionSuite) },
  { id: "learning-materials", name: "Material quality", pillar: "ai_quality", minTier: "quick",
    load: () => import("./materials").then(m => m.materialsSuite) },
  { id: "scale", name: "Scale budgets", pillar: "performance", minTier: "nightly",
    load: () => import("./scale").then(m => m.scaleSuite) },
  { id: "learner-study", name: "Learning outcomes", pillar: "learning", minTier: "longitudinal",
    load: () => import("./longitudinal").then(m => m.learningStudy) },
  { id: "independent-study", name: "Independence", pillar: "independence", minTier: "longitudinal",
    load: () => import("./longitudinal").then(m => m.independenceStudy) },
  { id: "ux-study", name: "Usability", pillar: "ux_a11y", minTier: "longitudinal",
    load: () => import("./longitudinal").then(m => m.uxStudy) },
  { id: "learner-cohorts", name: "Synthetic learner replay", pillar: "learning", minTier: "nightly",
    load: () => import("./longitudinal").then(m => m.simulationSuite) },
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
    const suite = await entry.load();
    if (suite.id !== entry.id || suite.minTier !== entry.minTier || suite.pillar !== entry.pillar)
      throw new Error("Eval manifest mismatch " + entry.id);
    suites.push(suite);
  }
  return suites;
}
