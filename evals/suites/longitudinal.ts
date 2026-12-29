import { computeEce, benchmarkLearnerEngines } from "@/features/concepts/server";
import type { EvalSuite } from "../core";
import { Evidence, mean, rate } from "../core/evidence";
import { observations, studySchema, uxSchema, type Profile } from "../datasets/studies";

type Attempt = Profile["observations"][number];
const independent = (a: Attempt) => !a.hint && !a.revealed;
const success = (a: Attempt) => a.correct;
const squareError = (a: Attempt) => (a.prediction - Number(a.correct)) ** 2;

// Rank-sum AUC with half credit for ties. A single-class cohort is undefined.
export function auc(rows: Pick<Attempt, "prediction" | "correct">[]) {
  const sorted = rows.slice().sort((a, b) => a.prediction - b.prediction);
  let negatives = 0, wins = 0;
  for (let i = 0; i < sorted.length;) {
    let j = i, positives = 0;
    while (j < sorted.length && sorted[i].prediction === sorted[j].prediction) positives += Number(sorted[j++].correct);
    const tied = j - i - positives;
    wins += positives * (negatives + tied / 2);
    negatives += tied;
    i = j;
  }
  return negatives && negatives < rows.length ? wins / (negatives * (rows.length - negatives)) : null;
}

function cohort(e: Evidence, profiles: Profile[], prefix: string) {
  const gains = profiles.map(p => p.post - p.pre);
  const hours = profiles.reduce((s, p) => s + p.minutes, 0) / 60;
  const rows = profiles.flatMap(p => p.observations).filter(independent);
  e.metric(prefix + ".profiles", profiles.length, "profiles");
  e.metric(prefix + ".gain", mean(gains));
  e.metric(prefix + ".gain_per_hour", mean(gains) * profiles.length / hours, "gain/h");
  e.metric(prefix + ".review_debt", mean(profiles.map(p => p.reviewDebt)), "cards");
  const mastered = profiles.map(p => p.observations.find(a => a.verifiedBefore)?.day).filter(x => x !== undefined);
  if (mastered.length) e.metric(prefix + ".time_to_mastery", mean(mastered), "days");
  const durable = profiles.filter(p => p.observations.some(a => a.day >= 30 && independent(a) && a.transfer && a.correct && a.explanation >= 4));
  e.metric(prefix + ".durable_independent_per_hour", durable.length / hours, "units/h");
  const bucket = (id: string, list: Attempt[], test = success) => {
    e.metric(prefix + "." + id + "_n", list.length, "attempts");
    if (list.length) e.metric(prefix + "." + id, rate(list, test));
    else if (prefix === "observed") e.missing("No eligible observations for " + id);
  };
  for (const day of [1, 7, 30, 90]) {
    const first = profiles.flatMap(p => p.observations.filter(a => independent(a) && a.day === day).slice(0, 1));
    bucket("retention_d" + day, first);
  }
  bucket("transfer", rows.filter(a => a.transfer));
  if (prefix !== "observed") return;
  const repeated = profiles.flatMap(p => {
    const attempts = p.observations.filter(independent);
    const first = attempts.findIndex(a => a.misconception);
    return first < 0 ? [] : attempts.slice(first + 1);
  });
  bucket("misconception_recurrence", repeated, a => a.misconception);
  bucket("false_mastery", rows.filter(a => a.verifiedBefore), a => !a.correct);
  bucket("prerequisite_recall", rows.filter(a => a.missingPrerequisite), a => a.detectedPrerequisite);
  for (const level of ["remember", "understand", "apply", "analyze", "evaluate", "create"]) {
    bucket(level, rows.filter(a => a.bloom === level));
  }
  if (!rows.length) return;
  const aucRoc = auc(rows);
  if (aucRoc === null) e.missing("AUC requires both outcomes");
  else e.metric("observed.auc_roc", aucRoc);
  const pairs = rows.map(a => ({ prob: a.prediction, label: a.correct ? 1 as const : 0 as const }));
  e.metric("observed.ece", computeEce(pairs));
  e.metric("observed.confidence_ece", computeEce(rows.map((a, i) => ({ ...pairs[i], prob: a.confidence }))));
  e.metric("observed.brier", mean(rows.map(squareError)));
  e.metric("observed.cold_start_brier", mean(profiles.flatMap(p => p.observations.filter(independent).slice(0, 1)).map(squareError)));
  const late = rows.filter(a => a.day >= 30), early = rows.filter(a => a.day < 30);
  if (late.length && early.length) e.metric("observed.brier_drift", mean(late.map(squareError)) - mean(early.map(squareError)));
}

