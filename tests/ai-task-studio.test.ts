import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import { resetDbForTests } from "@/db";
import { aiTaskRegistry, searchAiTasks, defineAiTask } from "@/core";
import {
  AI_TASK_CATALOG, applyPreset, hasPresetSettings, recommendedSettings, parseAiTaskRouting, parsePromptTemplateOverrides,
} from "@/features/settings";
import {
  createProvider,
  createProviderSchema,
  saveAppSettings,
  upsertScopeOverride,
  resolveSetting,
  resolveAiTaskRuntime,
  runAiTaskWithFallback,
  listAiRequestLogs,
  inspectAiTask,
  testAiTaskConfig,
} from "@/features/settings/server";
import { createLanguageModelFromConfig } from "@/lib/ai/provider-factory";
import { generateText, streamText } from "ai";

let root: string;
beforeEach(() => {
  resetDbForTests();
  root = mkdtempSync(join(tmpdir(), "pagewise-studio-"));
  vi.stubEnv("PAGEWISE_DATA_DIR", root);
});
afterEach(() => {
  resetDbForTests();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  rmSync(root, { recursive: true, force: true });
});
const provider = (name: string) =>
  createProvider(
    createProviderSchema.parse({
      name,
      model: "gpt-4o-mini",
      providerType: "openai-compatible",
      baseUrl: "https://example.test/v1",
      isDefaultChat: name === "primary",
      apiKey: "private-api-key",
      options: { customHeaders: { "X-Secret": "private-header" } },
    }),
  );
const temporary = () => Object.assign(new Error("private-api-key"), { name: "AI_APICallError", statusCode: 503 });

