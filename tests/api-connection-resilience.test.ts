import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { APICallError, generateText, type LanguageModel } from "ai";
import { z } from "zod";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import {
  clearEndpointCompatHints,
  getEndpointCompatHints,
  rememberEndpointCompatHints,
} from "@/lib/ai/endpoint-compat-cache";
import { createLongTimeoutFetch } from "@/lib/ai/long-timeout-fetch";
import { resolveModelCapabilities } from "@/lib/ai/model-capabilities";
import { buildNativeProviderTools } from "@/lib/ai/native-tools";
import { isOfficialProviderBaseUrl } from "@/lib/ai/provider-endpoint-security";
import {
  AiCredentialsError,
  formatAiDiagnosticError,
  getAiFailure,
} from "@/lib/ai/provider-error";
import {
  createLanguageModelFromConfig,
  DEFAULT_PROVIDER_OPTIONS,
} from "@/lib/ai/provider-factory";
import {
  isProviderCircuitOpen,
  orderProvidersByHealth,
  recordProviderFailure,
  recordProviderSuccess,
  resetProviderHealth,
} from "@/lib/ai/provider-health";
import { DEFAULT_CODEX_COMPAT_USER_AGENT } from "@/lib/ai/provider-request-fetch";
import { collectResponsesSseAsJson } from "@/lib/ai/responses-payload-compat";
import { reindexDocumentEmbeddings } from "@/lib/ai/retrieval/vector";
import { collectChatCompletionsSseAsJson } from "@/lib/ai/sse-json-bridge";
import { generateStructuredJson } from "@/lib/ai/structured";
import {
  createProvider,
  createProviderSchema,
  deleteProvider,
  discoverProviderModels,
  listAiRequestLogs,
  runAiTaskWithFallback,
  saveAppSettings,
  testProviderConnection,
  updateProvider,
} from "@/features/settings/server";