export const learningStudy: EvalSuite = {
  id: "learner-study", name: "Consented longitudinal learning", minTier: "longitudinal", pillar: "learning",
  description: "Pre/post, retention, calibration, cold start and transfer split by learning method.",
  async run() {
    const e = new Evidence(this);
    const data = observations("EVAL_STUDY_FILE", studySchema);
    if (!data?.profiles.length) e.missing("Set EVAL_STUDY_FILE to consented observations.");
    else {
      cohort(e, data.profiles, "observed");
      for (const method of ["reading", "ai", "active_recall"]) {
        const group = data.profiles.filter(p => p.method === method);
        if (group.length) cohort(e, group, method);
      }
      e.notes.push("Descriptive, paired pre/post observations. Group differences alone do not establish causal benefit.");
    }
    return e.finish();
  },
};

export const independenceStudy: EvalSuite = {
  id: "independent-study", name: "Independent performance", minTier: "longitudinal", pillar: "independence",
  description: "Hints, reveals, explanation, counterarguments and delayed independent transfer.",
  async run() {
    const e = new Evidence(this);
    const all = observations("EVAL_STUDY_FILE", studySchema)?.profiles.flatMap(p => p.observations) ?? [];
    const solo = all.filter(independent);
    const transfer = solo.filter(a => a.transfer && a.day >= 7);
    if (!transfer.length) e.missing("Independent transfer observations at D7+ required.");
    if (all.length) {
      e.metric("independent.hint_dependency", rate(all, a => a.hint));
      e.metric("independent.answer_reveal", rate(all, a => a.revealed));
      e.metric("independent.attempts", solo.length, "attempts");
    }
    if (solo.length) {
      e.metric("independent.success", rate(solo, success));
      e.metric("independent.self_explanation", mean(solo.map(a => a.explanation)), "/5");
      e.metric("independent.error_detection", rate(solo, a => a.foundError));
      e.metric("independent.counterargument", mean(solo.map(a => a.counterargument)), "/5");
      e.metric("independent.assumptions", rate(solo, a => a.foundAssumption));
    }
    if (transfer.length) e.metric("independent.transfer_d7_plus", rate(transfer, success));
    return e.finish();
  },
};

export const uxStudy: EvalSuite = {
  id: "ux-study", name: "Human usability observations", minTier: "longitudinal", pillar: "ux_a11y",
  description: "Task completion, discoverability, recovery, effort and human ratings.",
  async run() {
    const e = new Evidence(this);
    const rows = observations("EVAL_UX_FILE", uxSchema)?.tasks ?? [];
    if (new Set(rows.map(a => a.task)).size < 7 || new Set(rows.map(a => a.locale)).size < 2)
      e.missing("EVAL_UX_FILE requires seven tasks and both locales.");
    if (rows.length) {
      e.metric("ux.study.n", rows.length, "tasks");
      for (const key of ["success", "discovered", "keyboard"] as const) e.metric("ux.study." + key, rate(rows, a => a[key]));
      for (const key of ["seconds", "familiarizationSeconds", "mistakes", "satisfaction", "load", "consistency", "localization"] as const)
        e.metric("ux.study." + key, mean(rows.map(a => a[key])), key.toLowerCase().includes("seconds") ? "s" : key === "mistakes" ? "errors" : "/5");
      const errors = rows.filter(a => a.mistakes);
      if (errors.length) e.metric("ux.study.recovery", rate(errors, a => a.recovered));
      for (const task of new Set(rows.map(a => a.task))) e.metric("ux.study.success_" + task, rate(rows.filter(a => a.task === task), a => a.success));
    }
    return e.finish();
  },
};

export const simulationSuite: EvalSuite = {
  id: "learner-cohorts", name: "Synthetic repeated learner replay", minTier: "nightly", pillar: "learning",
  description: "Macro averages across 167 independent deterministic cohort seeds.",
  async run() {
    const e = new Evidence(this);
    const cohorts = Array.from({ length: 167 }, (_, i) => benchmarkLearnerEngines(["graph-bayesian-v2"], 9000 + i));
    const profiles = cohorts.reduce((sum, c) => sum + c.cohortSize, 0);
    e.metric("simulation.profiles", profiles, "profiles");
    e.check("simulation.sample", profiles >= 1000);
    for (const key of ["aucRoc", "brierScore", "ece", "prereqRootCauseRecall"] as const) {
      const values = cohorts.map(c => c.results[0][key]);
      const avg = mean(values);
      e.metric("simulation." + key, avg);
      e.metric("simulation." + key + "_sd", Math.sqrt(mean(values.map(v => (v - avg) ** 2))));
    }
    return e.finish();
  },
};
