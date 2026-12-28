import type { EvalSuite } from "../core";
import { aiLiveLlmSuite } from "./ai-live-llm";
import { aiQualityOfflineSuite } from "./ai-quality";
import { codebaseAuditSuite } from "./codebase-audit";
import { learningEfficacySuite } from "./learning-efficacy";
import { engineeringSuite } from "./engineering";
import { functionalSuite } from "./functional";
import { performanceMicroSuite, performanceRuntimeSuite } from "./performance";
import { harnessSuite } from "./harness.eval";
import { sandboxSuite } from "./sandbox.eval";
import { studyCoreOfflineSuite } from "./study-core-offline.eval";
import { uxA11ySuite } from "./ux-a11y";

/**
 * Central registry of all PageWise evaluation suites.
 * Execution order matters: `functionalSuite` builds `.next` before `performanceRuntimeSuite` and `uxA11ySuite`.
 * Register new feature eval suites here so they automatically join the unified scorecard.
 */
export const EVAL_SUITES: EvalSuite[] = [
  engineeringSuite,
  codebaseAuditSuite,
  sandboxSuite,
  harnessSuite,
  aiQualityOfflineSuite,
  studyCoreOfflineSuite,
  learningEfficacySuite,
  performanceMicroSuite,
  functionalSuite,
  performanceRuntimeSuite,
  uxA11ySuite,
  aiLiveLlmSuite,
];
