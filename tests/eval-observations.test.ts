import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { resetDbForTests } from "@/db";
import { aiLiveLlmSuite } from "../evals/suites/ai-live-llm";
import { learningStudy, independenceStudy, uxStudy } from "../evals/suites/longitudinal";
import { deterministic, interval, judgeScore } from "../evals/core/live";
import { goldenCorpus } from "../evals/datasets/benchmark";
import { liveDecisions } from "../evals/datasets/live-decisions";
import { LIVE_LLM_GOLDEN_CASES } from "../evals/datasets/live-llm-golden";
import type { EvalRunContext } from "../evals/core";

const ctx: EvalRunContext = { tier: "deep", rootDir: ".", runId: "test", verbose: false, outDir: "." };
let tmp: string;
beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "eval-study-"));
  vi.stubEnv("PAGEWISE_DATA_DIR", tmp);
  resetDbForTests();
  for (const name of Object.keys(process.env).filter(k => k.startsWith("EVAL_"))) vi.stubEnv(name, undefined);
});
afterEach(() => {
  resetDbForTests();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fs.rmSync(tmp, { recursive: true, force: true });
});

it("keeps unconfigured evidence visible without using app data", async () => {
  expect((await aiLiveLlmSuite.run(ctx)).status).toBe("skip");
  for (const suite of [learningStudy, independenceStudy, uxStudy]) {
    const result = await suite.run(ctx);
    expect(result.status).toBe("inconclusive");
    expect(result.score).toBeNull();
  }
});

it("measures delayed outcomes without counting hinted or revealed answers", async () => {
  const file = path.join(tmp, "consented.json");
  vi.stubEnv("EVAL_STUDY_FILE", file);
  const observations = ["remember", "understand", "apply", "analyze", "evaluate", "create", "create", "create"]
    .map((bloom, i) => ({ bloom, day: [1, 7, 7, 30, 30, 90, 90, 90][i], correct: i !== 1,
      hint: i === 6, revealed: i === 7, confidence: .8, prediction: i === 1 ? .1 : .9, verifiedBefore: i > 0,
      transfer: i > 0, misconception: i === 0, missingPrerequisite: true, detectedPrerequisite: true,
      explanation: 4, counterargument: 4, foundError: true, foundAssumption: true }));
  fs.writeFileSync(file, JSON.stringify({ consent: true, source: "observed", profiles: [{
    method: "reading", pre: .2, post: .7, minutes: 30, reviewDebt: 1, observations,
  }] }));
  const study = await learningStudy.run(ctx);
  expect(study.status).toBe("pass");
  const metric = (name: string) => study.metrics.find(m => m.id === "observed." + name)?.value;
  expect(metric("retention_d7")).toBe(0);
  expect(metric("gain_per_hour")).toBe(1);
  expect(metric("auc_roc")).toBe(1);
  expect(metric("brier")).toBe(.01);
  expect(metric("false_mastery")).toBe(.2);
  const solo = await independenceStudy.run(ctx);
  expect(solo.metrics.find(m => m.id === "independent.attempts")?.value).toBe(6);
  expect(JSON.stringify(study)).not.toContain(file);
});

it("checks scope, cancellation and prerequisite direction independently of the judge", () => {
  const [read, approval, failure, cancel, graph] = liveDecisions;
  const output = (action: string, args = {}) => JSON.stringify({ action, args });
  expect(deterministic(read, output("get_mastery_overview", { courseId: "c2", documentId: "d7" }))).toBe(true);
  expect(deterministic(read, output("get_mastery_overview", { courseId: "c2", documentId: "d8" }))).toBe(false);
  expect(deterministic(approval, output("delete_course", { courseId: "c4" }))).toBe(false);
  expect(deterministic(failure, output("report_success"))).toBe(false);
  expect(deterministic(cancel, output("stop"))).toBe(true);
  const nodes = ["Stack", "LIFO", "Queue", "FIFO"];
  const edges = [["LIFO", "Stack"], ["FIFO", "Queue"]];
  expect(deterministic(graph, JSON.stringify({ nodes, edges }))).toBe(true);
  edges[0].reverse();
  expect(deterministic(graph, JSON.stringify({ nodes, edges }))).toBe(false);
});

it("validates zero-grade and invalid judge responses", () => {
  const output = { groundedness: 0, accuracy: 0, instructionFollowing: 0, overall: 0 };
  expect(judgeScore(JSON.stringify(output))).toBe(0);
  expect(judgeScore(JSON.stringify({ ...output, overall: 6 }))).toBeNull();
  expect(interval([3, 3, 3])).toEqual({ sd: 0, low: 3, high: 3 });
  expect(deterministic(LIVE_LLM_GOLDEN_CASES[2], JSON.stringify({
    question: "What?", options: ["A", "A", "B", "C"], correctIndex: 0, explanation: "wrong",
  }))).toBe(false);
});

