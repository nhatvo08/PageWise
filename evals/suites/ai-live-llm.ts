import { z } from "zod";
import { saveAppSettings } from "@/features/settings/server";
import { EVAL_BUDGETS, LIVE_LLM_DEFAULTS } from "../config";
import { clampScore, type EvalSuite } from "../core";
import { Evidence, mean, rate } from "../core/evidence";
import { isolated } from "../core/isolated";
import { complete, configureModel, deterministic, interval, judgePrompt, judgeScore } from "../core/live";
import { LIVE_LLM_GOLDEN_CASES, type LiveLlmEvalCase } from "../datasets/live-llm-golden";
import { answerSchema, calibrationExamples, calibrationSchema, liveRag } from "../datasets/live-rag";
import { liveDecisions } from "../datasets/live-decisions";
import { observations } from "../datasets/studies";
import { gradeAnswer, retrieveCorpus } from "./pipeline";

type Sample = {
  id: string;
  category: string;
  locale: string;
  ok: boolean;
  score: number | null;
  tokens: number;
  cost: number | null;
  first: number;
  ms: number;
  retry: boolean;
  fallback: boolean;
  cached: number | undefined;
};

function summarize(e: Evidence, rows: Sample[], judge: boolean) {
  const quality = EVAL_BUDGETS.aiQuality;
  const success = (r: Sample) => r.ok && (!judge || (r.score ?? 0) >= 4);
  const scores = rows.flatMap(r => r.score === null ? [] : [r.score]);
  const det = rate(rows, r => r.ok);
  const detMetric = e.metric("ai.live.deterministic_pass_rate", det, "ratio", "higher");
  Object.assign(detMetric, { warnDelta: .05, failDelta: .15, target: ">= " + quality.minLiveLlmPassRate });
  e.check("ai.live.det_pass_rate", det >= quality.minLiveLlmPassRate);
  if (judge && scores.length !== rows.length) e.missing("Missing or invalid judge results.");
  if (judge && scores.length) {
    const avg = mean(scores);
    const metric = e.metric("ai.live.judge_mean_score", avg, "/5", "higher");
    Object.assign(metric, { warnDelta: .25, failDelta: .6, target: ">= " + quality.minLiveLlmJudgeScore });
    e.check("ai.live.judge_score", avg >= quality.minLiveLlmJudgeScore);
    if (scores.length >= 2) for (const [name, value] of Object.entries(interval(scores))) {
      e.metric("ai.live.judge_" + name, value, "/5");
    }
  }
  const latency = e.metric("ai.live.avg_latency_ms", mean(rows.map(r => r.ms)), "ms", "lower");
  Object.assign(latency, { deltaMode: "percent", warnDelta: 35 });
  e.metric("ai.live.ttft_ms", mean(rows.map(r => r.first)), "ms", "lower");
  e.metric("ai.live.retry_rate", rate(rows, r => r.retry));
  e.metric("ai.live.fallback_rate", rate(rows, r => r.fallback));
  const known = rows.filter(r => r.cached !== undefined);
  if (known.length) e.metric("ai.live.prompt_cache_hit_rate", rate(known, r => !!r.cached));
  const groups = ["all", "vi", "en", ...new Set(rows.map(r => r.category))];
  for (const key of groups) {
    const group = rows.filter(r => key === "all" || r.category === key || r.locale === key);
    if (!group.length) continue;
    const prefix = "ai.live." + key + ".";
    const passed = group.filter(success).length;
    e.metric(prefix + "samples", group.length, "tasks");
    e.metric(prefix + "success", passed / group.length);
    e.metric(prefix + "tokens", mean(group.map(r => r.tokens)), "tokens/task");
    e.metric(prefix + "duration", mean(group.map(r => r.ms)), "ms");
    if (group.every(r => r.cost !== null)) {
      const cost = group.reduce((s, r) => s + r.cost!, 0);
      e.metric(prefix + "cost", cost, "USD");
      if (passed) e.metric(prefix + "cost_per_success", cost / passed, "USD/task", "lower");
      const hours = Number(process.env.EVAL_STUDY_HOURS);
      if (key === "all" && hours > 0) e.metric(prefix + "cost_per_hour", cost / hours, "USD/h");
    }
  }
  e.details.samples = rows;
  return clampScore(judge ? det * 50 + (scores.length ? mean(scores) * 10 : 0) : det * 100);
}

