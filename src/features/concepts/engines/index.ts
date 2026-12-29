import { learnerModelRegistry, type LearnerModelEngine } from "@/core";
import { heuristicV1Engine } from "./heuristic-v1-engine";
import { graphBayesianV2Engine } from "./graph-bayesian-engine";

export const DEFAULT_LEARNER_ENGINE_ID = "graph-bayesian-v2";

export function ensureBuiltinLearnerEnginesRegistered(): void {
  if (!learnerModelRegistry.has(heuristicV1Engine.id)) {
    learnerModelRegistry.register(heuristicV1Engine);
  }
  if (!learnerModelRegistry.has(graphBayesianV2Engine.id)) {
    learnerModelRegistry.register(graphBayesianV2Engine);
  }
}

export function getLearnerModelEngine(engineId?: string): LearnerModelEngine {
  ensureBuiltinLearnerEnginesRegistered();
  const requested = engineId?.trim() || DEFAULT_LEARNER_ENGINE_ID;
  return (
    learnerModelRegistry.get(requested) ??
    learnerModelRegistry.require(DEFAULT_LEARNER_ENGINE_ID)
  );
}

export function listLearnerModelEngines(): Array<{
  id: string;
  name: string;
  version: string;
  description: string;
}> {
  ensureBuiltinLearnerEnginesRegistered();
  return learnerModelRegistry.list().map((e) => ({
    id: e.id,
    name: e.name,
    version: e.version,
    description: e.description,
  }));
}

export { classifyMisconceptionCategory, aggregateRecurringErrors } from "./error-taxonomy";
export { heuristicV1Engine } from "./heuristic-v1-engine";
export { graphBayesianV2Engine } from "./graph-bayesian-engine";
