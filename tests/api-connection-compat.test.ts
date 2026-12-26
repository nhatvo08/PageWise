import fs from "fs";
import os from "os";
import path from "path";
import { generateText } from "ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetDbForTests } from "@/db";
import {
  createLanguageModelFromConfig,
  DEFAULT_PROVIDER_OPTIONS,
  normalizeProviderBaseUrl,
} from "@/lib/ai/provider-factory";
import { resolveSdkBaseUrl } from "@/lib/ai/provider-endpoint-security";
import {
  DEFAULT_CLAUDE_COMPAT_USER_AGENT,
  DEFAULT_CODEX_COMPAT_USER_AGENT,
} from "@/lib/ai/provider-request-fetch";
import {
  discoverProviderModels,
  testProviderConnection,
} from "@/features/settings/server";

describe("Universal AI API Connection Compatibility Layer", () => {
  let tmpDir: string;
  const originalDataDir = process.env.PAGEWISE_DATA_DIR;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-api-compat-"));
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

  it("normalizes endpoint suffixes and resolves bare-origin SDK base URLs", () => {
    expect(
      normalizeProviderBaseUrl("https://api.xingchiapi.com/v1/messages/")
    ).toBe("https://api.xingchiapi.com/v1");
    expect(
      normalizeProviderBaseUrl("https://api.xingchiapi.com/v1/models")
    ).toBe("https://api.xingchiapi.com/v1");
    expect(
      resolveSdkBaseUrl("anthropic", "https://api.xingchiapi.com")
    ).toBe("https://api.xingchiapi.com/v1");
    expect(
      resolveSdkBaseUrl("anthropic", "https://api.xingchiapi.com/custom")
    ).toBe("https://api.xingchiapi.com/custom");
    expect(
      resolveSdkBaseUrl("google", "https://relay.example.com")
    ).toBe("https://relay.example.com/v1beta");
  });

  it("bridges stream-only /v1/responses relays and populates default instructions", async () => {
    const seenBodies: Array<Record<string, unknown>> = [];
    const seenUserAgents: string[] = [];

    globalThis.fetch = vi.fn().mockImplementation(async (_url, init) => {
      const headers = new Headers(init?.headers);
      seenUserAgents.push(headers.get("user-agent") ?? "");
      const body = JSON.parse(String(init?.body ?? "{}")) as Record<
        string,
        unknown
      >;
      seenBodies.push(body);

      if (body.stream !== true) {
        return new Response(
          JSON.stringify({
            error: { message: "Stream must be set to true" },
          }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }

      const completedEvent = {
        type: "response.completed",
        response: {
          id: "resp_stream_1",
          object: "response",
          created_at: 1700000000,
          status: "completed",
          model: "gpt-5",
          output: [
            {
              type: "message",
              id: "msg_stream_1",
              status: "completed",
              role: "assistant",
              content: [
                { type: "output_text", text: "OK", annotations: [] },
              ],
            },
          ],
          usage: { input_tokens: 4, output_tokens: 2, total_tokens: 6 },
        },
      };

      return new Response(
        `event: response.completed\ndata: ${JSON.stringify(completedEvent)}\n\n`,
        {
          status: 200,
          headers: { "Content-Type": "text/event-stream; charset=utf-8" },
        }
      );
    }) as typeof fetch;

    // Works even when providerType is native "openai" with a custom baseUrl
    const model = createLanguageModelFromConfig({
      id: "xingchi-openai",
      name: "Xingchi OpenAI",
      providerType: "openai",
      baseUrl: "https://api.xingchiapi.com/v1",
      apiKey: "sk-test",
      model: "gpt-5",
      embeddingModel: "",
      temperature: 0.4,
      maxTokens: 2048,
      options: {
        ...DEFAULT_PROVIDER_OPTIONS,
        openaiApiMode: "responses",
      },
    });

    const result = await generateText({
      model,
      prompt: "Reply OK",
    });

    expect(result.text).toBe("OK");
    expect(seenBodies).toHaveLength(2);
    expect(seenBodies[0].stream).not.toBe(true);
    expect(seenBodies[1].stream).toBe(true);
    expect(typeof seenBodies[0].instructions).toBe("string");
    expect(String(seenBodies[0].instructions).length).toBeGreaterThan(0);
    expect(seenUserAgents).toEqual([
      DEFAULT_CODEX_COMPAT_USER_AGENT,
      DEFAULT_CODEX_COMPAT_USER_AGENT,
    ]);
  });

  it("retries Anthropic relays on 403 client_not_allowed with Claude CLI User-Agent and resolves bare origin", async () => {
    const seenUrls: string[] = [];
    const seenUserAgents: string[] = [];

    globalThis.fetch = vi.fn().mockImplementation(async (url, init) => {
      seenUrls.push(String(url));
      const ua = new Headers(init?.headers).get("user-agent") ?? "";
      seenUserAgents.push(ua);
      if (ua !== DEFAULT_CLAUDE_COMPAT_USER_AGENT) {
        return new Response(
          JSON.stringify({
            error: {
              type: "client_not_allowed",
              message: "仅支持编程客户端访问",
            },
          }),
          { status: 403, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          id: "msg_claude_1",
          type: "message",
          role: "assistant",
          model: "claude-sonnet-4-20250514",
          content: [{ type: "text", text: "Hello from Claude relay" }],
          stop_reason: "end_turn",
          usage: { input_tokens: 5, output_tokens: 4 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const model = createLanguageModelFromConfig({
      id: "xingchi-claude",
      name: "Xingchi Claude",
      providerType: "anthropic",
      baseUrl: "https://api.xingchiapi.com",
      apiKey: "sk-ant-test",
      model: "claude-sonnet-4-20250514",
      embeddingModel: "",
      temperature: 0.4,
      maxTokens: 2048,
      options: DEFAULT_PROVIDER_OPTIONS,
    });

    const result = await generateText({ model, prompt: "Hi" });
    expect(result.text).toBe("Hello from Claude relay");
    expect(seenUrls).toEqual([
      "https://api.xingchiapi.com/v1/messages",
      "https://api.xingchiapi.com/v1/messages",
    ]);
    expect(seenUserAgents[1]).toBe(DEFAULT_CLAUDE_COMPAT_USER_AGENT);
  });

  it("retries missing /v1 on 404 and strips unsupported optional params on 400", async () => {
    const seenUrls: string[] = [];
    const seenBodies: Array<Record<string, unknown>> = [];

    globalThis.fetch = vi.fn().mockImplementation(async (url, init) => {
      const urlStr = String(url);
      seenUrls.push(urlStr);
      const body = JSON.parse(String(init?.body ?? "{}")) as Record<
        string,
        unknown
      >;
      seenBodies.push(body);

      if (urlStr === "https://relay.example.com/chat/completions") {
        return new Response("Not Found", { status: 404 });
      }
      if ("temperature" in body) {
        return new Response(
          JSON.stringify({
            error: {
              message:
                "Unsupported parameter: 'temperature' is not supported with this model.",
            },
          }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          id: "chatcmpl-1",
          object: "chat.completion",
          created: 1700000000,
          model: "custom-reasoning-model",
          choices: [
            {
              index: 0,
              message: { role: "assistant", content: "Recovered" },
              finish_reason: "stop",
            },
          ],
          usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const model = createLanguageModelFromConfig({
      id: "bare-relay",
      name: "Bare Relay",
      providerType: "openai-compatible",
      baseUrl: "https://relay.example.com",
      apiKey: "sk-test",
      model: "custom-reasoning-model",
      embeddingModel: "",
      temperature: 0.7,
      maxTokens: 1024,
      options: DEFAULT_PROVIDER_OPTIONS,
    });

    const result = await generateText({
      model,
      prompt: "Ping",
      temperature: 0.7,
    });

    expect(result.text).toBe("Recovered");
    expect(seenUrls).toEqual([
      "https://relay.example.com/chat/completions",
      "https://relay.example.com/v1/chat/completions",
      "https://relay.example.com/v1/chat/completions",
    ]);
    expect(seenBodies[1]).toHaveProperty("temperature", 0.7);
    expect(seenBodies[2]).not.toHaveProperty("temperature");
  });

  it("auto-falls back to Responses API in testProviderConnection when chat/completions is disabled", async () => {
    const seenUrls: string[] = [];

    globalThis.fetch = vi.fn().mockImplementation(async (url) => {
      const urlStr = String(url);
      seenUrls.push(urlStr);
      if (urlStr.endsWith("/chat/completions")) {
        return new Response(
          JSON.stringify({
            error: {
              code: "chat_completions_disabled",
              message: "chat_completions_disabled: please use /v1/responses",
            },
          }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          id: "resp_ok",
          object: "response",
          created_at: 1700000000,
          status: "completed",
          model: "gpt-5",
          output: [
            {
              type: "message",
              id: "msg_ok",
              status: "completed",
              role: "assistant",
              content: [{ type: "output_text", text: "OK", annotations: [] }],
            },
          ],
          usage: { input_tokens: 4, output_tokens: 1, total_tokens: 5 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const res = await testProviderConnection({
      providerType: "openai-compatible",
      baseUrl: "https://api.xingchiapi.com/v1",
      apiKey: "sk-test",
      model: "gpt-5",
    });

    expect(res).toMatchObject({ ok: true, reply: "OK" });
    expect(seenUrls).toEqual([
      "https://api.xingchiapi.com/v1/chat/completions",
      "https://api.xingchiapi.com/v1/responses",
    ]);
  });

  it("bridges HTTP 403 batch_processing_not_allowed (stream=true required) on Xingchi Responses API", async () => {
    const seenStreams: Array<boolean | undefined> = [];

    globalThis.fetch = vi.fn().mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as Record<
        string,
        unknown
      >;
      seenStreams.push(
        typeof body.stream === "boolean" ? body.stream : undefined
      );

      if (body.stream !== true) {
        return new Response(
          JSON.stringify({
            error: {
              code: "batch_processing_not_allowed",
              message:
                "本站仅支持流式交互编程（stream=true），不支持非流式同步调用与批处理脚本",
            },
          }),
          { status: 403, headers: { "Content-Type": "application/json" } }
        );
      }

      return new Response(
        `event: response.output_text.delta\ndata: ${JSON.stringify({
          type: "response.output_text.delta",
          delta: "OK",
        })}\n\ndata: [DONE]\n\n`,
        {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        }
      );
    }) as typeof fetch;

    const res = await testProviderConnection({
      providerType: "openai-compatible",
      baseUrl: "https://api.xingchiapi.com/v1",
      apiKey: "sk-test",
      model: "gpt-6.1-sol",
      options: { openaiApiMode: "responses" },
    });

    expect(res).toMatchObject({ ok: true, reply: "OK" });
    expect(seenStreams).toEqual([undefined, true]);
  });

  it("recovers from opaque HTTP 400 Upstream request failed on Xingchi/sub2api Responses relays by enabling stream and stripping max_output_tokens", async () => {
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
            error: {
              type: "upstream_error",
              message: "Upstream request failed",
            },
          }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }

      return new Response(
        `event: response.completed\ndata: ${JSON.stringify({
          type: "response.completed",
          response: {
            id: "resp_xingchi_astra",
            object: "response",
            created_at: 1700000000,
            status: "completed",
            model: "gpt-6.3-astra",
            output: [
              {
                type: "message",
                id: "msg_astra_1",
                status: "completed",
                role: "assistant",
                content: [{ type: "output_text", text: "OK", annotations: [] }],
              },
            ],
            usage: { input_tokens: 6, output_tokens: 1, total_tokens: 7 },
          },
        })}\n\n`,
        {
          status: 200,
          headers: { "Content-Type": "text/event-stream; charset=utf-8" },
        }
      );
    }) as typeof fetch;

    const res = await testProviderConnection({
      providerType: "openai-compatible",
      baseUrl: "https://api.xingchiapi.com/v1/responses",
      apiKey: "sk-test",
      model: "gpt-6.3-astra",
      options: { openaiApiMode: "responses" },
    });

    expect(res).toMatchObject({ ok: true, reply: "OK" });
    expect(seenBodies).toHaveLength(2);
    expect(seenBodies[0].stream).not.toBe(true);
    expect(seenBodies[0]).toHaveProperty("max_output_tokens", 256);
    expect(seenBodies[1].stream).toBe(true);
    expect(seenBodies[1]).not.toHaveProperty("max_output_tokens");
  });

  it("strips max_output_tokens on streaming Responses requests when relay returns opaque HTTP 400 Upstream request failed", async () => {
    const seenBodies: Array<Record<string, unknown>> = [];

    globalThis.fetch = vi.fn().mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as Record<
        string,
        unknown
      >;
      seenBodies.push(body);

      if ("max_output_tokens" in body) {
        return new Response(
          JSON.stringify({
            error: { message: "Upstream request failed" },
          }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }

      return new Response(
        `event: response.completed\ndata: ${JSON.stringify({
          type: "response.completed",
          response: {
            id: "resp_stream_chat",
            object: "response",
            created_at: 1700000000,
            status: "completed",
            model: "gpt-6.3-astra",
            output: [],
          },
        })}\n\n`,
        {
          status: 200,
          headers: { "Content-Type": "text/event-stream; charset=utf-8" },
        }
      );
    }) as typeof fetch;

    const { createOpenAiResponsesCompatFetch } = await import(
      "@/lib/ai/openai-responses-compat"
    );
    const compatFetch = createOpenAiResponsesCompatFetch();
    const response = await compatFetch("https://api.xingchiapi.com/v1/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-6.3-astra",
        stream: true,
        max_output_tokens: 4096,
        input: [
          { role: "user", content: [{ type: "input_text", text: "Hi" }] },
        ],
      }),
    });

    expect(response.status).toBe(200);
    expect(seenBodies).toHaveLength(2);
    expect(seenBodies[0]).toHaveProperty("max_output_tokens", 4096);
    expect(seenBodies[1]).not.toHaveProperty("max_output_tokens");
    expect(seenBodies[1].stream).toBe(true);
  });

  it("discovers models with 403 client_not_allowed UA retry and bare-origin /v1 fallback", async () => {
    const seenUrls: string[] = [];
    const seenUserAgents: string[] = [];

    globalThis.fetch = vi.fn().mockImplementation(async (url, init) => {
      const urlStr = String(url);
      const ua = new Headers(init?.headers).get("user-agent") ?? "";
      seenUrls.push(urlStr);
      seenUserAgents.push(ua);

      if (urlStr === "https://api.xingchiapi.com/models") {
        return new Response("Not Found", { status: 404 });
      }
      if (ua !== DEFAULT_CODEX_COMPAT_USER_AGENT) {
        return new Response(
          JSON.stringify({ error: { code: "client_not_allowed" } }),
          { status: 403, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          data: [{ id: "gpt-5", owned_by: "xingchi" }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const res = await discoverProviderModels({
      providerType: "openai-compatible",
      baseUrl: "https://api.xingchiapi.com",
      apiKey: "sk-test",
    });

    expect(res.models).toEqual([
      { id: "gpt-5", label: "gpt-5", kind: "chat", ownedBy: "xingchi" },
    ]);
    expect(seenUrls).toEqual([
      "https://api.xingchiapi.com/models",
      "https://api.xingchiapi.com/v1/models",
      "https://api.xingchiapi.com/v1/models",
    ]);
    expect(seenUserAgents[2]).toBe(DEFAULT_CODEX_COMPAT_USER_AGENT);
  });
});