export const aiLiveLlmSuite: EvalSuite = {
  id: "ai-live-llm", name: "Live LLM and calibrated judge", pillar: "ai_quality", minTier: "deep",
  description: "Live grounded QA, learning materials, human calibration, repeat variance and cost by task.",
  async run(ctx) {
    const e = new Evidence(this);
    if (!process.env.EVAL_LLM_PROVIDER || !process.env.EVAL_LLM_MODEL ||
      (!process.env.EVAL_LLM_API_KEY && process.env.EVAL_LLM_PROVIDER !== "openai-compatible")) {
      e.notes.push("Live quality unverified. Set EVAL_LLM_PROVIDER, EVAL_LLM_MODEL and EVAL_LLM_API_KEY.");
      e.gates.push({ id: "ai.live.configured", label: "Live provider configured", severity: "soft", skipped: true, passed: false });
      return { ...e.finish(), status: "skip", score: null };
    }
    try {
      return await isolated(async () => {
        const budget = z.coerce.number().int().positive().parse(process.env.EVAL_MAX_TOKENS ?? LIVE_LLM_DEFAULTS.maxTotalTokensBudget);
        const repeats = z.coerce.number().int().min(1).max(10).parse(process.env.EVAL_REPEATS ?? (ctx.tier === "deep" ? 2 : 3));
        const useJudge = process.env.EVAL_DISABLE_JUDGE !== "1";
        const calibration = useJudge ? observations("EVAL_HUMAN_FILE", calibrationSchema) : null;
        const input = Number(process.env.EVAL_INPUT_USD_PER_MILLION || NaN);
        const output = Number(process.env.EVAL_OUTPUT_USD_PER_MILLION || NaN);
        const priced = Number.isFinite(input + output) && input >= 0 && output >= 0;
        if (!priced) e.notes.push("Task cost unavailable. Provide both USD per million token rates.");
        // Retrieve before configuring providers so ingestion can never cause background embedding requests.
        const corpus = await retrieveCorpus(ctx.tier === "release" ? "release" : "quick");
        const selected = ["en", "vi", "negative", "cross", "multi"].map(category =>
          corpus.find(r => r.q.category === category && (ctx.tier !== "release" || r.q.split === "holdout"))!);
        const tasks: LiveLlmEvalCase[] = [...LIVE_LLM_GOLDEN_CASES, ...selected.map(r => liveRag(r.q, r.hits)), ...liveDecisions];
        const endpoint = configureModel("EVAL_LLM");
        const separate = process.env.EVAL_JUDGE_MODEL || process.env.EVAL_JUDGE_PROVIDER ||
          process.env.EVAL_JUDGE_BASE_URL || process.env.EVAL_JUDGE_API_KEY;
        const judge = useJudge && separate ? configureModel("EVAL_JUDGE") : endpoint;
        saveAppSettings({ aiMaxRetries: 0 });
        e.notes.push("Model " + endpoint.label + (useJudge ? " / judge " + judge.label : " / judge disabled"));
        e.details.model = endpoint.label;
        e.details.judge = useJudge ? judge.label : null;
        if (!useJudge) e.missing("Judge disabled.");
        if (!calibration && useJudge) {
          e.notes.push("Judge agreement unverified. EVAL_HUMAN_FILE not supplied.");
          if (ctx.tier === "release") e.missing("Release requires manual calibration.");
        }
        let total = 0;
        const rows: Sample[] = [];
        const grade = async (tc: LiveLlmEvalCase, text: string) => {
          if (total >= budget || !useJudge) return null;
          const result = await complete(judge, tc, judgePrompt(tc, text), true, budget - total);
          total += result.usage.totalTokens!;
          return judgeScore(result.text);
        };
        if (calibration) {
          const differences = [];
          for (const [i, sample] of calibrationExamples.entries()) {
            const score = await grade(tasks[0], sample);
            if (score !== null) differences.push(Math.abs(score - calibration.scores[i]));
          }
          if (differences.length !== calibrationExamples.length) e.missing("Incomplete judge calibration.");
          if (differences.length) {
            e.metric("ai.live.agreement", rate(differences, d => d === 0));
            e.metric("ai.live.human_mae", mean(differences), "/5", "lower");
          }
        }
        const answers = [];
        for (let round = 0; round < repeats; round++) for (const tc of tasks) {
          if (total >= budget) break;
          const r = await complete(endpoint, tc, tc.prompt, false, budget - total);
          const { inputTokens, outputTokens, totalTokens, inputTokenDetails } = r.usage;
          total += totalTokens!;
          let ok = deterministic(tc, r.text);
          const rag = selected.find(row => row.q.id === tc.id);
          if (rag) {
            const answer = ok ? answerSchema.safeParse(JSON.parse(r.text)).data : undefined;
            const grade = gradeAnswer(rag.q, answer ?? { text: "", citations: [] }, rag.hits);
            answers.push({ ...grade, positive: rag.q.answerable });
            ok = grade.correct && (rag.q.answerable ? grade.citationCorrect && grade.complete && grade.faithful : grade.abstained);
          }
          const score = await grade(tc, r.text);
          rows.push({ id: tc.id, locale: tc.locale, category: tc.category, ok, score, tokens: totalTokens!,
            first: r.first, ms: r.ms, retry: r.attempts > 1, fallback: r.fallback,
            cached: inputTokenDetails?.cacheReadTokens,
            cost: priced && inputTokens !== undefined && outputTokens !== undefined ?
              (input * inputTokens + output * outputTokens) / 1e6 : null });
        }
        if (rows.length !== repeats * tasks.length || total > budget) e.missing("Token budget truncated the planned evaluation or was exceeded.");
        e.metric("ai.live.total_tokens", total, "tokens");
        e.metric("ai.live.planned", repeats * tasks.length, "tasks");
        const decisions = rows.filter(row => row.category === "agent");
        if (decisions.length) e.target("ai.live.agent.decision_accuracy", rate(decisions, r => r.ok), 1, "higher", "hard");
        const graphs = rows.filter(row => row.category === "concept_graph");
        if (graphs.length) e.target("ai.live.concept_graph.exact", rate(graphs, r => r.ok), 1);
        const pos = answers.filter(a => a.positive);
        const neg = answers.filter(a => !a.positive);
        if (pos.length) {
          for (const key of ["correct", "faithful", "citationCorrect", "complete", "relevant", "instructions"] as const)
            e.target("ai.live.answer." + key, rate(pos, a => a[key]), ["correct", "complete", "relevant"].includes(key) ? .95 : .98);
          e.target("ai.live.answer.unsupported", rate(pos, a => !a.faithful && !a.abstained), .02, "lower");
        }
        if (neg.length) e.target("ai.live.answer.abstention", rate(neg, a => a.abstained), .95);
        const score = rows.length ? summarize(e, rows, useJudge) : null;
        return { ...e.finish(), score };
      });
    } catch {
      e.check("ai.live.runtime", false, "Invalid settings, provider response, timeout or incomplete usage. No request body logged.");
      return e.finish();
    }
  },
};
