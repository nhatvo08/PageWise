import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { resolveModelCapabilities } from "@/lib/ai/model-capabilities";
import { buildAiSdkProviderOptions } from "@/lib/ai/provider-options";
import { buildNativeProviderTools } from "@/lib/ai/native-tools";
import {
  executeSandboxedJavaScript,
  parseDuckDuckGoHtml,
} from "@/lib/ai/fallback-tools";
import { streamChatReply } from "@/features/chat/server";

const streamMock = vi.hoisted(() => ({
  fullStreamReads: 0,
  lastOptions: null as Record<string, unknown> | null,
}));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ai")>();
  return {
    ...actual,
    streamText: vi.fn((options: Record<string, unknown>) => {
      streamMock.lastOptions = options;
      const onChunk = options.onChunk as
        | ((arg: { chunk: Record<string, unknown> }) => void)
        | undefined;
      const onFinish = options.onFinish as
        | ((arg: Record<string, unknown>) => void)
        | undefined;

      async function* makeFullStream() {
        const chunks = [
          { type: "reasoning-delta", text: "Step 1: analyze query. " },
          { type: "text-delta", text: "Here is the grounded answer." },
          {
            type: "source",
            sourceType: "url",
            id: "src_1",
            url: "https://example.org/doc",
            title: "Example Reference",
          },
        ];
        for (const c of chunks) {
          onChunk?.({ chunk: c });
          yield c;
        }
        onFinish?.({
          text: "Here is the grounded answer.",
          finishReason: "stop",
          totalUsage: {
            inputTokens: 120,
            outputTokens: 45,
            reasoningTokens: 18,
          },
        });
      }

      return {
        get fullStream() {
          streamMock.fullStreamReads++;
          return makeFullStream();
        },
        toTextStreamResponse: () =>
          new Response("Here is the grounded answer.", {
            status: 200,
            headers: { "content-type": "text/plain" },
          }),
      };
    }),
    generateText: vi.fn(async () => ({ text: "summary" })),
  };
});

vi.mock("@/lib/ai/provider-factory", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/ai/provider-factory")>();
  return {
    ...actual,
    getActiveChatProvider: () => ({
      id: "prov_gemini",
      name: "Google Gemini",
      providerType: "google" as const,
      baseUrl: "",
      apiKey: "AIza-test",
      model: "gemini-2.5-flash",
      embeddingModel: "",
      temperature: 0.4,
      maxTokens: 4096,
      options: {
        topP: null,
        frequencyPenalty: null,
        presencePenalty: null,
        seed: null,
        reasoningEffort: "auto" as const,
        thinkingBudget: null,
        supportsVisionOverride: "auto" as const,
        supportsStructuredOutputOverride: "auto" as const,
        isReasoningModelOverride: "auto" as const,
        contextWindow: null,
        timeoutMs: null,
        customHeaders: {},
        openaiApiMode: "auto" as const,
        systemPromptPrefix: "",
      },
    }),
    getActiveFastProvider: () => null,
    createLanguageModelFromConfig: () => ({}) as never,
  };
});

