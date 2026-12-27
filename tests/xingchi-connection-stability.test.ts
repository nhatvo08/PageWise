import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { generateText, streamText } from "ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetDbForTests } from "@/db";
import {
  buildAiSdkProviderOptions,
  createLanguageModelFromConfig,
  DEFAULT_PROVIDER_OPTIONS,
} from "@/lib/ai/provider-factory";
import { createLongTimeoutFetch } from "@/lib/ai/long-timeout-fetch";
import { getAiFailure } from "@/lib/ai/provider-error";
import {
  collectResponsesSseAsJson,
  rewriteOpenAiResponsesRequestBody,
} from "@/lib/ai/openai-responses-compat";
import {
  createProvider,
  createProviderSchema,
  discoverProviderModels,
  runAiTaskWithFallback,
  saveAppSettings,
  testProviderConnection,
} from "@/features/settings/server";

describe("XingchiAPI & Sub2API Connection Stability", () => {
  let tmpDir: string;
  const originalDataDir = process.env.PAGEWISE_DATA_DIR;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-xingchi-"));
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

  it("caches learned Responses stream + Codex param stripping so follow-up calls succeed on try #1", async () => {
    const seenBodies: Array<Record<string, unknown>> = [];
    globalThis.fetch = vi.fn().mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as Record<
        string,
        unknown
      >;
      seenBodies.push(body);
      if (body.stream !== true || "max_output_tokens" in body) {
        return new Response(
          JSON.stringify({
            error: { type: "upstream_error", message: "Upstream request failed" },
          }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        `event: response.output_text.delta\ndata: ${JSON.stringify({
          type: "response.output_text.delta",
          delta: "Hello",
        })}\n\nevent: response.completed\ndata: ${JSON.stringify({
          type: "response.completed",
          response: { id: "resp_1", model: "gpt-6.3-astra", output: [] },
        })}\n\n`,
        {
          status: 200,
          headers: { "Content-Type": "text/event-stream; charset=utf-8" },
        }
      );
    }) as typeof fetch;

    const cfg = {
      id: "xingchi-cached",
      name: "Xingchi",
      providerType: "openai-compatible" as const,
      baseUrl: "https://api.xingchiapi.com/v1",
      apiKey: "sk-test",
      model: "gpt-6.3-astra",
      embeddingModel: "",
      temperature: 0.4,
      maxTokens: 2048,
      options: { ...DEFAULT_PROVIDER_OPTIONS, openaiApiMode: "responses" as const },
    };

    const first = await generateText({
      model: createLanguageModelFromConfig(cfg),
      prompt: "First call",
      maxOutputTokens: 256,
    });
    expect(first.text).toBe("Hello");
    expect(seenBodies).toHaveLength(2);

    // Second call uses cached endpoint profile -> single round-trip!
    const second = await generateText({
      model: createLanguageModelFromConfig(cfg),
      prompt: "Second call",
      maxOutputTokens: 256,
    });
    expect(second.text).toBe("Hello");
    expect(seenBodies).toHaveLength(3);
    expect(seenBodies[2].stream).toBe(true);
    expect(seenBodies[2]).not.toHaveProperty("max_output_tokens");
  });

  it("normalizes quirky streaming Responses SSE (missing item_id, response.done, text only in done)", async () => {
    globalThis.fetch = vi.fn().mockImplementation(async () => {
      // Single-newline framing, missing item_id, alias response.done, missing annotations
      const rawSse = [
        `data: ${JSON.stringify({ type: "response.created", response: { id: "resp_q" } })}`,
        `data: ${JSON.stringify({ type: "response.output_text.delta", delta: "Xin " })}`,
        `data: ${JSON.stringify({ type: "response.output_text.delta", delta: "chao" })}`,
        `data: ${JSON.stringify({
          type: "response.done",
          response: { usage: { input_tokens: 4, output_tokens: 2 } },
        })}`,
        "",
      ].join("\n");
      return new Response(rawSse, {
        status: 200,
        headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      });
    }) as typeof fetch;

    const model = createLanguageModelFromConfig({
      id: "xingchi-stream",
      name: "Xingchi Stream",
      providerType: "openai-compatible",
      baseUrl: "https://api.xingchiapi.com/v1",
      apiKey: "sk-test",
      model: "gpt-5",
      embeddingModel: "",
      temperature: 0.4,
      maxTokens: 2048,
      options: { ...DEFAULT_PROVIDER_OPTIONS, openaiApiMode: "responses" },
    });

    const streamed = streamText({ model, prompt: "Greet", maxRetries: 0 });
    expect(await streamed.text).toBe("Xin chao");
  });

  it("synthesizes missing text delta when a streaming Responses relay only emits text inside output_item.done", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        [
          `event: response.output_item.done\ndata: ${JSON.stringify({
            type: "response.output_item.done",
            output_index: 0,
            item: {
              type: "message",
              role: "assistant",
              content: [{ type: "output_text", text: "Recovered full text" }],
            },
          })}\n\n`,
          `event: response.completed\ndata: ${JSON.stringify({
            type: "response.completed",
            response: { status: "completed" },
          })}\n\n`,
        ].join(""),
        {
          status: 200,
          headers: { "Content-Type": "text/event-stream; charset=utf-8" },
        }
      )
    ) as typeof fetch;

    const model = createLanguageModelFromConfig({
      id: "xingchi-no-delta",
      name: "Xingchi",
      providerType: "openai-compatible",
      baseUrl: "https://api.xingchiapi.com/v1",
      apiKey: "sk-test",
      model: "gpt-5",
      embeddingModel: "",
      temperature: 0.4,
      maxTokens: 2048,
      options: { ...DEFAULT_PROVIDER_OPTIONS, openaiApiMode: "responses" },
    });

    const streamed = streamText({ model, prompt: "Hi", maxRetries: 0 });
    expect(await streamed.text).toBe("Recovered full text");
  });

  it("surfaces response.failed in SSE bridge as an HTTP error instead of empty 200 OK", async () => {
    const failedSse = new Response(
      `event: response.failed\ndata: ${JSON.stringify({
        type: "response.failed",
        response: {
          error: {
            code: "rate_limit_exceeded",
            message: "Upstream account pool is rate limited",
          },
        },
      })}\n\n`,
      { status: 200, headers: { "Content-Type": "text/event-stream" } }
    );
    const bridged = await collectResponsesSseAsJson(failedSse);
    expect(bridged.status).toBe(429);
    const json = (await bridged.json()) as { error?: { message?: string } };
    expect(json.error?.message).toContain("rate limited");
  });

  it("sets store=false for custom OpenAI Responses providers and strips item_reference inputs", () => {
    const opts = buildAiSdkProviderOptions({
      name: "Xingchi OpenAI",
      providerType: "openai",
      baseUrl: "https://api.xingchiapi.com/v1",
      model: "gpt-5",
      temperature: 0.4,
      maxTokens: 2048,
      options: { ...DEFAULT_PROVIDER_OPTIONS, openaiApiMode: "responses" },
    });
    expect(opts).toMatchObject({ openai: { store: false } });

    const rewritten = JSON.parse(
      rewriteOpenAiResponsesRequestBody(
        JSON.stringify({
          model: "gpt-5",
          previous_response_id: "resp_prev",
          store: true,
          input: [
            { type: "item_reference", id: "rs_123" },
            { role: "user", content: [{ type: "input_text", text: "Hi" }] },
          ],
        })
      )
    ) as { store: boolean; previous_response_id?: string; input: unknown[] };
    expect(rewritten.store).toBe(false);
    expect(rewritten.previous_response_id).toBeUndefined();
    expect(rewritten.input).toHaveLength(1);
  });

  it("auto-falls back at runtime from /chat/completions to /responses in auto mode and caches it", async () => {
    const seenUrls: string[] = [];
    globalThis.fetch = vi.fn().mockImplementation(async (url) => {
      const urlStr = String(url);
      seenUrls.push(urlStr);
      if (urlStr.endsWith("/chat/completions")) {
        return new Response(
          JSON.stringify({
            error: {
              code: "chat_completions_disabled",
              message: "chat_completions_disabled: use /v1/responses",
            },
          }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          id: "resp_auto_1",
          created_at: 1700000000,
          status: "completed",
          model: "gpt-5",
          output: [
            {
              type: "message",
              id: "msg_1",
              role: "assistant",
              content: [{ type: "output_text", text: "AutoOK" }],
            },
          ],
          usage: { input_tokens: 4, output_tokens: 2 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const cfg = {
      id: "xingchi-auto",
      name: "Xingchi Auto",
      providerType: "openai-compatible" as const,
      baseUrl: "https://api.xingchiapi.com/v1",
      apiKey: "sk-test",
      model: "gpt-5",
      embeddingModel: "",
      temperature: 0.4,
      maxTokens: 2048,
      options: { ...DEFAULT_PROVIDER_OPTIONS, openaiApiMode: "auto" as const },
    };

    const r1 = await generateText({
      model: createLanguageModelFromConfig(cfg),
      prompt: "Ping 1",
      maxRetries: 0,
    });
    expect(r1.text).toBe("AutoOK");

    // Second call skips /chat/completions completely
    const r2 = await generateText({
      model: createLanguageModelFromConfig(cfg),
      prompt: "Ping 2",
      maxRetries: 0,
    });
    expect(r2.text).toBe("AutoOK");
    expect(seenUrls).toEqual([
      "https://api.xingchiapi.com/v1/chat/completions",
      "https://api.xingchiapi.com/v1/responses",
      "https://api.xingchiapi.com/v1/responses",
    ]);
  });

  it("bridges stream-only Anthropic relays when non-streaming generateText returns 403 batch_processing_not_allowed", async () => {
    const seenStreams: Array<boolean | undefined> = [];
    globalThis.fetch = vi.fn().mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { stream?: boolean };
      seenStreams.push(body.stream);
      if (body.stream !== true) {
        return new Response(
          JSON.stringify({
            error: {
              code: "batch_processing_not_allowed",
              message: "本站仅支持流式交互编程（stream=true）",
            },
          }),
          { status: 403, headers: { "Content-Type": "application/json" } }
        );
      }
      const sse = [
        `event: message_start\ndata: ${JSON.stringify({
          type: "message_start",
          message: {
            id: "msg_a1",
            type: "message",
            role: "assistant",
            model: "claude-sonnet-4-20250514",
            content: [],
            usage: { input_tokens: 5, output_tokens: 0 },
          },
        })}\n\n`,
        `event: content_block_start\ndata: ${JSON.stringify({
          type: "content_block_start",
          index: 0,
          content_block: { type: "text", text: "" },
        })}\n\n`,
        `event: content_block_delta\ndata: ${JSON.stringify({
          type: "content_block_delta",
          index: 0,
          delta: { type: "text_delta", text: "Claude SSE OK" },
        })}\n\n`,
        `event: message_delta\ndata: ${JSON.stringify({
          type: "message_delta",
          delta: { stop_reason: "end_turn" },
          usage: { output_tokens: 3 },
        })}\n\n`,
      ].join("");
      return new Response(sse, {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      });
    }) as typeof fetch;

    const model = createLanguageModelFromConfig({
      id: "xingchi-claude-stream",
      name: "Xingchi Claude",
      providerType: "anthropic",
      baseUrl: "https://api.xingchiapi.com",
      apiKey: "sk-ant-test",
      model: "claude-sonnet-4-20250514",
      embeddingModel: "",
      temperature: 0.4,
      maxTokens: 1024,
      options: DEFAULT_PROVIDER_OPTIONS,
    });

    const res = await generateText({ model, prompt: "Hi", maxRetries: 0 });
    expect(res.text).toBe("Claude SSE OK");
    expect(seenStreams).toEqual([undefined, true]);
  });

  it("does not abort immediately when testing connection with timeoutMs=0 (unlimited) and reports detectedApiMode", async () => {
    const server = http.createServer((req, res) => {
      req.resume();
      if (req.url?.endsWith("/chat/completions")) {
        res.writeHead(400, { "content-type": "application/json" });
        res.end(
          JSON.stringify({ error: { code: "chat_completions_disabled" } })
        );
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          id: "resp_unlim",
          created_at: 1700000000,
          status: "completed",
          model: "gpt-5",
          output: [
            {
              type: "message",
              id: "msg_u",
              role: "assistant",
              content: [{ type: "output_text", text: "OK", annotations: [] }],
            },
          ],
          usage: { input_tokens: 3, output_tokens: 1 },
        })
      );
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;

    try {
      // Must not fail with 0ms AbortSignal.timeout(0) and must work end-to-end over long-timeout transport
      const res = await testProviderConnection({
        providerType: "openai-compatible",
        baseUrl: `http://127.0.0.1:${port}/v1`,
        apiKey: "sk-test",
        model: "gpt-5",
        options: { timeoutMs: 0, openaiApiMode: "auto" },
      });
      expect(res).toMatchObject({
        ok: true,
        reply: "OK",
        detectedApiMode: "responses",
      });
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it("decompresses gzip responses in long-timeout HTTP transport", async () => {
    const server = http.createServer((_req, res) => {
      const payload = zlib.gzipSync(
        Buffer.from(JSON.stringify({ ok: true, message: "decompressed" }))
      );
      res.writeHead(200, {
        "content-type": "application/json",
        "content-encoding": "gzip",
        "content-length": String(payload.byteLength),
      });
      res.end(payload);
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;

    try {
      const longFetch = createLongTimeoutFetch(0);
      const res = await longFetch(`http://127.0.0.1:${port}/v1/responses`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ping: 1 }),
      });
      expect(res.status).toBe(200);
      expect(res.headers.get("content-encoding")).toBeNull();
      expect(await res.json()).toEqual({ ok: true, message: "decompressed" });
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it("classifies transient network drops and retryable stream errors as temporary and retries them", async () => {
    const resetErr = new TypeError("fetch failed", {
      cause: Object.assign(new Error("read ECONNRESET"), { code: "ECONNRESET" }),
    });
    expect(getAiFailure(resetErr)).toMatchObject({
      status: 503,
      temporary: true,
    });

    const timeoutCauseErr = new TypeError("fetch failed", {
      cause: Object.assign(new Error("Headers Timeout Error"), {
        code: "UND_ERR_HEADERS_TIMEOUT",
      }),
    });
    expect(getAiFailure(timeoutCauseErr)).toMatchObject({
      status: 504,
      temporary: true,
    });

    const streamErr = Object.assign(new Error("upstream overloaded"), {
      name: "AI_StreamProviderError",
      statusCode: 503,
      isRetryable: true,
    });
    expect(getAiFailure(streamErr)).toMatchObject({
      status: 503,
      temporary: true,
    });

    createProvider(
      createProviderSchema.parse({
        name: "Xingchi",
        providerType: "openai-compatible",
        baseUrl: "https://api.xingchiapi.com/v1",
        apiKey: "sk-test",
        model: "gpt-5",
        isDefaultChat: true,
      })
    );
    saveAppSettings({ aiMaxRetries: 1 });

    let attempts = 0;
    const output = await runAiTaskWithFallback("readerChat", {}, async () => {
      attempts += 1;
      if (attempts === 1) throw resetErr;
      return "recovered-after-reset";
    });
    expect(output).toBe("recovered-after-reset");
    expect(attempts).toBe(2);
  });

  it("discovers Google bare-origin relays via /v1beta/models and retries transient 502s", async () => {
    const seenUrls: string[] = [];
    globalThis.fetch = vi.fn().mockImplementation(async (url) => {
      seenUrls.push(String(url));
      if (seenUrls.length === 1) {
        return new Response("Bad Gateway", { status: 502 });
      }
      return new Response(
        JSON.stringify({
          models: [{ name: "models/gemini-2.5-pro", displayName: "Gemini 2.5 Pro" }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const res = await discoverProviderModels({
      providerType: "google",
      baseUrl: "https://api.xingchiapi.com",
      apiKey: "AIza-test",
    });
    expect(res.models.map((m) => m.id)).toEqual(["gemini-2.5-pro"]);
    expect(seenUrls[0]).toContain("https://api.xingchiapi.com/v1beta/models");
    expect(seenUrls).toHaveLength(2);
  });

  it("progressively strips include & reasoning.summary on opaque 400 from Codex/sub2api Responses relays", async () => {
    const seenBodies: Array<Record<string, unknown>> = [];
    globalThis.fetch = vi.fn().mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as Record<
        string,
        unknown
      >;
      seenBodies.push(body);
      if (
        "max_output_tokens" in body ||
        "include" in body ||
        (body.reasoning &&
          typeof body.reasoning === "object" &&
          "summary" in (body.reasoning as Record<string, unknown>))
      ) {
        return new Response(
          JSON.stringify({
            error: { type: "upstream_error", message: "Upstream request failed" },
          }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        `event: response.output_text.delta\ndata: ${JSON.stringify({
          type: "response.output_text.delta",
          delta: "Stripped OK",
        })}\n\nevent: response.completed\ndata: ${JSON.stringify({
          type: "response.completed",
          response: { id: "resp_strip", status: "completed", output: [] },
        })}\n\n`,
        {
          status: 200,
          headers: { "Content-Type": "text/event-stream; charset=utf-8" },
        }
      );
    }) as typeof fetch;

    const model = createLanguageModelFromConfig({
      id: "xingchi-strip-extras",
      name: "Xingchi",
      providerType: "openai-compatible",
      baseUrl: "https://api.xingchiapi.com/v1",
      apiKey: "sk-test",
      model: "gpt-5",
      embeddingModel: "",
      temperature: 0.4,
      maxTokens: 2048,
      options: {
        ...DEFAULT_PROVIDER_OPTIONS,
        openaiApiMode: "responses",
        reasoningEffort: "medium",
      },
    });

    const res = await generateText({
      model,
      prompt: "Test",
      maxOutputTokens: 256,
      providerOptions: {
        openai: { store: false, reasoningEffort: "medium", reasoningSummary: "auto" },
      },
    });
    expect(res.text).toBe("Stripped OK");
    expect(seenBodies.length).toBeGreaterThanOrEqual(2);
    const last = seenBodies[seenBodies.length - 1];
    expect(last).not.toHaveProperty("max_output_tokens");
    expect(last).not.toHaveProperty("include");
    expect(last.reasoning).toEqual({ effort: "medium" });
  });

  it("bridges stream-only /v1/chat/completions relays on 403 batch_processing_not_allowed", async () => {
    const seenStreams: Array<boolean | undefined> = [];
    globalThis.fetch = vi.fn().mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { stream?: boolean };
      seenStreams.push(body.stream);
      if (body.stream !== true) {
        return new Response(
          JSON.stringify({
            error: {
              code: "batch_processing_not_allowed",
              message: "stream=true is required",
            },
          }),
          { status: 403, headers: { "Content-Type": "application/json" } }
        );
      }
      const sse = [
        `data: ${JSON.stringify({
          id: "chatcmpl_1",
          choices: [{ index: 0, delta: { role: "assistant", content: "Stream " } }],
        })}\n\n`,
        `data: ${JSON.stringify({
          id: "chatcmpl_1",
          choices: [{ index: 0, delta: { content: "bridged" }, finish_reason: "stop" }],
          usage: { prompt_tokens: 4, completion_tokens: 2, total_tokens: 6 },
        })}\n\n`,
        `data: [DONE]\n\n`,
      ].join("");
      return new Response(sse, {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      });
    }) as typeof fetch;

    const model = createLanguageModelFromConfig({
      id: "xingchi-chat-stream-only",
      name: "Xingchi Chat",
      providerType: "openai-compatible",
      baseUrl: "https://relay.example.com/v1",
      apiKey: "sk-test",
      model: "deepseek-chat",
      embeddingModel: "",
      temperature: 0.4,
      maxTokens: 1024,
      options: { ...DEFAULT_PROVIDER_OPTIONS, openaiApiMode: "chat" },
    });

    const res = await generateText({ model, prompt: "Hi", maxRetries: 0 });
    expect(res.text).toBe("Stream bridged");
    expect(seenStreams).toEqual([undefined, true]);
  });
});
