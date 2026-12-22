import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  estimateRequestCostUsd,
  parseAiFallbackChain,
  parseAiTaskRouting,
  parseExperimentalFlags,
  parsePromptTemplateOverrides,
  redactSecretsInText,
  renderPromptTemplate,
} from "@/features/settings";
import {
  clearAllAiRequestLogs,
  createProvider,
  getDiagnosticsSummary,
  getFallbackProviderChain,
  listAiRequestLogs,
  pruneAiRequestLogs,
  recordAiRequestLog,
  resolvePromptTemplateForTask,
  resolveTaskProviderConfig,
  upsertScopeOverride,
} from "@/features/settings/server";

describe("Settings Hub Phase 2 — Task Routing, Prompts & Diagnostics", () => {
  let tmpDir: string;
  const origDataDir = process.env.PAGEWISE_DATA_DIR;

  beforeEach(() => {
    resetDbForTests();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-settings-p2-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
  });

  afterEach(() => {
    resetDbForTests();
    if (origDataDir === undefined) {
      delete process.env.PAGEWISE_DATA_DIR;
    } else {
      process.env.PAGEWISE_DATA_DIR = origDataDir;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("parses routing maps, fallback chains, prompt overrides, and feature flags safely", () => {
    const routing = parseAiTaskRouting(
      JSON.stringify({
        quiz: { providerId: "p1", model: "gpt-4o", temperature: 5, maxTokens: 4096 },
        invalidTask: { providerId: "p2" },
      })
    );
    expect(routing.quiz).toEqual({
      providerId: "p1",
      model: "gpt-4o",
      temperature: 2,
      maxTokens: 4096,
    });
    expect(Object.keys(routing)).toEqual(["quiz"]);

    expect(parseAiFallbackChain(JSON.stringify(["p1", "p2", "p1", ""]))).toEqual([
      "p1",
      "p2",
    ]);

    const flags = parseExperimentalFlags(JSON.stringify({ promptCaching: true }));
    expect(flags.promptCaching).toBe(true);
    expect(flags.multiDocSynthesis).toBe(true);

    const overrides = parsePromptTemplateOverrides(
      JSON.stringify({ summary: "Custom {{level}}", unknown: "drop" })
    );
    expect(overrides).toEqual({ summary: "Custom {{level}}" });
    expect(renderPromptTemplate("Hi {{level}} in {{language}}", { level: "advanced", language: "vi" })).toBe(
      "Hi advanced in vi"
    );
  });

  it("resolves per-task AI provider overrides across layers and builds fallback chain", async () => {
    const pChat = await createProvider({
      name: "Primary Chat",
      providerType: "openai",
      model: "gpt-4o-mini",
      isDefaultChat: true,
      isDefaultFast: false,
      isDefaultEmbedding: false,
      isDefaultVision: false,
      maxTokens: 2048,
      temperature: 0.4,
      baseUrl: "",
      apiKey: "",
      embeddingModel: "",
    });
    const pQuiz = await createProvider({
      name: "Quiz Specialist",
      providerType: "anthropic",
      model: "claude-sonnet-4-20250514",
      isDefaultChat: false,
      isDefaultFast: false,
      isDefaultEmbedding: false,
      isDefaultVision: false,
      maxTokens: 4096,
      temperature: 0.2,
      baseUrl: "",
      apiKey: "",
      embeddingModel: "",
    });

    // Without override, inherits core role default
    const initial = resolveTaskProviderConfig("quiz");
    expect(initial.source).toBe("role-default");
    expect(initial.config?.id).toBe(pChat.id);

    // Global task override
    getDb()
      .insert(schema.appSettings)
      .values({
        key: "aiTaskRouting",
        value: JSON.stringify({
          quiz: { providerId: pQuiz.id, temperature: 0.1 },
        }),
        updatedAt: Date.now(),
      })
      .run();

    const globalRes = resolveTaskProviderConfig("quiz");
    expect(globalRes.source).toBe("task-override");
    expect(globalRes.config?.id).toBe(pQuiz.id);
    expect(globalRes.config?.temperature).toBe(0.1);

    // Course-level task override beats global
    upsertScopeOverride(
      "course",
      "course-9",
      "aiTaskRouting",
      JSON.stringify({
        quiz: { providerId: pChat.id, model: "gpt-4o" },
      })
    );
    const courseRes = resolveTaskProviderConfig("quiz", { courseId: "course-9" });
    expect(courseRes.config?.id).toBe(pChat.id);
    expect(courseRes.config?.model).toBe("gpt-4o");

    // Fallback chain skips excluded primary provider
    getDb()
      .insert(schema.appSettings)
      .values({
        key: "aiFallbackChain",
        value: JSON.stringify([pChat.id, pQuiz.id]),
        updatedAt: Date.now(),
      })
      .run();

    const chain = getFallbackProviderChain(pChat.id);
    expect(chain.map((c) => c.id)).toEqual([pQuiz.id]);
  });

  it("resolves prompt template overrides and falls back to default", () => {
    const def = resolvePromptTemplateForTask("summary", { level: "beginner" }, "en");
    expect(def.isOverridden).toBe(false);
    expect(def.prompt).toContain("beginner");

    getDb()
      .insert(schema.appSettings)
      .values({
        key: "promptTemplateOverrides",
        value: JSON.stringify({ summary: "Brief for {{level}} in {{language}}" }),
        updatedAt: Date.now(),
      })
      .run();

    const custom = resolvePromptTemplateForTask(
      "summary",
      { level: "advanced", language: "vi" },
      "vi"
    );
    expect(custom.isOverridden).toBe(true);
    expect(custom.prompt).toBe("Brief for advanced in vi");
  });

  it("redacts secrets, respects debug payload privacy flag, prunes old logs, and summarizes costs", () => {
    const redacted = redactSecretsInText(
      "Authorization: Bearer abcdef1234567890 api_key=sk-1234567890abcdef"
    );
    expect(redacted).not.toContain("abcdef1234567890");
    expect(redacted).not.toContain("sk-1234567890abcdef");
    expect(redacted).toContain("***REDACTED***");

    expect(estimateRequestCostUsd("gpt-4o-mini", 1_000_000, 1_000_000)).toBeCloseTo(0.75, 5);
    expect(estimateRequestCostUsd("local-custom-model", 500, 500)).toBeNull();

    // Debug payload logging OFF by default -> previews MUST stay empty
    const log1 = recordAiRequestLog({
      task: "quiz",
      providerName: "OpenAI",
      model: "gpt-4o-mini",
      status: "ok",
      latencyMs: 250,
      inputTokens: 1000,
      outputTokens: 500,
      promptPreview: "sensitive user prompt",
      responsePreview: "sensitive answer",
    });
    expect(log1.promptPreview).toBe("");
    expect(log1.responsePreview).toBe("");

    // Enable Debug mode -> previews saved BUT secrets redacted
    getDb()
      .insert(schema.appSettings)
      .values({ key: "diagDebugPayloadLogging", value: "true", updatedAt: Date.now() })
      .run();

    const log2 = recordAiRequestLog({
      task: "summary",
      providerName: "OpenAI",
      model: "gpt-4o-mini",
      status: "error",
      latencyMs: 400,
      inputTokens: 200,
      outputTokens: 0,
      errorMessage: "401 key=sk-secret999999999999",
      promptPreview: "test key sk-secret999999999999",
      responsePreview: "failed",
    });
    expect(log2.promptPreview).toContain("***REDACTED***");
    expect(log2.promptPreview).not.toContain("sk-secret999999999999");
    expect(log2.errorMessage).not.toContain("sk-secret999999999999");

    // Insert an old log and test age pruning
    getDb()
      .insert(schema.aiRequestLogs)
      .values({
        id: "old-log",
        task: "chat",
        providerId: "",
        providerName: "Old",
        model: "gpt-4o-mini",
        status: "ok",
        latencyMs: 100,
        inputTokens: 10,
        outputTokens: 10,
        estimatedCostUsd: 0,
        errorMessage: "",
        promptPreview: "",
        responsePreview: "",
        scope: "",
        scopeId: "",
        createdAt: Date.now() - 30 * 86_400_000,
      })
      .run();
    const pruned = pruneAiRequestLogs({ retentionDays: 7, maxEntries: 500 });
    expect(pruned.deletedByAge).toBe(1);

    const summary = getDiagnosticsSummary();
    expect(summary.totals.requests).toBe(2);
    expect(summary.totals.ok).toBe(1);
    expect(summary.totals.errors).toBe(1);
    expect(summary.totals.inputTokens).toBe(1200);
    expect(summary.totals.outputTokens).toBe(500);
    expect(summary.byTask).toHaveLength(2);
    expect(listAiRequestLogs({ status: "error" })).toHaveLength(1);

    expect(clearAllAiRequestLogs()).toBe(2);
    expect(listAiRequestLogs()).toHaveLength(0);
  });
});