describe("Phase 1: Model Capabilities, Native Options & NDJSON Event Stream", () => {
  let tmpDir: string;
  let docId: string;
  let sessionId: string;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-p1-chat-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
    streamMock.fullStreamReads = 0;
    streamMock.lastOptions = null;

    const doc = await ingestDocument({
      buffer: Buffer.from(
        "# Physics Notes\n\n## Unit 1\nNewton's second law states F = ma.",
        "utf8"
      ),
      fileName: "physics.md",
    });
    docId = doc.id;
    const db = getDb();
    const now = Date.now();
    sessionId = "chat_p1_events";
    db.insert(schema.chatSessions)
      .values({
        id: sessionId,
        documentId: docId,
        title: "Native Test",
        mode: "general",
        customSystemPrompt: "Be ultra concise.",
        settingsJson: "{}",
        rollingSummary: "",
        createdAt: now,
        updatedAt: now,
      })
      .run();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("resolves capabilities accurately across Google, OpenAI, Anthropic, and OpenAI-Compatible", () => {
    const g25 = resolveModelCapabilities({
      providerType: "google",
      model: "gemini-2.5-flash",
    });
    expect(g25.supportsNativeWebSearch).toBe(true);
    expect(g25.supportsNativeUrlContext).toBe(true);
    expect(g25.supportsNativeCodeExecution).toBe(true);
    expect(g25.supportsReasoning).toBe(true);
    expect(g25.supportsMixedProviderAndCustomTools).toBe(false);

    const g3 = resolveModelCapabilities({
      providerType: "google",
      model: "gemini-3.0-flash",
    });
    expect(g3.supportsMixedProviderAndCustomTools).toBe(true);

    const oai = resolveModelCapabilities({
      providerType: "openai",
      model: "gpt-5",
    });
    expect(oai.resolvedOpenAiApiMode).toBe("responses");
    expect(oai.supportsNativeWebSearch).toBe(true);
    expect(oai.supportsNativeCodeExecution).toBe(true);
    expect(oai.supportsReasoning).toBe(true);

    const claude = resolveModelCapabilities({
      providerType: "anthropic",
      model: "claude-sonnet-4-20250514",
    });
    expect(claude.supportsNativeWebSearch).toBe(true);
    expect(claude.supportsNativeUrlContext).toBe(true);
    expect(claude.supportsNativeCodeExecution).toBe(true);
    expect(claude.supportsPromptCaching).toBe(true);

    const deepseek = resolveModelCapabilities({
      providerType: "openai-compatible",
      model: "deepseek-reasoner",
      baseUrl: "https://api.deepseek.com/v1",
    });
    expect(deepseek.supportsReasoning).toBe(true);
    expect(deepseek.usesTagReasoningExtraction).toBe(true);
    expect(deepseek.supportsNativeWebSearch).toBe(false);
    expect(deepseek.supportsFallbackWebSearch).toBe(true);
    expect(deepseek.supportsFallbackUrlFetch).toBe(true);
    expect(deepseek.supportsNativeCodeExecution).toBe(false);
    expect(deepseek.supportsFallbackCodeExecution).toBe(true);
  });

  it("enables includeThoughts for Gemini and reasoningSummary for OpenAI reasoning models", () => {
    const gOpts = buildAiSdkProviderOptions(
      {
        name: "Google",
        providerType: "google",
        model: "gemini-2.5-flash",
        temperature: 0.4,
        maxTokens: 4096,
      },
      { includeThoughts: true }
    );
    expect(gOpts).toEqual({
      google: {
        thinkingConfig: {
          includeThoughts: true,
        },
      },
    });

    const oOpts = buildAiSdkProviderOptions(
      {
        name: "OpenAI",
        providerType: "openai",
        model: "gpt-5",
        temperature: 0.4,
        maxTokens: 4096,
      },
      { reasoningEffort: "high", includeThoughts: true }
    );
    expect(oOpts).toEqual({
      openai: {
        reasoningEffort: "high",
        reasoningSummary: "auto",
      },
    });
  });

  it("assembles native tools for Google and safe-fetch fallback for OpenAI-compatible", () => {
    const gTools = buildNativeProviderTools(
      {
        id: "p1",
        name: "Google",
        providerType: "google",
        baseUrl: "",
        apiKey: "AIza",
        model: "gemini-2.5-flash",
        embeddingModel: "",
        temperature: 0.4,
        maxTokens: 4096,
        options: {
          topP: null,
          topK: null,
          stopSequences: [],
          frequencyPenalty: null,
          presencePenalty: null,
          seed: null,
          reasoningEffort: "auto",
          thinkingBudget: null,
          supportsVisionOverride: "auto",
          supportsStructuredOutputOverride: "auto",
          isReasoningModelOverride: "auto",
          contextWindow: null,
          timeoutMs: null,
          customHeaders: {},
          customBody: {},
          customQueryParams: {},
          openaiApiMode: "auto",
          systemPromptPrefix: "",
        },
      },
      { webSearch: true, urlContext: true, codeExecution: true },
      "en"
    );
    expect(Object.keys(gTools.tools)).toEqual([
      "google_search",
      "url_context",
      "code_execution",
    ]);
    expect(gTools.hasProviderDefinedTools).toBe(true);
    expect(gTools.warnings).toHaveLength(0);

    const compatTools = buildNativeProviderTools(
      {
        id: "p2",
        name: "Ollama",
        providerType: "openai-compatible",
        baseUrl: "http://localhost:11434/v1",
        apiKey: "",
        model: "qwen3:8b",
        embeddingModel: "",
        temperature: 0.4,
        maxTokens: 4096,
        options: {
          topP: null,
          topK: null,
          stopSequences: [],
          frequencyPenalty: null,
          presencePenalty: null,
          seed: null,
          reasoningEffort: "auto",
          thinkingBudget: null,
          supportsVisionOverride: "auto",
          supportsStructuredOutputOverride: "auto",
          isReasoningModelOverride: "auto",
          contextWindow: null,
          timeoutMs: null,
          customHeaders: {},
          customBody: {},
          customQueryParams: {},
          openaiApiMode: "auto",
          systemPromptPrefix: "",
        },
      },
      { webSearch: true, urlContext: true, codeExecution: true },
      "en"
    );
    expect(Object.keys(compatTools.tools)).toEqual([
      "web_search",
      "fetch_web_url",
      "code_execution",
    ]);
    expect(compatTools.hasProviderDefinedTools).toBe(false);
    expect(compatTools.warnings).toHaveLength(0);
  });

  it("executes sandboxed JavaScript safely and parses DuckDuckGo HTML results", () => {
    const okRes = executeSandboxedJavaScript(
      `const nums = [1, 2, 3, 4]; console.log("sum=", nums.reduce((a, b) => a + b, 0));`
    );
    expect(okRes.ok).toBe(true);
    expect(okRes.language).toBe("javascript");
    expect(okRes.stdout).toBe("sum= 10");

    const exprRes = executeSandboxedJavaScript("6 * 7");
    expect(exprRes.ok).toBe(true);
    expect(exprRes.stdout).toBe("42");

    const escapeRes = executeSandboxedJavaScript(
      `(() => { const fn = ({}).constructor.constructor("return process"); return fn(); })()`
    );
    expect(escapeRes.ok).toBe(false);
    expect(escapeRes.stderr.length).toBeGreaterThan(0);

    const loopRes = executeSandboxedJavaScript("while (true) {}", 150);
    expect(loopRes.ok).toBe(false);
    expect(loopRes.stderr.toLowerCase()).toContain("timed out");

    const sampleHtml = `
      <div class="result">
        <a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fguide">Example Guide</a>
        <a class="result__snippet">A short summary snippet.</a>
      </div>
    `;
    const hits = parseDuckDuckGoHtml(sampleHtml, 5);
    expect(hits).toEqual([
      {
        title: "Example Guide",
        url: "https://example.com/guide",
        snippet: "A short summary snippet.",
      },
    ]);
  });

  it("streams structured NDJSON events and persists reasoning, sources, and usage meta in SQLite", async () => {
    const res = await streamChatReply({
      documentId: docId,
      sessionId,
      message: "Explain Newton's second law",
      scope: "unit",
      mode: "general",
      currentUnit: 1,
      includeNotes: false,
      regenerate: false,
      locale: "en",
      streamFormat: "events",
      runtimeOptions: {
        webSearch: true,
        reasoningEffort: "medium",
      },
    });

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/x-ndjson");

    const rawBody = await res.text();
    const events = rawBody
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as { type: string; [k: string]: unknown });

    expect(events.some((e) => e.type === "meta")).toBe(true);
    expect(events.some((e) => e.type === "reasoning-delta")).toBe(true);
    expect(events.some((e) => e.type === "text-delta")).toBe(true);
    expect(events.some((e) => e.type === "source")).toBe(true);
    expect(events.some((e) => e.type === "usage")).toBe(true);
    expect(events.some((e) => e.type === "done")).toBe(true);

    const db = getDb();
    const assistant = db
      .select()
      .from(schema.chatMessages)
      .all()
      .find((m) => m.role === "assistant");
    expect(assistant?.content).toBe("Here is the grounded answer.");

    const parts = JSON.parse(assistant?.partsJson || "[]") as Array<{
      type: string;
    }>;
    expect(parts.some((p) => p.type === "reasoning")).toBe(true);
    expect(parts.some((p) => p.type === "sources")).toBe(true);

    const meta = JSON.parse(assistant?.metaJson || "{}") as {
      inputTokens?: number;
      outputTokens?: number;
      reasoningTokens?: number;
    };
    expect(meta.inputTokens).toBe(120);
    expect(meta.outputTokens).toBe(45);
    expect(meta.reasoningTokens).toBe(18);
  });

  it("keeps note and document tools when a Gemini 2.x model cannot mix native tools", async () => {
    const res = await streamChatReply({
      documentId: docId,
      sessionId,
      message: "Tạo cho tôi một ghi chú",
      scope: "unit",
      mode: "general",
      currentUnit: 1,
      includeNotes: false,
      regenerate: false,
      locale: "vi",
      streamFormat: "events",
      runtimeOptions: {
        webSearch: true,
        urlContext: true,
        codeExecution: true,
      },
    });
    await res.text();
    expect(streamMock.fullStreamReads).toBe(1);
    const options = streamMock.lastOptions as {
      tools?: Record<string, unknown>;
    };
    const toolNames = Object.keys(options.tools ?? {});
    expect(toolNames).toContain("propose_create_note");
    expect(toolNames).toContain("read_document_units");
    expect(toolNames).toContain("read_user_note");
    expect(toolNames).toContain("web_search");
    expect(toolNames).toContain("fetch_web_url");
    expect(toolNames).not.toContain("google_search");
  });
});
