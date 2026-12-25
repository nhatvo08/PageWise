import { generateText, type LanguageModel } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { extractJsonPayload } from "@/lib/ai/json-repair";
import { EVAL_BUDGETS, LIVE_LLM_DEFAULTS } from "../config";
import {
  clampScore,
  roundNum,
  type EvalGate,
  type EvalMetric,
  type EvalSuite,
} from "../core";
import { LIVE_LLM_GOLDEN_CASES } from "../datasets/live-llm-golden";

type EvalProviderName = "openai" | "google" | "anthropic" | "openai-compatible";

interface JudgeResult {
  groundedness: number;
  accuracy: number;
  instructionFollowing: number;
  overall: number;
  rationale: string;
}

function buildLanguageModel(
  provider: EvalProviderName,
  modelId: string,
  apiKey: string,
  baseUrl?: string
): LanguageModel {
  switch (provider) {
    case "openai":
      return createOpenAI({ apiKey, baseURL: baseUrl })(modelId);
    case "google":
      return createGoogleGenerativeAI({ apiKey, baseURL: baseUrl })(modelId);
    case "anthropic":
      return createAnthropic({ apiKey, baseURL: baseUrl })(modelId);
    case "openai-compatible":
      return createOpenAICompatible({
        name: "eval-openai-compatible",
        apiKey,
        baseURL: baseUrl || "http://127.0.0.1:11434/v1",
      })(modelId);
  }
}

async function gradeWithJudge(
  judgeModel: LanguageModel,
  rubric: string,
  referenceContext: string,
  candidateOutput: string,
  timeoutMs: number
): Promise<{ result: JudgeResult | null; tokens: number }> {
  const prompt = `You are a strict evaluator for an AI study assistant (PageWise).
Grade the candidate output on a 1-5 scale (5 = flawless, 1 = unacceptable) based ONLY on the reference context and rubric.

Reference Context:
${referenceContext}

Rubric:
${rubric}

Candidate Output:
${candidateOutput}

Return ONLY valid JSON matching:
{"groundedness": number, "accuracy": number, "instructionFollowing": number, "overall": number, "rationale": string}`;

  const res = await generateText({
    model: judgeModel,
    temperature: 0,
    maxOutputTokens: 300,
    abortSignal: AbortSignal.timeout(timeoutMs),
    prompt,
  });

  const tokens = res.usage?.totalTokens ?? 0;
  const extracted = extractJsonPayload(res.text, "object");
  if (!extracted) return { result: null, tokens };

  try {
    const parsed = JSON.parse(extracted) as Partial<JudgeResult>;
    if (typeof parsed.overall !== "number") return { result: null, tokens };
    return {
      tokens,
      result: {
        groundedness: Number(parsed.groundedness ?? parsed.overall),
        accuracy: Number(parsed.accuracy ?? parsed.overall),
        instructionFollowing: Number(parsed.instructionFollowing ?? parsed.overall),
        overall: Math.max(1, Math.min(5, parsed.overall)),
        rationale: String(parsed.rationale ?? ""),
      },
    };
  } catch {
    return { result: null, tokens };
  }
}

