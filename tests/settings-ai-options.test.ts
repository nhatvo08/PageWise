import fs from "fs";
import os from "os";
import path from "path";
import { generateText } from "ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetDbForTests } from "@/db";
import {
  applyModelSystemPrefix,
  buildAiSdkProviderOptions,
  buildGenerationCallParams,
  createLanguageModelFromConfig,
  DEFAULT_PROVIDER_OPTIONS,
  getActiveVisionProvider,
  getEffectiveTimeoutMs,
  getOpenAICompatibleProviderKey,
  getProviderById,
  isReasoningModel,
  parseProviderOptionsJson,
  sanitizeCustomHeaders,
  supportsNativeStructuredOutput,
  supportsVisionModel,
} from "@/lib/ai/provider-factory";
import {
  cloneProvider,
  createProvider,
  createProviderSchema,
  discoverProviderModels,
  listProviders,
  updateProvider,
} from "@/features/settings/server";

describe("Settings AI Model Options, Roles, Clone & Discovery", () => {
  let tmpDir: string;
  const originalDataDir = process.env.PAGEWISE_DATA_DIR;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-settings-test-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
    resetDbForTests();
    if (originalDataDir === undefined) {
      delete process.env.PAGEWISE_DATA_DIR;
    } else {
      process.env.PAGEWISE_DATA_DIR = originalDataDir;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("sanitizes custom headers and safely parses malformed options JSON", () => {
    const cleaned = sanitizeCustomHeaders({
      "X-Title": "PageWise\r\nInjected",
      "HTTP-Referer": "https://pagewise.local",
      Host: "evil.example",
      "Content-Length": "999",
      "Bad Header Name": "value",
    });
    expect(cleaned).toEqual({
      "X-Title": "PageWiseInjected",
      "HTTP-Referer": "https://pagewise.local",
    });

    expect(parseProviderOptionsJson("not-valid-json")).toEqual(
      DEFAULT_PROVIDER_OPTIONS
    );
  });

  it("builds AI SDK providerOptions and generation call params accurately per provider", () => {
    const googleCfg = {
      name: "Gemini",
      providerType: "google" as const,
      model: "gemini-2.5-flash",
      temperature: 0.4,
      maxTokens: 4096,
      options: {
        ...DEFAULT_PROVIDER_OPTIONS,
        topP: 0.9,
        reasoningEffort: "medium" as const,
        thinkingBudget: 4096,
        systemPromptPrefix: "Always answer concisely.",
        timeoutMs: 60_000,
      },
    };
    expect(buildAiSdkProviderOptions(googleCfg)).toEqual({
      google: { thinkingConfig: { thinkingBudget: 4096 } },
    });
    expect(buildGenerationCallParams(googleCfg)).toMatchObject({
      temperature: 0.4,
      topP: 0.9,
      providerOptions: { google: { thinkingConfig: { thinkingBudget: 4096 } } },
    });
    expect(applyModelSystemPrefix("Base prompt", googleCfg)).toBe(
      "Always answer concisely.\n\nBase prompt"
    );
    expect(getEffectiveTimeoutMs(googleCfg, 30_000)).toBe(60_000);

    // OpenAI reasoning model suppresses temperature/topP while forwarding reasoningEffort
    const openAiReasoning = {
      name: "OpenAI",
      providerType: "openai" as const,
      model: "o4-mini",
      temperature: 0.5,
      maxTokens: 4096,
      options: {
        ...DEFAULT_PROVIDER_OPTIONS,
        topP: 0.95,
        reasoningEffort: "high" as const,
      },
    };
    const openAiParams = buildGenerationCallParams(openAiReasoning);
    expect(openAiParams.temperature).toBeUndefined();
    expect(openAiParams.topP).toBeUndefined();
    expect(openAiParams.providerOptions).toEqual({
      openai: { reasoningEffort: "high" },
    });

    // Anthropic thinking enabled suppresses temperature & frequencyPenalty
    const claudeThinking = {
      name: "Claude",
      providerType: "anthropic" as const,
      model: "claude-sonnet-4-20250514",
      temperature: 0.4,
      maxTokens: 8192,
      options: {
        ...DEFAULT_PROVIDER_OPTIONS,
        frequencyPenalty: 0.5,
        reasoningEffort: "low" as const,
      },
    };
    const claudeParams = buildGenerationCallParams(claudeThinking);
    expect(claudeParams.temperature).toBeUndefined();
    expect(claudeParams.frequencyPenalty).toBeUndefined();
    expect(claudeParams.providerOptions).toEqual({
      anthropic: { thinking: { type: "enabled", budgetTokens: 2048 } },
    });
  });

  it("normalizes OpenAI-compatible providerOptions keys to camelCase without deprecation warnings", async () => {
    expect(getOpenAICompatibleProviderKey("DeepSeek Chat")).toBe("deepseekChat");
    expect(getOpenAICompatibleProviderKey("openai-compatible")).toBe(
      "openaiCompatible"
    );
    expect(getOpenAICompatibleProviderKey("Local LLM (Ollama)")).toBe(
      "localLlmOllama"
    );
    expect(getOpenAICompatibleProviderKey("my_custom-proxy.v2")).toBe(
      "myCustomProxyV2"
    );
    expect(getOpenAICompatibleProviderKey("   ___   ")).toBe("custom");

    const compatCfg = {
      id: "compat-1",
      name: "DeepSeek Chat",
      providerType: "openai-compatible" as const,
      baseUrl: "https://api.deepseek.com/v1",
      apiKey: "sk-test",
      model: "deepseek-reasoner",
      embeddingModel: "",
      temperature: 0.4,
      maxTokens: 4096,
      options: {
        ...DEFAULT_PROVIDER_OPTIONS,
        reasoningEffort: "medium" as const,
      },
    };

    expect(buildAiSdkProviderOptions(compatCfg)).toEqual({
      deepseekChat: { reasoningEffort: "medium" },
    });

    const capturedBodies: Array<Record<string, unknown>> = [];
    globalThis.fetch = vi.fn().mockImplementation(async (_url, init) => {
      if (init && typeof init.body === "string") {
        capturedBodies.push(JSON.parse(init.body) as Record<string, unknown>);
      }
      return new Response(
        JSON.stringify({
          id: "chatcmpl-test",
          object: "chat.completion",
          created: 1700000000,
          model: "deepseek-reasoner",
          choices: [
            {
              index: 0,
              message: { role: "assistant", content: "OK" },
              finish_reason: "stop",
            },
          ],
          usage: { prompt_tokens: 5, completion_tokens: 2, total_tokens: 7 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const model = createLanguageModelFromConfig(compatCfg);
    const params = buildGenerationCallParams(compatCfg);
    const res = await generateText({
      model,
      prompt: "Say OK",
      ...params,
    });

    expect(res.text).toBe("OK");
    expect(
      (res.warnings ?? []).filter((w) => w.type === "deprecated")
    ).toEqual([]);
    expect(capturedBodies[0]?.reasoning_effort).toBe("medium");
  });

  it("respects manual capability overrides for vision, structured output, and reasoning", () => {
    const forceEnabled = {
      options: {
        ...DEFAULT_PROVIDER_OPTIONS,
        supportsVisionOverride: "enabled" as const,
        supportsStructuredOutputOverride: "enabled" as const,
        isReasoningModelOverride: "enabled" as const,
      },
    };
    expect(
      supportsVisionModel("openai-compatible", "deepseek-chat", forceEnabled)
    ).toBe(true);
    expect(
      supportsNativeStructuredOutput("openai-compatible", forceEnabled)
    ).toBe(true);
    expect(isReasoningModel("my-custom-model", forceEnabled)).toBe(true);

    const forceDisabled = {
      options: {
        ...DEFAULT_PROVIDER_OPTIONS,
        supportsVisionOverride: "disabled" as const,
        supportsStructuredOutputOverride: "disabled" as const,
        isReasoningModelOverride: "disabled" as const,
      },
    };
    expect(supportsVisionModel("google", "gemini-2.5-flash", forceDisabled)).toBe(
      false
    );
    expect(supportsNativeStructuredOutput("openai", forceDisabled)).toBe(false);
    expect(isReasoningModel("o4-mini", forceDisabled)).toBe(false);
  });

  it("persists options, assigns Vision role with fallback, and clones provider preserving encrypted key", () => {
    const p1 = createProvider(
      createProviderSchema.parse({
        name: "DeepSeek Chat",
        providerType: "openai-compatible",
        baseUrl: "https://api.deepseek.com/v1",
        apiKey: "sk-secret-deepseek-1234",
        model: "deepseek-chat",
        temperature: 0.3,
        maxTokens: 4096,
        isDefaultChat: true,
        options: {
          topP: 0.92,
          reasoningEffort: "medium",
          customHeaders: { "X-App": "PageWise" },
          systemPromptPrefix: "Be structured.",
        },
      })
    );

    const p2 = createProvider(
      createProviderSchema.parse({
        name: "Gemini Vision",
        providerType: "google",
        apiKey: "AIza-secret-vision-9999",
        model: "gemini-2.5-flash",
        isDefaultVision: true,
      })
    );

    // Dedicated Vision provider is preferred over Default Chat
    const activeVision = getActiveVisionProvider();
    expect(activeVision?.id).toBe(p2.id);

    // Clearing isDefaultVision falls back gracefully to Default Chat
    updateProvider(p2.id, { isDefaultVision: false });
    expect(getActiveVisionProvider()?.id).toBe(p1.id);

    // Cloning preserves encrypted API key & advanced options without stealing defaults
    const cloned = cloneProvider(p1.id, {
      name: "DeepSeek R1",
      model: "deepseek-reasoner",
    });
    expect(cloned.provider.name).toBe("DeepSeek R1");
    expect(cloned.provider.model).toBe("deepseek-reasoner");
    expect(cloned.provider.isDefaultChat).toBe(false);
    expect(cloned.provider.hasApiKey).toBe(true);
    expect(cloned.provider.options.topP).toBe(0.92);
    expect(cloned.provider.options.customHeaders).toEqual({ "X-App": "PageWise" });

    const resolvedClone = getProviderById(cloned.id);
    expect(resolvedClone?.apiKey).toBe("sk-secret-deepseek-1234");
    expect(listProviders()).toHaveLength(3);
  });

  it("discovers models across providers and blocks stored key reuse on changed endpoints", async () => {
    const saved = createProvider(
      createProviderSchema.parse({
        name: "My OpenAI",
        providerType: "openai",
        apiKey: "sk-live-secret-5555",
        model: "gpt-4.1-mini",
      })
    );

    // Security invariant: changing baseUrl without re-entering API key must fail
    await expect(
      discoverProviderModels({
        providerId: saved.id,
        providerType: "openai",
        baseUrl: "https://attacker.example/v1",
      })
    ).rejects.toThrow(/requires re-entering the API key/i);

    // Mock Google discovery
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          models: [
            {
              name: "models/gemini-2.5-flash",
              displayName: "Gemini 2.5 Flash",
              supportedGenerationMethods: ["generateContent"],
            },
            {
              name: "models/gemini-embedding-001",
              displayName: "Gemini Embedding 001",
              supportedGenerationMethods: ["embedContent"],
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    ) as typeof fetch;

    const googleRes = await discoverProviderModels({
      providerType: "google",
      apiKey: "AIza-test",
    });
    expect(googleRes.source).toBe("google");
    expect(googleRes.models).toEqual([
      {
        id: "gemini-2.5-flash",
        label: "Gemini 2.5 Flash",
        kind: "chat",
        ownedBy: "google",
      },
      {
        id: "gemini-embedding-001",
        label: "Gemini Embedding 001",
        kind: "embedding",
        ownedBy: "google",
      },
    ]);
  });
});