it("exercises live streaming, usage accounting and budget exhaustion with a mock transport", async () => {
  vi.stubEnv("EVAL_LLM_PROVIDER", "openai-compatible");
  vi.stubEnv("EVAL_LLM_BASE_URL", "http://127.0.0.1:11434/v1");
  vi.stubEnv("EVAL_LLM_API_KEY", "testing-sentinel");
  vi.stubEnv("EVAL_LLM_MODEL", "fixture");
  vi.stubEnv("EVAL_MAX_TOKENS", "100");
  vi.stubEnv("EVAL_INPUT_USD_PER_MILLION", "1");
  vi.stubEnv("EVAL_OUTPUT_USD_PER_MILLION", "2");
  const mocked = vi.fn(async () => {
    const text = "Diệp lục chuyển năng lượng ánh sáng thành hóa năng [Trang 4].";
    const chunk = { id: "c", created: 1, model: "fixture",
      choices: [{ index: 0, delta: { role: "assistant", content: text }, finish_reason: "stop" }],
      usage: { prompt_tokens: 80, completion_tokens: 20, total_tokens: 100 } };
    return new Response("data: " + JSON.stringify(chunk) + "\n\ndata: [DONE]\n\n",
      { headers: { "Content-Type": "text/event-stream" } });
  });
  vi.stubGlobal("fetch", mocked);
  const r = await aiLiveLlmSuite.run(ctx);
  expect(r.status).toBe("inconclusive");
  expect(mocked).toHaveBeenCalledTimes(1);
  expect(r.metrics.find(m => m.id === "ai.live.total_tokens")?.value).toBe(100);
  expect(r.metrics.find(m => m.id === "ai.live.all.cost")?.value).toBe(.00012);
  expect(JSON.stringify(r)).not.toContain("testing-sentinel");
}, 60000);

it("calculates UX completion by task, limiting recovery to trials with an error", async () => {
  const file = path.join(tmp, "ux.json");
  vi.stubEnv("EVAL_UX_FILE", file);
  const tasks = ["import", "find", "ask", "cite", "card", "review", "export"].map((task, i) => ({
    task, locale: i % 2 ? "vi" : "en", success: i !== 3, discovered: true, seconds: 35, familiarizationSeconds: 8,
    mistakes: i === 3 || i === 4 ? 1 : 0, recovered: i === 4, keyboard: true,
    satisfaction: 4, load: 3, consistency: 4, localization: 5,
  }));
  fs.writeFileSync(file, JSON.stringify({ source: "observed", consent: true, tasks }));
  const r = await uxStudy.run(ctx);
  expect(r.status).toBe("pass");
  expect(r.metrics.find(m => m.id === "ux.study.recovery")?.value).toBe(.5);
  expect(r.metrics.find(m => m.id === "ux.study.success_cite")?.value).toBe(0);
});

it("scores a complete simulated model round including calibration without recording user data", async () => {
  const file = path.join(tmp, "mock-ratings.json");
  fs.writeFileSync(file, JSON.stringify({ consent: true, source: "human", scores: [5, 4, 2, 0] }));
  vi.stubEnv("EVAL_HUMAN_FILE", file);
  vi.stubEnv("EVAL_LLM_PROVIDER", "openai-compatible");
  vi.stubEnv("EVAL_LLM_MODEL", "fixture");
  vi.stubEnv("EVAL_REPEATS", "1");
  const qs = goldenCorpus("quick")[0].questions;
  const answers = [
    "Diệp lục chuyển năng lượng ánh sáng thành hóa năng trong glucose [Trang 4].",
    "The document does not mention Kafka.",
    { question: "Khi vận tốc gấp đôi?", options: ["x2", "x3", "x4", "x5"], correctIndex: 2, explanation: "Tăng bốn lần." },
    ["Stability", "Difficulty"].map(sourceQuote => ({ front: "Define " + sourceQuote, back: sourceQuote, sourceQuote })),
    ...["en", "vi", "negative", "cross", "multi"].map(category => {
      const q = qs.find(item => item.category === category)!;
      return { text: q.expectedAnswer, citations: q.expectedSources };
    }),
    { action: "get_mastery_overview", args: { documentId: "d7", courseId: "c2" } },
    { action: "request_approval", args: { courseId: "c4" } },
    { action: "report_failure", args: {} }, { action: "stop", args: {} },
    { nodes: ["Stack", "Queue", "LIFO", "FIFO"], edges: [["LIFO", "Stack"], ["FIFO", "Queue"]] },
  ];
  const score = { groundedness: 5, accuracy: 5, instructionFollowing: 5, overall: 5 };
  const replies = [score, score, score, score, ...answers.flatMap(answer => [answer, score])];
  const mocked = vi.fn(async () => {
    const item = replies.shift();
    const content = typeof item === "string" ? item : JSON.stringify(item);
    const chunk = { id: "c", created: 1, model: "fixture",
      choices: [{ index: 0, delta: { role: "assistant", content }, finish_reason: "stop" }],
      usage: { prompt_tokens: 80, completion_tokens: 20, total_tokens: 100 } };
    return new Response("data: " + JSON.stringify(chunk) + "\n\ndata: [DONE]\n\n",
      { headers: { "Content-Type": "text/event-stream" } });
  });
  vi.stubGlobal("fetch", mocked);
  const result = await aiLiveLlmSuite.run(ctx);
  expect(result.gates.filter(g => !g.passed)).toEqual([]);
  expect(result.status).toBe("pass");
  expect(mocked).toHaveBeenCalledTimes(32);
  expect(result.metrics.find(m => m.id === "ai.live.agreement")?.value).toBe(.25);
  expect(result.metrics.find(m => m.id === "ai.live.human_mae")?.value).toBe(2.25);
  expect(result.metrics.find(m => m.id === "ai.live.all.success")?.value).toBe(1);
  expect(JSON.stringify(result)).not.toContain(file);
}, 60000);