export const aiLiveLlmSuite: EvalSuite = {
  id: "ai-live-llm",
  name: "Live LLM & Judge Quality Eval",
  pillar: "ai_quality",
  minTier: "deep",
  description:
    "Live LLM evaluation on bilingual golden study cases with deterministic assertions first, LLM-as-a-Judge rubric scoring, and token budget guard.",

  async run() {
    const start = performance.now();
    const provider = process.env.EVAL_LLM_PROVIDER as EvalProviderName | undefined;
    const modelId = process.env.EVAL_LLM_MODEL;
    const apiKey = process.env.EVAL_LLM_API_KEY;
    const baseUrl = process.env.EVAL_LLM_BASE_URL;

    if (!provider || !modelId || (!apiKey && provider !== "openai-compatible")) {
      return {
        suiteId: this.id,
        name: this.name,
        pillar: this.pillar,
        minTier: this.minTier,
        status: "skip",
        durationMs: Math.round(performance.now() - start),
        score: null,
        metrics: [],
        gates: [
          {
            id: "ai.live.configured",
            label: "Live LLM credentials configured",
            passed: true,
            severity: "soft",
            skipped: true,
            details:
              "Set EVAL_LLM_PROVIDER (openai|google|anthropic|openai-compatible), EVAL_LLM_MODEL, and EVAL_LLM_API_KEY to enable Live LLM eval.",
          },
        ],
        notes: [
          "Skipped cleanly because EVAL_LLM_* environment variables are not set.",
        ],
      };
    }

    const model = buildLanguageModel(provider, modelId, apiKey ?? "local", baseUrl);
    const judgeProvider =
      (process.env.EVAL_JUDGE_PROVIDER as EvalProviderName | undefined) ?? provider;
    const judgeModelId = process.env.EVAL_JUDGE_MODEL ?? modelId;
    const judgeApiKey = process.env.EVAL_JUDGE_API_KEY ?? apiKey ?? "local";
    const judgeBaseUrl = process.env.EVAL_JUDGE_BASE_URL ?? baseUrl;
    const useJudge = process.env.EVAL_DISABLE_JUDGE !== "1";
    const judgeModel = useJudge
      ? buildLanguageModel(judgeProvider, judgeModelId, judgeApiKey, judgeBaseUrl)
      : null;

    const maxTokensBudget = Number(
      process.env.EVAL_MAX_TOKENS ?? LIVE_LLM_DEFAULTS.maxTotalTokensBudget
    );
    const timeoutMs = LIVE_LLM_DEFAULTS.timeoutMsPerCase;

    const cases = LIVE_LLM_GOLDEN_CASES.slice(0, LIVE_LLM_DEFAULTS.maxCases);
    let deterministicPassed = 0;
    let totalTokens = 0;
    const latencies: number[] = [];
    const judgeScores: number[] = [];
    const notes: string[] = [];

    for (const tc of cases) {
      if (totalTokens >= maxTokensBudget) {
        notes.push(`Stopped early after reaching token budget (${totalTokens}/${maxTokensBudget}).`);
        break;
      }

      const t0 = performance.now();
      const res = await generateText({
        model,
        temperature: 0.1,
        maxOutputTokens: 700,
        abortSignal: AbortSignal.timeout(timeoutMs),
        prompt: tc.prompt,
      });
      latencies.push(Math.round(performance.now() - t0));
      totalTokens += res.usage?.totalTokens ?? 0;

      const text = res.text ?? "";
      let detOk = true;
      if (tc.deterministicChecks.minLength && text.length < tc.deterministicChecks.minLength) {
        detOk = false;
      }
      if (tc.deterministicChecks.mustBeValidJson) {
        const extracted = extractJsonPayload(text, tc.deterministicChecks.mustBeValidJson);
        if (!extracted) detOk = false;
        else {
          try {
            JSON.parse(extracted);
          } catch {
            detOk = false;
          }
        }
      }
      for (const sub of tc.deterministicChecks.requiredSubstrings ?? []) {
        if (!text.toLowerCase().includes(sub.toLowerCase())) detOk = false;
      }
      for (const pattern of tc.deterministicChecks.requiredRegexes ?? []) {
        if (!new RegExp(pattern, "i").test(text)) detOk = false;
      }

      if (detOk) deterministicPassed += 1;

      if (judgeModel && totalTokens < maxTokensBudget) {
        const judged = await gradeWithJudge(
          judgeModel,
          tc.judgeRubric,
          tc.referenceContext,
          text,
          timeoutMs
        );
        totalTokens += judged.tokens;
        if (judged.result) {
          judgeScores.push(judged.result.overall);
        }
      }
    }

    const evaluated = latencies.length;
    const detPassRate = evaluated > 0 ? roundNum(deterministicPassed / evaluated, 4) : 0;
    const meanJudge =
      judgeScores.length > 0
        ? roundNum(
            judgeScores.reduce((a, b) => a + b, 0) / judgeScores.length,
            2
          )
        : 0;
    const avgLatencyMs =
      latencies.length > 0
        ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
        : 0;

    const gates: EvalGate[] = [
      {
        id: "ai.live.det_pass_rate",
        label: `Live LLM deterministic pass rate >= ${EVAL_BUDGETS.aiQuality.minLiveLlmPassRate}`,
        passed: detPassRate >= EVAL_BUDGETS.aiQuality.minLiveLlmPassRate,
        severity: "hard",
        details: `${deterministicPassed}/${evaluated} passed (${provider}/${modelId})`,
      },
      {
        id: "ai.live.judge_score",
        label: `LLM-as-a-Judge mean score >= ${EVAL_BUDGETS.aiQuality.minLiveLlmJudgeScore}/5`,
        passed: !useJudge || meanJudge >= EVAL_BUDGETS.aiQuality.minLiveLlmJudgeScore,
        severity: "hard",
        skipped: !useJudge,
        details: useJudge ? `${meanJudge}/5 across ${judgeScores.length} cases` : "Judge disabled",
      },
    ];

    const metrics: EvalMetric[] = [
      {
        id: "ai.live.deterministic_pass_rate",
        label: "Live LLM Deterministic Pass Rate",
        value: detPassRate,
        unit: "ratio",
        direction: "higher",
        warnDelta: 0.05,
        failDelta: 0.15,
        target: `>=${EVAL_BUDGETS.aiQuality.minLiveLlmPassRate}`,
      },
      ...(useJudge
        ? [
            {
              id: "ai.live.judge_mean_score",
              label: "Live LLM Judge Mean Score",
              value: meanJudge,
              unit: "/5",
              direction: "higher" as const,
              warnDelta: 0.25,
              failDelta: 0.6,
              target: `>=${EVAL_BUDGETS.aiQuality.minLiveLlmJudgeScore}/5`,
            },
          ]
        : []),
      {
        id: "ai.live.avg_latency_ms",
        label: "Live LLM Avg Latency",
        value: avgLatencyMs,
        unit: "ms",
        direction: "lower",
        deltaMode: "percent",
        warnDelta: 35,
      },
      {
        id: "ai.live.total_tokens",
        label: "Live LLM Total Tokens",
        value: totalTokens,
        unit: "tokens",
        direction: "neutral",
      },
    ];

    const score = clampScore(
      useJudge ? detPassRate * 50 + (meanJudge / 5) * 50 : detPassRate * 100
    );
    const allHardPassed = gates
      .filter((g) => g.severity === "hard" && !g.skipped)
      .every((g) => g.passed);

    return {
      suiteId: this.id,
      name: this.name,
      pillar: this.pillar,
      minTier: this.minTier,
      status: allHardPassed ? "pass" : "fail",
      durationMs: Math.round(performance.now() - start),
      score,
      metrics,
      gates,
      notes: [
        `Evaluated ${evaluated} cases with ${provider}/${modelId} (total tokens: ${totalTokens}).`,
        ...notes,
      ],
    };
  },
};
