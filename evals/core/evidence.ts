import { clampScore, roundNum } from "./scoring";
import type { EvalGate, EvalMetric, EvalSuite, EvalSuiteResult } from "./types";

export class Evidence {
  private readonly start = performance.now();
  readonly metrics: EvalMetric[] = [];
  readonly gates: EvalGate[] = [];
  readonly notes: string[] = [];
  readonly details: Record<string, unknown> = {};
  private incomplete = false;

  constructor(private readonly suite: EvalSuite) {}

  metric(id: string, value: number, unit = "ratio", direction: EvalMetric["direction"] = "neutral") {
    if (!Number.isFinite(value)) throw new Error(`Non-finite measurement: ${id}`);
    const metric: EvalMetric = { id, label: id.replaceAll("_", " "), value: roundNum(value, 6), unit, direction };
    this.metrics.push(metric);
    return metric;
  }

  check(id: string, passed: boolean, details = "", severity: EvalGate["severity"] = "hard") {
    this.gates.push({ id, label: id.replaceAll("_", " "), passed, severity, details });
  }

  target(id: string, value: number, threshold: number, direction: "higher" | "lower" = "higher", severity: EvalGate["severity"] = "soft") {
    const m = this.metric(id, value, "ratio", direction);
    m.target = (direction === "higher" ? "≥ " : "≤ ") + threshold;
    m.warnDelta = 0.02;
    m.failDelta = 0.05;
    this.check(id, direction === "higher" ? value >= threshold : value <= threshold, m.value + " / " + m.target, severity);
  }

  missing(reason: string) {
    this.incomplete = true;
    this.notes.push(reason);
  }

  finish(): EvalSuiteResult {
    const { id, name, pillar, minTier } = this.suite;
    const { metrics, gates, notes, details } = this;
    const failures = gates.filter(g => !g.passed);
    const status = failures.some(g => g.severity === "hard") ? "fail" :
      this.incomplete ? "inconclusive" : failures.length ? "warn" : "pass";
    return { suiteId: id, name, pillar, minTier, metrics, gates, notes, details, status,
      durationMs: Math.round(performance.now() - this.start),
      score: gates.length ? clampScore(100 * (1 - failures.length / gates.length)) : null };
  }
}

export const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
export const rate = <T>(rows: T[], test: (row: T) => boolean) => rows.filter(test).length / rows.length;