describe("AI Task Studio", () => {
  it("switches presets without carrying over old controls or losing routing and prompts", () => {
    const task = aiTaskRegistry.require("readerChat");
    const base = { providerId: "custom", model: "small", promptTemplate: "Hello", maxTokens: 1234 };
    const fast = applyPreset(base, "fast-eco", task);
    const deep = applyPreset(fast, "deep-thinking", task);
    expect(deep).toMatchObject({ ...base, reasoningEffort: "high" });
    expect(deep.thinkingBudget).toBeUndefined();
    expect(applyPreset(applyPreset(deep, "creative", task), "balanced", task).presencePenalty).toBeUndefined();
    expect(applyPreset(deep, "inherit", task)).toEqual(base);
    expect(hasPresetSettings(base)).toBe(false);
    expect(applyPreset(base, "creative", aiTaskRegistry.require("visionQa"))).toEqual(base);
    expect(applyPreset(base, "balanced", aiTaskRegistry.require("embedding"))).toEqual(base);
    const basic = { ...task, capabilities: { supportsReasoning: false } };
    expect(applyPreset(base, "academic", basic).reasoningEffort).toBeUndefined();
  });

  it("round-trips the recommended timeout through task routing", () => {
    const defaults = recommendedSettings(aiTaskRegistry.require("readerChat"));
    expect(defaults.timeoutMs).toBe(90000);
    expect(defaults).not.toHaveProperty("timeoutSec");
    expect(parseAiTaskRouting(JSON.stringify({ readerChat: defaults })).readerChat).toEqual(defaults);
  });

  it("supports a plugin registered after importing the catalogs", () => {
    expect(AI_TASK_CATALOG.length).toBeGreaterThanOrEqual(29);
    const task = defineAiTask({ ...aiTaskRegistry.require("quiz"), id: "testPlugin", labelVi: "Đánh giá động" });
    const dispose = aiTaskRegistry.register(task);
    try {
      expect(searchAiTasks("danh gia dong")).toContain(task);
      expect(AI_TASK_CATALOG.find((t) => t.id === task.id)).toBe(task);
      expect(parsePromptTemplateOverrides('{"testPlugin":"Legacy"}').testPlugin).toBe("Legacy");
      saveAppSettings({
        aiTaskRouting: '{"testPlugin":{"model":"new","taskParams":{"strictSchemaMode":true,"unknown":1}}}',
      });
      const resolved = resolveAiTaskRuntime(task.id);
      expect(resolved.override.model).toBe("new");
      expect(resolved.taskParams).toEqual({ strictSchemaMode: true });
    } finally {
      dispose();
    }
    expect(parseAiTaskRouting('{"testPlugin":{"temperature":1}}')).toEqual({});
  });
  it("merges individual fields with provenance and keeps legacy templates per layer", () => {
    const primary = provider("primary"),
      other = provider("other");
    saveAppSettings({
      aiTaskRouting: JSON.stringify({
        quiz: {
          providerId: primary.id,
          model: "global",
          temperature: 0.8,
          reasoningEffort: "high",
          customBody: { nested: { a: 1 } },
          promptTemplate: "Global",
        },
        ocr: { model: "vision" },
      }),
    });
    upsertScopeOverride(
      "course",
      "c",
      "aiTaskRouting",
      '{"quiz":{"temperature":0.1,"customBody":{"nested":{"b":2}}}}',
    );
    upsertScopeOverride("course", "c", "promptTemplateOverrides", '{"quiz":"Course {{level}}"}');
    upsertScopeOverride(
      "document",
      "d",
      "aiTaskRouting",
      '{"quiz":{"topP":0.75,"taskParams":{"strictSchemaMode":true}}}',
    );
    const ctx = { courseId: "c", documentId: "d" };
    expect(parseAiTaskRouting(resolveSetting("aiTaskRouting", ctx).value)).toMatchObject({
      ocr: { model: "vision" },
      quiz: { model: "global", temperature: 0.1, topP: 0.75 },
    });
    const r = resolveAiTaskRuntime("quiz", ctx);
    expect(r.config).toMatchObject({
      model: "global",
      temperature: 0.1,
      options: { customBody: { nested: { a: 1, b: 2 } }, reasoningEffort: "high", topP: 0.75 },
    });
    expect(r.fieldSources).toMatchObject({
      model: "global",
      temperature: "course",
      topP: "document",
      "taskParams.strictSchemaMode": "document",
      "customBody.nested.a": "global",
      "customBody.nested.b": "course",
    });
    expect(r.promptTemplate.render({ level: "expert" })).toBe("Course expert");
    const explicit = resolveAiTaskRuntime("quiz", {
      ...ctx,
      explicitProviderId: other.id,
      explicitModel: "manual",
    });
    expect(explicit.config).toMatchObject({ id: other.id, model: "manual", temperature: 0.1 });
    expect(explicit.fieldSources.model).toBe("explicit");
    expect(JSON.stringify(inspectAiTask("quiz", ctx))).not.toMatch(/private-|apiKey/);
  });
  it("tries task backups before global ones, logs cost and never replays permanent failures", async () => {
    const first = provider("primary"),
      second = provider("task"),
      third = provider("global");
    saveAppSettings({
      aiFallbackChain: JSON.stringify([first.id, third.id]),
      aiTaskRouting: JSON.stringify({ quiz: { maxRetries: 1, fallbackChain: [second.id] } }),
    });
    const attempts: string[] = [];
    await runAiTaskWithFallback("quiz", {}, async ({ config, reportUsage }) => {
      attempts.push(config.id);
      if (config.id !== third.id) throw temporary();
      reportUsage({ inputTokens: 10000, outputTokens: 1000 });
    });
    expect(attempts).toEqual([first.id, first.id, second.id, second.id, third.id]);
    expect(listAiRequestLogs({ status: "fallback" })[0]).toMatchObject({
      task: "quiz",
      inputTokens: 10000,
      outputTokens: 1000,
      estimatedCostUsd: 0.0021,
    });
    expect(JSON.stringify(listAiRequestLogs())).not.toContain("private-api-key");
    const fail = vi.fn(async () => {
      throw Object.assign(temporary(), { statusCode: 401 });
    });
    await expect(runAiTaskWithFallback("quiz", {}, fail)).rejects.toMatchObject({ statusCode: 401 });
    expect(fail).toHaveBeenCalledTimes(1);
  });
  it("enforces deadlines on stalled executors and stops on caller cancellation", async () => {
    provider("primary");
    saveAppSettings({ aiTaskRouting: '{"quiz":{"timeoutMs":5000,"maxRetries":0}}' });
    vi.useFakeTimers();
    const slow = runAiTaskWithFallback("quiz", {}, () => new Promise(() => {}));
    const assertion = expect(slow).rejects.toMatchObject({ name: "TimeoutError" });
    await vi.advanceTimersByTimeAsync(5001);
    await assertion;
    const fn = vi.fn(async () => true);
    await expect(runAiTaskWithFallback("quiz", { signal: AbortSignal.abort() }, fn)).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(fn).not.toHaveBeenCalled();
    expect(listAiRequestLogs({ status: "aborted" })).toHaveLength(1);
  });
  it("applies prompts, sampling and test telemetry to real SDK calls with a stub upstream", async () => {
    provider("primary");
    saveAppSettings({
      aiTaskRouting: '{"quiz":{"promptTemplate":"Study {{level}}","temperature":0.17,"maxTokens":500,"topP":0.7}}',
    });
    const upstream = vi.fn<typeof fetch>(async () =>
      Response.json({
        choices: [{ index: 0, message: { role: "assistant", content: "OK" }, finish_reason: "stop" }],
        usage: { prompt_tokens: 123, completion_tokens: 23, total_tokens: 146 },
      }),
    );
    vi.stubGlobal("fetch", upstream);
    const model = createLanguageModelFromConfig(resolveAiTaskRuntime("quiz").config!);
    await generateText({ model, prompt: "sample", temperature: 0.9 });
    expect(JSON.parse(String(upstream.mock.calls[0][1]?.body))).toMatchObject({
      temperature: 0.17,
      top_p: 0.7,
      max_tokens: 500,
      messages: [
        { role: "system", content: "Study intermediate" },
        { role: "user", content: "sample" },
      ],
    });
    expect(
      await testAiTaskConfig({
        taskId: "quiz",
        scope: "document",
        scopeId: "doc",
        draftOverride: { model: "draft" },
      }),
    ).toMatchObject({ ok: true, preview: "OK", inputTokens: 123, effectiveModel: "draft" });
    expect(listAiRequestLogs({ task: "quiz" })).toHaveLength(2);
  });
  it("logs a streamed turn once after consumption", async () => {
    provider("primary");
    const chunks = [
      { choices: [{ index: 0, delta: { role: "assistant", content: "Hello" }, finish_reason: null }] },
      {
        choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
        usage: { prompt_tokens: 3, completion_tokens: 1, total_tokens: 4 },
      },
    ];
    vi.stubGlobal(
      "fetch",
      async () =>
        new Response(chunks.map((v) => "data: " + JSON.stringify(v) + "\n\n").join("") + "data: [DONE]\n\n", {
          headers: { "Content-Type": "text/event-stream" },
        }),
    );
    const model = createLanguageModelFromConfig(resolveAiTaskRuntime("readerChat", { documentId: "doc" }).config!);
    const result = streamText({ model, prompt: "hello", maxRetries: 0 });
    expect(await result.text).toBe("Hello");
    expect(listAiRequestLogs()).toMatchObject([
      { scopeId: "doc", task: "readerChat", status: "ok", inputTokens: 3 },
    ]);
  });
  it("routes embeddings to the selected model and accounts for embedding tokens", async () => {
    const primary = provider("primary");
    saveAppSettings({
      aiTaskRouting: JSON.stringify({ embedding: { providerId: primary.id, model: "text-embedding-3-small" } }),
    });
    const upstream = vi.fn<typeof fetch>(async () =>
      Response.json({
        data: [{ index: 0, embedding: [0.1, 0.2, 0.3] }],
        usage: { prompt_tokens: 3, total_tokens: 3 },
      }),
    );
    vi.stubGlobal("fetch", upstream);
    const probe = await testAiTaskConfig({ taskId: "embedding" });
    expect(probe).toMatchObject({ ok: true, embeddingDim: 3, model: "text-embedding-3-small" });
    expect(JSON.parse(String(upstream.mock.calls[0][1]?.body)).model).toBe("text-embedding-3-small");
    expect(listAiRequestLogs()).toMatchObject([{ task: "embedding", inputTokens: 3, status: "ok" }]);
  });
  it("selects a task repair model ahead of the shared repair route", () => {
    const primary = provider("primary"),
      backup = provider("backup");
    saveAppSettings({
      aiTaskRouting: JSON.stringify({
        structuredRepair: { providerId: backup.id, model: "repair" },
        quiz: { repairProviderId: primary.id, repairModel: "quiz-repair" },
      }),
    });
    expect(resolveAiTaskRuntime("quiz").repairConfig).toMatchObject({ id: primary.id, model: "quiz-repair" });
    expect(resolveAiTaskRuntime("mindmap").repairConfig).toMatchObject({ id: backup.id, model: "repair" });
  });
});
