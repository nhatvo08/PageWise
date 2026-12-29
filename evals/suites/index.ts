import { scaleSuite } from "./scale";
import { learningStudy } from "./longitudinal";
import { independenceStudy } from "./longitudinal";
import { uxStudy } from "./longitudinal";
import { simulationSuite } from "./longitudinal";
import { materialsSuite } from "./materials";
import { mutationSuite } from "./mutation";
import { stabilitySuite } from "./mutation";
import { ingestionSuite } from "./ingestion";
import { pipelineSuite } from "./pipeline";
import { pluginSuite } from "./guardrails";
import { guardSuite } from "./guardrails";
import { journeySuite } from "./journeys";
import { durabilitySuite } from "./durability";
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
import { sovereigntySuite } from "./sovereignty.eval";
import { memorySuite } from "./memory.eval";
import { learnerModelSuite } from "./learner-model.eval";
import { epistemicSuite } from "./epistemic.eval";
import { pedagogyV2Suite } from "./pedagogy-v2.eval";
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
  sovereigntySuite,
  memorySuite,
  learnerModelSuite,
  epistemicSuite,
  pedagogyV2Suite,
  learningEfficacySuite,
  performanceMicroSuite,
  functionalSuite,
  performanceRuntimeSuite,
  uxA11ySuite,
  aiLiveLlmSuite,
  scaleSuite,
  learningStudy,
  independenceStudy,
  uxStudy,
  simulationSuite,
  materialsSuite,
  mutationSuite,
  stabilitySuite,
  ingestionSuite,
  pipelineSuite,
  pluginSuite,
  guardSuite,
  journeySuite,
  durabilitySuite,
];
