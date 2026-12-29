export type EvalTier = "quick" | "standard" | "deep" | "nightly" | "release" | "longitudinal";
export type EvalStatus = "pass" | "fail" | "warn" | "skip" | "inconclusive";

export type PillarId =
  | "engineering"
  | "architecture"
  | "security"
  | "integrity"
  | "learning"
  | "independence"
  | "functional"
  | "ai_quality"
  | "performance"
  | "ux_a11y";

export type MetricDirection = "higher" | "lower" | "neutral";

export type DeltaMode = "absolute" | "percent";

export interface EvalMetric {
  id: string;
  label: string;
  value: number;
  unit: string;
  direction: MetricDirection;
  deltaMode?: DeltaMode;
  warnDelta?: number;
  failDelta?: number;
  /** Minimum absolute delta required before percent-mode warn/fail triggers (prevents sub-ms jitter false positives). */
  minAbsDelta?: number;
  target?: string;
}

export interface EvalGate {
  id: string;
  label: string;
  passed: boolean;
  severity: "hard" | "soft";
  details?: string;
  skipped?: boolean;
}

export interface EvalSuiteResult {
  suiteId: string;
  name: string;
  pillar: PillarId;
  minTier: EvalTier;
  status: EvalStatus;
  durationMs: number;
  score: number | null;
  metrics: EvalMetric[];
  gates: EvalGate[];
  notes?: string[];
  details?: Record<string, unknown>;
}

export interface EvalRunContext {
  rootDir: string;
  tier: EvalTier;
  runId: string;
  outDir: string;
  verbose: boolean;
  selectedPillars?: Set<PillarId>;
  selectedSuites?: Set<string>;
  noBaseline?: boolean;
}

export interface EvalSuite {
  id: string;
  name: string;
  pillar: PillarId;
  minTier: EvalTier;
  description: string;
  run(ctx: EvalRunContext): Promise<EvalSuiteResult>;
}

export interface MetricDelta {
  metricId: string;
  pillar: PillarId;
  label: string;
  unit: string;
  baseline: number;
  current: number;
  delta: number;
  deltaPercent: number | null;
  direction: MetricDirection;
  status: "improved" | "unchanged" | "warn" | "regressed";
  thresholdNote?: string;
}

export interface PillarSummary {
  pillar: PillarId;
  label: string;
  weight: number;
  status: EvalStatus;
  score: number | null;
  hardGatesPassed: number;
  hardGatesTotal: number;
  softGatesPassed: number;
  softGatesTotal: number;
  durationMs: number;
  suites: EvalSuiteResult[];
}

export interface EvalRunReport {
  schemaVersion: 1;
  runId: string;
  timestamp: string;
  gitCommit: string;
  gitBranch: string;
  gitDirty: boolean;
  nodeVersion: string;
  platform: string;
  tier: EvalTier;
  status: EvalStatus;
  overallScore: number | null;
  durationMs: number;
  hardGateFailures: string[];
  regressionFailures: string[];
  regressionWarnings: string[];
  pillars: Record<PillarId, PillarSummary>;
  deltas: MetricDelta[];
  coverage: {
    planned: number;
    completed: number;
    partial: boolean;
    outOfTier: string[];
    missing: string[];
    skippedGates: string[];
    unbaselined: string[];
    scoredWeight: number;
  };
  baselineCommit: string | null;
  baselineDisabled: boolean;
}

export interface BaselineMetricEntry {
  pillar: PillarId;
  label: string;
  value: number;
  unit: string;
  direction: MetricDirection;
}

export interface BaselineFile {
  schemaVersion: 1;
  updatedAt: string;
  gitCommit: string;
  gitBranch: string;
  tierCoverage: EvalTier[];
  overallScore: number | null;
  pillarScores: Partial<Record<PillarId, number>>;
  metrics: Record<string, BaselineMetricEntry>;
}

export interface HistoryRecord {
  timestamp: string;
  gitCommit: string;
  gitBranch: string;
  tier: EvalTier;
  status: EvalStatus;
  overallScore: number | null;
  pillarScores: Partial<Record<PillarId, number>>;
  keyMetrics: Record<string, number>;
}
