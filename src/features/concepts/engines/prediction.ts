import type { LearnerModelEngine, LearnerModelInput } from "@/core";

export function predictFromKnowledge(
  engine: LearnerModelEngine,
  input: LearnerModelInput,
  targetConceptId: string,
  nowMs: number,
  predict: (pKnow: number) => number
): number {
  const snapshot = engine.estimate({ ...input, nowMs });
  const estimate = snapshot.estimates.find((e) => e.conceptId === targetConceptId);
  return estimate ? predict(estimate.pKnow) : 0.5;
}