describe("Multi-Layer AI API Connection Resilience", () => {
  let tmpDir: string;
  const originalDataDir = process.env.PAGEWISE_DATA_DIR;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-api-resilience-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
    clearEndpointCompatHints();
    resetProviderHealth();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
    clearEndpointCompatHints();
    resetProviderHealth();
    resetDbForTests();
    if (originalDataDir === undefined) {
      delete process.env.PAGEWISE_DATA_DIR;
    } else {
      process.env.PAGEWISE_DATA_DIR = originalDataDir;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe("Layer 1: Transport & Safe Redirects", () => {
    it("follows safe redirects in model discovery and strips credentials across origins", async () => {
      const seenRequests: Array<{
        url: string;
        auth: string | null;
        xApiKey: string | null;
      }> = [];

      globalThis.fetch = vi.fn().mockImplementation(async (url, init) => {
        const urlStr = String(url);
        const headers = new Headers(init?.headers);
        seenRequests.push({
          url: urlStr,
          auth: headers.get("authorization"),
          xApiKey: headers.get("x-api-key"),
        });

        if (urlStr === "https://gateway-a.example.com/v1/models") {
          return new Response(null, {
            status: 302,
            headers: { location: "https://gateway-b.example.com/v1/models" },
          });
        }
        return new Response(
          JSON.stringify({ data: [{ id: "gpt-4.1-mini", owned_by: "relay" }] }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }) as typeof fetch;

      const res = await discoverProviderModels({
        providerType: "openai-compatible",
        baseUrl: "https://gateway-a.example.com/v1",
        apiKey: "sk-secret-token",
      });

      expect(res.models.map((m) => m.id)).toEqual(["gpt-4.1-mini"]);
      expect(seenRequests).toHaveLength(2);
      expect(seenRequests[0].auth).toBe("Bearer sk-secret-token");
      expect(seenRequests[1].auth).toBeNull();
    });

    it("blocks SSRF redirects to cloud metadata during model discovery", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(null, {
          status: 302,
          headers: { location: "http://169.254.169.254/latest/meta-data/" },
        })
      ) as typeof fetch;

      await expect(
        discoverProviderModels({
          providerType: "openai-compatible",
          baseUrl: "https://evil-relay.example.com/v1",
          apiKey: "sk-test",
        })
      ).rejects.toThrow(/metadata|link-local/i);
    });

    it("strips x-api-key and x-goog-api-key on cross-origin redirects in long-timeout fetch", async () => {
      let targetHeaders: http.IncomingHttpHeaders = {};
      const targetServer = http.createServer((req, res) => {
        targetHeaders = req.headers;
        req.resume();
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
      });
      await new Promise<void>((r) => targetServer.listen(0, "127.0.0.1", r));
      const targetPort = (targetServer.address() as { port: number }).port;

      const redirectServer = http.createServer((req, res) => {
        req.resume();
        res.writeHead(307, {
          location: `http://127.0.0.1:${targetPort}/v1/messages`,
        });
        res.end();
      });
      await new Promise<void>((r) => redirectServer.listen(0, "127.0.0.1", r));
      const redirectPort = (redirectServer.address() as { port: number }).port;

      try {
        const longFetch = createLongTimeoutFetch(0);
        const res = await longFetch(
          `http://127.0.0.1:${redirectPort}/v1/messages`,
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-api-key": "sk-ant-secret",
              "x-goog-api-key": "AIza-secret",
              Authorization: "Bearer sk-secret",
              "X-Custom-Safe": "keep-me",
            },
            body: JSON.stringify({ ping: true }),
          }
        );
        expect(res.status).toBe(200);
        expect(targetHeaders["x-api-key"]).toBeUndefined();
        expect(targetHeaders["x-goog-api-key"]).toBeUndefined();
        expect(targetHeaders.authorization).toBeUndefined();
        expect(targetHeaders["x-custom-safe"]).toBe("keep-me");
      } finally {
        await new Promise<void>((r) => redirectServer.close(() => r()));
        await new Promise<void>((r) => targetServer.close(() => r()));
      }
    });
  });

  describe("Layer 2: Protocol Compat, SSE Bridge, Discovery & Cache Isolation", () => {
    it("strips unsupported parameters on HTTP 422 (FastAPI/vLLM/LiteLLM)", async () => {
      const seenBodies: Array<Record<string, unknown>> = [];
      globalThis.fetch = vi.fn().mockImplementation(async (_url, init) => {
        const body = JSON.parse(String(init?.body ?? "{}")) as Record<
          string,
          unknown
        >;
        seenBodies.push(body);
        if ("top_p" in body) {
          return new Response(
            JSON.stringify({
              detail: [
                {
                  type: "extra_forbidden",
                  loc: ["body", "top_p"],
                  msg: "Extra inputs are not permitted",
                },
              ],
            }),
            { status: 422, headers: { "content-type": "application/json" } }
          );
        }
        return new Response(
          JSON.stringify({
            id: "chatcmpl_422",
            object: "chat.completion",
            created: 1700000000,
            model: "local-vllm",
            choices: [
              {
                index: 0,
                message: { role: "assistant", content: "OK-422" },
                finish_reason: "stop",
              },
            ],
            usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 },
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }) as typeof fetch;

      const model = createLanguageModelFromConfig({
        id: "vllm-test",
        name: "vLLM",
        providerType: "openai-compatible",
        baseUrl: "https://vllm.example.com/v1",
        apiKey: "sk-test",
        model: "local-vllm",
        embeddingModel: "",
        temperature: 0.4,
        maxTokens: 1024,
        options: DEFAULT_PROVIDER_OPTIONS,
      });

      const res = await generateText({
        model,
        prompt: "Hi",
        topP: 0.9,
        maxRetries: 0,
      });
      expect(res.text).toBe("OK-422");
      expect(seenBodies).toHaveLength(2);
      expect(seenBodies[0]).toHaveProperty("top_p", 0.9);
      expect(seenBodies[1]).not.toHaveProperty("top_p");
    });

    it("falls back from Codex User-Agent when a standard Responses gateway rejects originator/codex_cli", async () => {
      const seenOriginators: Array<string | null> = [];
      const seenUas: Array<string | null> = [];

      globalThis.fetch = vi.fn().mockImplementation(async (_url, init) => {
        const headers = new Headers(init?.headers);
        seenOriginators.push(headers.get("originator"));
        seenUas.push(headers.get("user-agent"));

        if (headers.get("originator") === "codex_cli_rs") {
          return new Response(
            JSON.stringify({
              error: { message: "Forbidden header: originator is not allowed" },
            }),
            { status: 403, headers: { "content-type": "application/json" } }
          );
        }
        return new Response(
          JSON.stringify({
            id: "resp_corp_1",
            created_at: 1700000000,
            status: "completed",
            model: "gpt-5",
            output: [
              {
                type: "message",
                id: "msg_1",
                role: "assistant",
                content: [{ type: "output_text", text: "Enterprise OK" }],
              },
            ],
            usage: { input_tokens: 4, output_tokens: 2 },
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }) as typeof fetch;

      const cfg = {
        id: "corp-responses",
        name: "Corp Gateway",
        providerType: "openai-compatible" as const,
        baseUrl: "https://corp-gateway.example.com/v1",
        apiKey: "sk-corp",
        model: "gpt-5",
        embeddingModel: "",
        temperature: 0.4,
        maxTokens: 1024,
        options: {
          ...DEFAULT_PROVIDER_OPTIONS,
          openaiApiMode: "responses" as const,
        },
      };

      const first = await generateText({
        model: createLanguageModelFromConfig(cfg),
        prompt: "Ping 1",
        maxRetries: 0,
      });
      expect(first.text).toBe("Enterprise OK");
      expect(seenUas[0]).toBe(DEFAULT_CODEX_COMPAT_USER_AGENT);
      expect(seenOriginators[0]).toBe("codex_cli_rs");
      expect(seenOriginators[1]).toBeNull();

      // Second call remembers avoidCompatUserAgent -> succeeds on try #1
      const second = await generateText({
        model: createLanguageModelFromConfig(cfg),
        prompt: "Ping 2",
        maxRetries: 0,
      });
      expect(second.text).toBe("Enterprise OK");
      expect(seenOriginators).toHaveLength(3);
      expect(seenOriginators[2]).toBeNull();
    });

    it("isolates requireStream per model and clears cache on provider update/delete", () => {
      const url = "https://multi-model.example.com/v1/chat/completions";
      rememberEndpointCompatHints(
        url,
        "openai-compatible",
        { requireStream: true },
        "model-stream-only"
      );

      expect(
        getEndpointCompatHints(url, "openai-compatible", "model-stream-only")
          .requireStream
      ).toBe(true);
      expect(
        getEndpointCompatHints(url, "openai-compatible", "model-normal")
          .requireStream
      ).toBeUndefined();

      const { id } = createProvider(
        createProviderSchema.parse({
          name: "Multi Relay",
          providerType: "openai-compatible",
          baseUrl: "https://multi-model.example.com/v1",
          apiKey: "sk-test",
          model: "model-stream-only",
        })
      );
      updateProvider(id, { model: "model-normal" });
      expect(
        getEndpointCompatHints(url, "openai-compatible", "model-stream-only")
          .requireStream
      ).toBeUndefined();

      rememberEndpointCompatHints(
        url,
        "openai-compatible",
        { useCompatUserAgent: true },
        "model-normal"
      );
      deleteProvider(id);
      expect(
        getEndpointCompatHints(url, "openai-compatible", "model-normal")
          .useCompatUserAgent
      ).toBeUndefined();
    });

    it("surfaces HTTP 200 HTML proxy error pages in SSE bridges as HTTP 502 errors", async () => {
      const htmlPage =
        "<!doctype html><html><body><h1>502 Bad Gateway</h1></body></html>";
      const chatBridged = await collectChatCompletionsSseAsJson(
        new Response(htmlPage, {
          status: 200,
          headers: { "content-type": "text/html" },
        })
      );
      expect(chatBridged.status).toBe(502);

      const respBridged = await collectResponsesSseAsJson(
        new Response(htmlPage, {
          status: 200,
          headers: { "content-type": "text/html" },
        })
      );
      expect(respBridged.status).toBe(502);
    });

    it("handles Anthropic 403 Bearer, Google 401 query key, and OpenAI-compat 405 subpath /v1 discovery fallbacks", async () => {
      // 1. Anthropic 403 -> Bearer fallback
      globalThis.fetch = vi.fn().mockImplementation(async (_url, init) => {
        const headers = new Headers(init?.headers);
        if (!headers.get("authorization")) {
          return new Response("Forbidden", { status: 403 });
        }
        return new Response(
          JSON.stringify({ data: [{ id: "claude-sonnet-4-20250514" }] }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }) as typeof fetch;

      const ant = await discoverProviderModels({
        providerType: "anthropic",
        baseUrl: "https://relay.example.com",
        apiKey: "sk-ant-test",
      });
      expect(ant.models.map((m) => m.id)).toEqual(["claude-sonnet-4-20250514"]);

      // 2. Google custom proxy 401 -> ?key= fallback
      globalThis.fetch = vi.fn().mockImplementation(async (url) => {
        const urlStr = String(url);
        if (!urlStr.includes("key=AIza-proxy")) {
          return new Response("Unauthorized", { status: 401 });
        }
        return new Response(
          JSON.stringify({
            models: [{ name: "models/gemini-2.5-flash", displayName: "Flash" }],
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }) as typeof fetch;

      const goog = await discoverProviderModels({
        providerType: "google",
        baseUrl: "https://gemini-proxy.example.com",
        apiKey: "AIza-proxy",
      });
      expect(goog.models.map((m) => m.id)).toEqual(["gemini-2.5-flash"]);

      // 3. OpenAI-compat subpath 405 -> /proxy/v1/models fallback
      globalThis.fetch = vi.fn().mockImplementation(async (url) => {
        const urlStr = String(url);
        if (urlStr.endsWith("/proxy/models")) {
          return new Response("Method Not Allowed", { status: 405 });
        }
        return new Response(
          JSON.stringify({ data: [{ id: "deepseek-chat" }] }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }) as typeof fetch;

      const compat = await discoverProviderModels({
        providerType: "openai-compatible",
        baseUrl: "https://relay.example.com/proxy",
        apiKey: "sk-test",
      });
      expect(compat.models.map((m) => m.id)).toEqual(["deepseek-chat"]);
    });
  });

  describe("Layer 3: Capabilities, Structured Repair & Adaptive Embeddings", () => {
    it("switches native provider tools to PageWise safe fallback tools on custom relay baseUrls", () => {
      expect(isOfficialProviderBaseUrl("google", "")).toBe(true);
      expect(
        isOfficialProviderBaseUrl(
          "google",
          "https://generativelanguage.googleapis.com/v1beta"
        )
      ).toBe(true);
      expect(
        isOfficialProviderBaseUrl("google", "https://api.xingchiapi.com")
      ).toBe(false);

      const relayCaps = resolveModelCapabilities({
        providerType: "google",
        model: "gemini-2.5-flash",
        baseUrl: "https://api.xingchiapi.com",
      });
      expect(relayCaps.supportsNativeWebSearch).toBe(false);
      expect(relayCaps.supportsFallbackWebSearch).toBe(true);
      expect(relayCaps.supportsNativeUrlContext).toBe(false);
      expect(relayCaps.supportsNativeCodeExecution).toBe(false);

      const tools = buildNativeProviderTools(
        {
          id: "g-relay",
          name: "Gemini Relay",
          providerType: "google",
          baseUrl: "https://api.xingchiapi.com",
          apiKey: "AIza",
          model: "gemini-2.5-flash",
          embeddingModel: "",
          temperature: 0.4,
          maxTokens: 4096,
          options: DEFAULT_PROVIDER_OPTIONS,
        },
        { webSearch: true, urlContext: true, codeExecution: true },
        "en"
      );
      expect(tools.hasProviderDefinedTools).toBe(false);
      expect(Object.keys(tools.tools)).toEqual([
        "web_search",
        "fetch_web_url",
        "code_execution",
      ]);
    });

    it("omits temperature on reasoning models during structured generation and JSON repair", async () => {
      const seenTemperatures: Array<number | undefined> = [];
      const mockModel: LanguageModel = {
        specificationVersion: "v4",
        provider: "openai",
        modelId: "gpt-5",
        supportedUrls: {},
        async doGenerate(opts) {
          seenTemperatures.push(opts.temperature);
          const attempt = seenTemperatures.length;
          return {
            content: [
              {
                type: "text",
                text: attempt === 1 ? "{broken json" : '{"answer":"fixed"}',
              },
            ],
            finishReason: { unified: "stop", raw: "stop" },
            usage: {
              inputTokens: {
                total: 10,
                noCache: 10,
                cacheRead: 0,
                cacheWrite: 0,
              },
              outputTokens: { total: 5, text: 5, reasoning: 0 },
            },
            warnings: [],
          };
        },
        async doStream() {
          throw new Error("not used");
        },
      };

      const res = await generateStructuredJson({
        model: mockModel,
        providerConfig: {
          id: "oai-gpt5",
          name: "OpenAI",
          providerType: "openai",
          baseUrl: "",
          apiKey: "sk-test",
          model: "gpt-5",
          embeddingModel: "",
          temperature: 0.5,
          maxTokens: 4096,
          options: DEFAULT_PROVIDER_OPTIONS,
        },
        preferNativeOutput: false,
        prompt: "Return JSON",
        schema: z.object({ answer: z.string() }),
      });

      expect(res.data).toEqual({ answer: "fixed" });
      expect(res.repaired).toBe(true);
      expect(seenTemperatures).toEqual([undefined, undefined]);
    });

    it("adaptively splits embedding batches when a relay rejects large batches with HTTP 400", async () => {
      createProvider(
        createProviderSchema.parse({
          name: "Small Batch Embed",
          providerType: "openai-compatible",
          baseUrl: "https://embed-relay.example.com/v1",
          apiKey: "sk-embed",
          model: "gpt-4o-mini",
          embeddingModel: "bge-m3",
          isDefaultChat: true,
          isDefaultEmbedding: true,
        })
      );

      const seenBatchSizes: number[] = [];
      globalThis.fetch = vi.fn().mockImplementation(async (_url, init) => {
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          input?: unknown[];
        };
        const count = Array.isArray(body.input) ? body.input.length : 1;
        seenBatchSizes.push(count);
        if (count > 1) {
          return new Response(
            JSON.stringify({ error: { message: "Maximum batch size is 1" } }),
            { status: 400, headers: { "content-type": "application/json" } }
          );
        }
        return new Response(
          JSON.stringify({
            object: "list",
            data: [{ object: "embedding", index: 0, embedding: [0.1, 0.2, 0.3, 0.4] }],
            model: "bge-m3",
            usage: { prompt_tokens: 4, total_tokens: 4 },
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }) as typeof fetch;

      const content = Array.from(
        { length: 6 },
        (_, i) => `# Section ${i + 1}\n\n${"Paragraph content ".repeat(40)}`
      ).join("\n\n");
      const doc = await ingestDocument({
        buffer: Buffer.from(content, "utf8"),
        fileName: "adaptive-embed.md",
      });

      const db = getDb();
      const chunks = db
        .select()
        .from(schema.documentChunks)
        .all()
        .filter((c) => c.documentId === doc.id);
      expect(chunks.length).toBeGreaterThanOrEqual(2);

      seenBatchSizes.length = 0;
      const stats = await reindexDocumentEmbeddings(doc.id);
      expect(stats.newlyEmbedded).toBe(chunks.length);
      expect(seenBatchSizes[0]).toBeGreaterThan(1);
      expect(seenBatchSizes.some((n) => n === 1)).toBe(true);
    });
  });

  describe("Layer 4 & 5: Error Classification, Smart Fallback, Circuit Breaker & Test Connection", () => {
    it("distinguishes project decrypt error, context length, auth, TLS, and formats diagnostic tags", () => {
      const decryptFailure = getAiFailure(
        new AiCredentialsError("decrypt failed"),
        "vi"
      );
      expect(decryptFailure).toMatchObject({
        status: 502,
        source: "project",
        category: "decrypt_error",
        upstreamCode: "DECRYPT_FAILED",
        fallbackEligible: false,
      });
      expect(formatAiDiagnosticError(new AiCredentialsError("bad"), "en")).toContain(
        "[project · DECRYPT_FAILED]"
      );

      const contextErr = new APICallError({
        message: "maximum context length exceeded",
        url: "https://api.openai.com/v1/chat/completions",
        requestBodyValues: {},
        statusCode: 400,
        responseBody: JSON.stringify({
          error: {
            code: "context_length_exceeded",
            message: "This model's maximum context length is 128000 tokens.",
          },
        }),
        isRetryable: false,
      });
      const ctxFailure = getAiFailure(contextErr, "en");
      expect(ctxFailure).toMatchObject({
        status: 413,
        source: "config",
        category: "context_length",
        upstreamStatus: 400,
        upstreamCode: "context_length_exceeded",
      });
      expect(formatAiDiagnosticError(contextErr, "en")).toContain(
        "[config · HTTP 400 · context_length_exceeded]"
      );

      const tlsErr = new TypeError("fetch failed", {
        cause: Object.assign(new Error("certificate expired"), {
          code: "CERT_HAS_EXPIRED",
        }),
      });
      expect(getAiFailure(tlsErr)).toMatchObject({
        source: "network",
        upstreamCode: "CERT_HAS_EXPIRED",
        temporary: false,
      });
    });

    it("fails over on transient 503, never replays permanent 401 across backups, and logs structured diagnostics", async () => {
      const p1 = createProvider(
        createProviderSchema.parse({
          name: "Primary Provider",
          providerType: "openai-compatible",
          baseUrl: "https://primary.example.com/v1",
          apiKey: "sk-primary",
          model: "gpt-4o-mini",
          isDefaultChat: true,
        })
      );
      const p2 = createProvider(
        createProviderSchema.parse({
          name: "Healthy Backup",
          providerType: "openai-compatible",
          baseUrl: "https://backup.example.com/v1",
          apiKey: "sk-valid",
          model: "gpt-4o-mini",
        })
      );
      saveAppSettings({
        aiMaxRetries: 0,
        aiFallbackChain: JSON.stringify([p2.id]),
      });

      // 1. Transient 503 fails over cleanly to backup and records structured tag
      const transientAttempts: string[] = [];
      const result = await runAiTaskWithFallback(
        "readerChat",
        { locale: "en" },
        async ({ config }) => {
          transientAttempts.push(config.id);
          if (config.id === p1.id) {
            throw new APICallError({
              message: "Service Unavailable",
              url: "https://primary.example.com/v1/chat/completions",
              requestBodyValues: {},
              statusCode: 503,
              responseBody: JSON.stringify({
                error: { code: "upstream_overloaded", message: "Busy" },
              }),
              isRetryable: true,
            });
          }
          return "backup-success";
        }
      );

      expect(result).toBe("backup-success");
      expect(transientAttempts).toEqual([p1.id, p2.id]);

      const logs = listAiRequestLogs({ task: "readerChat", limit: 10 });
      const errLog = logs.find((l) => l.status === "error");
      expect(errLog?.errorMessage).toContain("[provider · HTTP 503 · upstream_overloaded]");
      const okLog = logs.find((l) => l.status === "fallback");
      expect(okLog?.providerId).toBe(p2.id);

      // 2. Permanent 401 fails fast on primary (never replays auth errors to backup)
      resetProviderHealth();
      const authAttempts: string[] = [];
      await expect(
        runAiTaskWithFallback("readerChat", { locale: "en" }, async ({ config }) => {
          authAttempts.push(config.id);
          throw new APICallError({
            message: "Unauthorized",
            url: "https://primary.example.com/v1/chat/completions",
            requestBodyValues: {},
            statusCode: 401,
            responseBody: JSON.stringify({
              error: { code: "invalid_api_key", message: "Bad key" },
            }),
            isRetryable: false,
          });
        })
      ).rejects.toThrow(/Unauthorized/);
      expect(authAttempts).toEqual([p1.id]);

      const latestErr = listAiRequestLogs({ task: "readerChat", status: "error", limit: 1 })[0];
      expect(latestErr?.errorMessage).toContain("[provider · HTTP 401 · invalid_api_key]");
    });

    it("deprioritizes providers with open circuit breakers when healthy fallbacks exist and recovers on success", () => {
      const list = [{ id: "prov_a" }, { id: "prov_b" }];
      recordProviderFailure("prov_a", "upstream_5xx", 1000);
      recordProviderFailure("prov_a", "upstream_5xx", 2000);
      expect(isProviderCircuitOpen("prov_a", 2500)).toBe(false);

      recordProviderFailure("prov_a", "upstream_5xx", 3000);
      expect(isProviderCircuitOpen("prov_a", 4000)).toBe(true);
      expect(orderProvidersByHealth(list, 4000).map((p) => p.id)).toEqual([
        "prov_b",
        "prov_a",
      ]);
      // Single-provider list is never blocked
      expect(orderProvidersByHealth([{ id: "prov_a" }], 4000)).toHaveLength(1);
      // Cooldown expires after 30s
      expect(isProviderCircuitOpen("prov_a", 35_000)).toBe(false);

      recordProviderSuccess("prov_a");
      expect(isProviderCircuitOpen("prov_a", 4000)).toBe(false);
    });

    it("runs testProviderConnection with bounded PageWise transient retry (max 2 attempts on 500) and reports error source", async () => {
      let attempts = 0;
      globalThis.fetch = vi.fn().mockImplementation(async () => {
        attempts += 1;
        return new Response(
          JSON.stringify({
            error: { type: "server_error", message: "Upstream crashed" },
          }),
          { status: 500, headers: { "content-type": "application/json" } }
        );
      }) as typeof fetch;

      const res = await testProviderConnection({
        providerType: "openai-compatible",
        baseUrl: "https://down.example.com/v1",
        apiKey: "sk-test",
        model: "gpt-4o-mini",
      });

      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.source).toBe("provider");
        expect(res.error).toContain("HTTP 500");
      }
      expect(attempts).toBe(2);
    });
  });
});
