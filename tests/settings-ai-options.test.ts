import fs from "fs";
import os from "os";
import path from "path";
import { generateText } from "ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  applyModelSystemPrefix,
  buildAiSdkProviderOptions,
  buildGenerationCallParams,
  createLanguageModelFromConfig,
  DEFAULT_PROVIDER_OPTIONS,
  getActiveChatProvider,
  getActiveEmbeddingProvider,
  getActiveFastProvider,
  getActiveVisionProvider,
  getEffectiveTimeoutMs,
  getOpenAICompatibleProviderKey,
  getProviderById,
  isReasoningModel,
  normalizeProviderBaseUrl,
  normalizeProviderOptions,
  parseProviderOptionsJson,
  resolveOpenAiApiMode,
  sanitizeCustomHeaders,
  supportsNativeStructuredOutput,
  supportsVisionModel,
} from "@/lib/ai/provider-factory";
import { resolveModelCapabilities } from "@/lib/ai/model-capabilities";
import { createOpenAiResponsesCompatFetch } from "@/lib/ai/openai-responses-compat";
import {
  cloneProvider,
  createProvider,
  createProviderSchema,
  discoverProviderModels,
  listProviders,
  testProviderConnection,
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
        topK: 40,
        stopSequences: ["END"],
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
      topK: 40,
      stopSequences: ["END"],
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

  it("keeps the Responses URL through testing, saving, editing and transient errors", async () => {
    const input = createProviderSchema.parse({
      name: "Gateway", providerType: "openai-compatible", model: "gpt-5",
      baseUrl: "https://gateway.example/v1/responses/", apiKey: "dummy",
    });
    const urls: string[] = [];
    globalThis.fetch = async (url) => {
      urls.push(String(url));
      if (urls.length === 1) {
        return Response.json({ error: { message: "Busy" } }, { status: 503 });
      }
      return Response.json({
        id: "resp_test", created_at: 1700000000, status: "completed", model: input.model,
        output: [{ type: "message", id: "msg_test", status: "completed", role: "assistant",
          content: [{ type: "output_text", text: "Ready", annotations: [] }] }],
        usage: { input_tokens: 5, output_tokens: 2, total_tokens: 7 },
      });
    };
    expect(await testProviderConnection(input)).toMatchObject({ ok: true, reply: "Ready" });
    const { id } = createProvider(input);
    expect(getProviderById(id)?.options.openaiApiMode).toBe("responses");
    updateProvider(id, { options: { openaiApiMode: "auto" } });
    updateProvider(id, { baseUrl: input.baseUrl });
    expect(await testProviderConnection({ providerId: id })).toMatchObject({ ok: true, reply: "Ready" });
    expect(urls).toEqual(Array(3).fill("https://gateway.example/v1/responses"));
  });

  it("honors an explicit protocol and does not retry authentication failures", async () => {
    const urls: string[] = [];
    globalThis.fetch = async (url) => {
      urls.push(String(url));
      return Response.json({ error: { message: "Invalid API key" } }, { status: 401 });
    };
    const result = await testProviderConnection({
      providerType: "openai-compatible", model: "model", apiKey: "dummy",
      baseUrl: "https://gateway.example/v1/responses", options: { openaiApiMode: "chat" },
    });
    expect(result).toMatchObject({ ok: false, error: "HTTP 401 · Invalid API key" });
    expect(urls).toEqual(["https://gateway.example/v1/chat/completions"]);
  });

  it("stores multi-model provider libraries and resolves each role to its selected model", () => {
    const { id } = createProvider(
      createProviderSchema.parse({
        providerKey: "acme-gateway",
        name: "Acme Gateway",
        providerType: "openai-compatible",
        baseUrl: "https://acme.example/v1",
        apiKey: "sk-acme",
        models: [
          { id: "chat-large", kind: "chat", roles: ["chat"] },
          { id: "chat-fast", kind: "chat", roles: ["fast", "vision"] },
          { id: "embed-small", kind: "embedding", roles: ["embedding"] },
        ],
        isDefaultChat: true,
        isDefaultFast: true,
        isDefaultVision: true,
        isDefaultEmbedding: true,
      })
    );

    const row = listProviders().find((provider) => provider.id === id);
    expect(row?.providerKey).toBe("acme-gateway");
    expect(row?.model).toBe("chat-large");
    expect(row?.embeddingModel).toBe("embed-small");
    expect(row?.models).toHaveLength(3);

    expect(getProviderById("acme-gateway")?.id).toBe(id);
    expect(getActiveChatProvider(id)?.model).toBe("chat-large");
    expect(getActiveFastProvider()?.model).toBe("chat-fast");
    expect(getActiveVisionProvider()?.model).toBe("chat-fast");
    expect(getActiveEmbeddingProvider()?.embeddingModel).toBe("embed-small");

    expect(() =>
      createProvider(
        createProviderSchema.parse({
          providerKey: "acme-gateway",
          name: "Duplicate",
          providerType: "openai-compatible",
          apiKey: "sk-other",
          model: "other-chat",
        })
      )
    ).toThrow(/already in use/i);

    updateProvider(id, {
      models: [
        { id: "chat-large", kind: "chat", roles: ["chat", "fast"] },
        { id: "chat-fast", kind: "chat", roles: [] },
        { id: "embed-small", kind: "embedding", roles: ["embedding"] },
      ],
    });
    expect(getActiveFastProvider()?.model).toBe("chat-large");

    const cloned = cloneProvider(id);
    expect(cloned.provider.providerKey).not.toBe("acme-gateway");
    expect(cloned.provider.providerKey).toBe("acme-gateway-copy");
    expect(cloned.provider.models.map((model) => model.id)).toEqual([
      "chat-large",
      "chat-fast",
      "embed-small",
    ]);
  });

  it("derives a provider ID from the display name when none is supplied", () => {
    const { id } = createProvider(
      createProviderSchema.parse({
        name: "My Local Relay 2",
        providerType: "openai-compatible",
        apiKey: "",
        model: "local-chat",
      })
    );
    expect(listProviders().find((provider) => provider.id === id)?.providerKey).toBe(
      "my-local-relay-2"
    );
  });

  it("keeps providers created before the model library migration working", () => {
    getDb()
      .insert(schema.aiProviders)
      .values({
        id: "prov_legacy",
        name: "Legacy Provider",
        providerType: "openai-compatible",
        baseUrl: "",
        apiKeyEncrypted: "",
        apiKeyMasked: "",
        model: "legacy-chat",
        embeddingModel: "legacy-embedding",
        temperature: 0.4,
        maxTokens: 1024,
        isDefaultChat: 1,
        isDefaultFast: 0,
        isDefaultVision: 0,
        isDefaultEmbedding: 1,
        optionsJson: "{}",
        createdAt: 1,
        updatedAt: 1,
      })
      .run();

    const row = listProviders().find((provider) => provider.id === "prov_legacy");
    expect(row?.providerKey).toBe("prov_legacy");
    expect(row?.model).toBe("legacy-chat");
    expect(row?.embeddingModel).toBe("legacy-embedding");
    expect(row?.models).toEqual([
      { id: "legacy-chat", kind: "chat", roles: ["chat"] },
      {
        id: "legacy-embedding",
        kind: "embedding",
        roles: ["embedding"],
      },
    ]);
    expect(getProviderById("prov_legacy")?.model).toBe("legacy-chat");
    expect(getActiveEmbeddingProvider()?.embeddingModel).toBe(
      "legacy-embedding"
    );
  });

  it("merges custom request body and query params without overriding core fields", async () => {
    const options = normalizeProviderOptions({
      customBody: {
        chat_template_kwargs: { enable_thinking: true },
        min_p: 0.05,
        model: "hijacked-model",
        stream: true,
        tools: [],
      },
      customQueryParams: {
        existing: "1",
        "api-version": "2025-01-01",
      },
    });
    expect(options.customBody).not.toHaveProperty("model");
    expect(options.customBody).not.toHaveProperty("stream");
    expect(options.customBody).not.toHaveProperty("tools");

    const cfg = {
      id: "compat-custom-fetch",
      name: "Custom Gateway",
      providerKey: "custom-gateway",
      providerType: "openai-compatible" as const,
      baseUrl: "https://gateway.example/v1",
      apiKey: "sk-test",
      model: "chat-model",
      embeddingModel: "",
      temperature: 0.4,
      maxTokens: 1024,
      options,
    };
    const capturedUrls: string[] = [];
    const capturedBodies: Array<Record<string, unknown>> = [];
    globalThis.fetch = vi.fn().mockImplementation(async (url, init) => {
      capturedUrls.push(String(url));
      if (init && typeof init.body === "string") {
        capturedBodies.push(JSON.parse(init.body) as Record<string, unknown>);
      }
      return new Response(
        JSON.stringify({
          id: "chatcmpl-custom",
          object: "chat.completion",
          created: 1700000000,
          model: "chat-model",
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

    const res = await generateText({
      model: createLanguageModelFromConfig(cfg),
      prompt: "Say OK",
      ...buildGenerationCallParams(cfg),
    });

    expect(res.text).toBe("OK");
    const requestUrl = new URL(capturedUrls[0]);
    expect(requestUrl.pathname).toBe("/v1/chat/completions");
    expect(requestUrl.searchParams.get("existing")).toBe("1");
    expect(requestUrl.searchParams.get("api-version")).toBe("2025-01-01");
    expect(capturedBodies[0]?.model).toBe("chat-model");
    expect(capturedBodies[0]?.chat_template_kwargs).toEqual({
      enable_thinking: true,
    });
    expect(capturedBodies[0]?.min_p).toBe(0.05);
  });

  it("uses the OpenAI Responses protocol for custom providers when selected", async () => {
    expect(
      normalizeProviderBaseUrl("https://gateway.example/v1/responses")
    ).toBe("https://gateway.example/v1");
    expect(
      resolveOpenAiApiMode({
        providerType: "openai-compatible",
        options: DEFAULT_PROVIDER_OPTIONS,
      })
    ).toBe("chat");
    expect(
      resolveOpenAiApiMode({
        providerType: "openai-compatible",
        options: { ...DEFAULT_PROVIDER_OPTIONS, openaiApiMode: "responses" },
      })
    ).toBe("responses");

    const cfg = {
      id: "compat-responses-1",
      name: "My Responses Gateway",
      providerType: "openai-compatible" as const,
      baseUrl: "https://gateway.example/v1/responses",
      apiKey: "sk-test",
      model: "gpt-6.2-sol",
      embeddingModel: "",
      temperature: 0.4,
      maxTokens: 4096,
      options: {
        ...DEFAULT_PROVIDER_OPTIONS,
        openaiApiMode: "responses" as const,
        reasoningEffort: "high" as const,
      },
    };

    expect(buildAiSdkProviderOptions(cfg)).toEqual({
      openai: { reasoningEffort: "high", store: false },
    });
    expect(isReasoningModel("gpt-6.2-sol")).toBe(true);
    expect(
      resolveModelCapabilities({
        providerType: cfg.providerType,
        model: cfg.model,
        baseUrl: cfg.baseUrl,
        options: cfg.options,
      }).resolvedOpenAiApiMode
    ).toBe("responses");

    const capturedUrls: string[] = [];
    const capturedBodies: Array<Record<string, unknown>> = [];
    const capturedHeaders: Headers[] = [];
    globalThis.fetch = vi.fn().mockImplementation(async (url, init) => {
      capturedUrls.push(String(url));
      capturedHeaders.push(new Headers(init?.headers));
      if (init && typeof init.body === "string") {
        capturedBodies.push(JSON.parse(init.body) as Record<string, unknown>);
      }
      return new Response(
        JSON.stringify({
          id: "resp_test",
          object: "response",
          created_at: 1700000000,
          status: "completed",
          model: "gpt-6.2-sol",
          output: [
            {
              type: "message",
              id: "msg_test",
              status: "completed",
              role: "assistant",
              content: [
                {
                  type: "output_text",
                  text: "OK",
                  annotations: [],
                },
              ],
            },
          ],
          usage: {
            input_tokens: 5,
            output_tokens: 2,
            total_tokens: 7,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const model = createLanguageModelFromConfig(cfg);
    const res = await generateText({
      model,
      system: "You are a compatibility test assistant.",
      prompt: "Say OK",
      ...buildGenerationCallParams(cfg),
    });

    expect(res.text).toBe("OK");
    expect(capturedUrls[0]).toBe("https://gateway.example/v1/responses");
    expect(capturedBodies[0]?.model).toBe("gpt-6.2-sol");
    expect(capturedBodies[0]?.messages).toBeUndefined();
    expect(Array.isArray(capturedBodies[0]?.input)).toBe(true);
    expect(capturedBodies[0]?.reasoning).toMatchObject({ effort: "high" });
    expect(capturedBodies[0]?.store).toBe(false);
    expect(capturedBodies[0]?.previous_response_id).toBeUndefined();
    expect(String(capturedBodies[0]?.instructions)).toContain(
      "You are a compatibility test assistant."
    );
    expect(
      (capturedBodies[0]?.input as Array<Record<string, unknown>>).some(
        (item) => item.role === "system" || item.role === "developer"
      )
    ).toBe(false);
    expect(capturedHeaders[0]?.get("user-agent")).toBe(
      "codex_cli_rs/0.178.0"
    );

    const overrideCfg = {
      ...cfg,
      options: {
        ...cfg.options,
        customHeaders: { "User-Agent": "opencode/2.5.0" },
      },
    };
    await generateText({
      model: createLanguageModelFromConfig(overrideCfg),
      prompt: "Say OK",
      ...buildGenerationCallParams(overrideCfg),
    });
    expect(capturedHeaders[1]?.get("user-agent")).toBe("opencode/2.5.0");
  });

  it("retries with the Codex-compatible User-Agent when a gateway rejects the chosen client", async () => {
    const seenUserAgents: string[] = [];
    globalThis.fetch = vi.fn().mockImplementation(async (_url, init) => {
      const userAgent = new Headers(init?.headers).get("user-agent") ?? "";
      seenUserAgents.push(userAgent);
      if (userAgent === "opencode/1.0") {
        return new Response(
          JSON.stringify({
            error: {
              code: "client_not_allowed",
              message: "only programming clients are allowed",
            },
          }),
          { status: 403, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const compatFetch = createOpenAiResponsesCompatFetch("opencode/1.0");
    const response = await compatFetch(
      "https://gateway.example/v1/responses",
      {
        method: "POST",
        body: JSON.stringify({ input: [] }),
      }
    );

    expect(response.status).toBe(200);
    expect(seenUserAgents).toEqual(["opencode/1.0", "codex_cli_rs/0.178.0"]);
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
