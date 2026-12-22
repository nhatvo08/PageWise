import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { tool } from "ai";
import { z } from "zod";
import { convertArrayToReadableStream, MockLanguageModelV3 } from "ai/test";
import { getDb, resetDbForTests, schema } from "@/db";
import { executeSandboxedJavaScript } from "@/lib/ai/fallback-tools";
import {
  buildAiSdkProviderOptions,
  DEFAULT_PROVIDER_OPTIONS,
} from "@/lib/ai/provider-options";
import {
  dismissActionCard,
  DsmlTextStreamFilter,
  resetChatRunManagerForTests,
  runChatStream,
  switchActiveBranch,
  type ChatMessagePart,
} from "@/features/chat/server";
import {
  applyStreamEvent,
  buildAccumulatorParts,
  buildSandboxedHtmlDoc,
  createStreamAccumulator,
  parseCsvRows,
} from "@/features/chat";
import {
  buildWorkspaceAgentTools,
  getStandaloneSessionById,
} from "@/features/standalone-chat/server";

describe("Phase 1: Core Chat Harness Bugfixes & Security Hardening", () => {
  let tmpDir: string;
  const prevDir = process.env.PAGEWISE_DATA_DIR;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-phase1-harness-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
    resetChatRunManagerForTests();
  });

  afterEach(() => {
    resetChatRunManagerForTests();
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (prevDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
    else process.env.PAGEWISE_DATA_DIR = prevDir;
  });

  it("defends JS code sandbox against hostile console.log toJSON infinite loops", () => {
    const start = Date.now();
    const res = executeSandboxedJavaScript(
      `console.log({ toJSON() { while (true) {} } });`,
      150
    );
    const elapsed = Date.now() - start;
    expect(res.ok).toBe(false);
    expect(elapsed).toBeLessThan(2000);
    expect(res.stderr.toLowerCase()).toContain("timed out");
  });

  it("preserves provider-level reasoning settings when runtime overrides are auto/null and respects model capabilities", () => {
    const gemini25Flash = {
      name: "Gemini",
      providerType: "google" as const,
      model: "gemini-2.5-flash",
      temperature: 0.4,
      maxTokens: 4096,
      options: {
        ...DEFAULT_PROVIDER_OPTIONS,
        reasoningEffort: "high" as const,
        thinkingBudget: 8192,
      },
    };
    // Default runtime overrides ("auto", null) must NOT wipe saved provider settings
    expect(
      buildAiSdkProviderOptions(gemini25Flash, {
        reasoningEffort: "auto",
        thinkingBudget: null,
        includeThoughts: true,
      })
    ).toEqual({
      google: {
        thinkingConfig: {
          thinkingBudget: 8192,
          includeThoughts: true,
        },
      },
    });

    // Gemini 2.5 without explicit budget maps effort to numeric thinkingBudget (not Gemini 3 thinkingLevel)
    expect(
      buildAiSdkProviderOptions(
        { ...gemini25Flash, options: { ...DEFAULT_PROVIDER_OPTIONS } },
        { reasoningEffort: "medium", includeThoughts: true }
      )
    ).toEqual({
      google: {
        thinkingConfig: {
          thinkingBudget: 8192,
          includeThoughts: true,
        },
      },
    });

    // Gemini 3 uses thinkingLevel
    expect(
      buildAiSdkProviderOptions(
        {
          ...gemini25Flash,
          model: "gemini-3.0-flash",
          options: { ...DEFAULT_PROVIDER_OPTIONS },
        },
        { reasoningEffort: "medium", includeThoughts: true }
      )
    ).toEqual({
      google: {
        thinkingConfig: {
          thinkingLevel: "medium",
          includeThoughts: true,
        },
      },
    });

    // Gemini 2.5 Pro must NOT receive thinkingBudget: 0 when effort is "none"
    expect(
      buildAiSdkProviderOptions(
        {
          ...gemini25Flash,
          model: "gemini-2.5-pro",
          options: { ...DEFAULT_PROVIDER_OPTIONS },
        },
        { reasoningEffort: "none" }
      )
    ).toEqual({
      google: {
        thinkingConfig: {
          includeThoughts: false,
        },
      },
    });

    // OpenAI o4-mini and OpenAI-compatible DeepSeek must NOT receive invalid reasoningEffort: "none"
    expect(
      buildAiSdkProviderOptions(
        {
          name: "OpenAI",
          providerType: "openai",
          model: "o4-mini",
          temperature: 0.4,
          maxTokens: 4096,
        },
        { reasoningEffort: "none" }
      )
    ).toBeUndefined();
    expect(
      buildAiSdkProviderOptions(
        {
          name: "DeepSeek",
          providerType: "openai-compatible",
          model: "deepseek-reasoner",
          temperature: 0.4,
          maxTokens: 4096,
        },
        { reasoningEffort: "none" }
      )
    ).toBeUndefined();
  });

  it("preserves trailing '<' on DsmlTextStreamFilter flush and ignores self-closing DSML tags", () => {
    const filter = new DsmlTextStreamFilter();
    const out: string[] = [];
    filter.push("x <｜DSML｜noop /> y <", (t) => out.push(t));
    filter.flush((t) => out.push(t));
    expect(out.join("")).toBe("x  y <");
  });

  it("emits recovered DSML tool events and fallback notices live in NDJSON stream", async () => {
    const dsmlReply = `Checking...\n<｜DSML｜ calls><｜DSML｜ invoke name="propose_create_note"><｜DSML｜ parameter name="title" string="true">Live Card</｜DSML｜ parameter><｜DSML｜ parameter name="contentMarkdown" string="true">Hello world</｜DSML｜ parameter></｜DSML｜ invoke></｜DSML｜ calls>`;
    const model = new MockLanguageModelV3({
      doStream: async () => ({
        stream: convertArrayToReadableStream([
          { type: "stream-start", warnings: [] },
          { type: "text-start", id: "t" },
          { type: "text-delta", id: "t", delta: dsmlReply },
          { type: "text-end", id: "t" },
          {
            type: "finish",
            finishReason: { unified: "stop", raw: "stop" },
            usage: {
              inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
              outputTokens: { total: 10, text: 10, reasoning: 0 },
            },
          },
        ]),
      }),
    });
    let persistedParts: ChatMessagePart[] = [];
    const res = runChatStream({
      model,
      providerCfg: {
        id: "p",
        providerType: "openai-compatible",
        model: "deepseek-chat",
        name: "DeepSeek",
        apiKey: "",
        baseUrl: "",
        temperature: 0,
        maxTokens: 1000,
        embeddingModel: "",
        options: DEFAULT_PROVIDER_OPTIONS,
      },
      tools: buildWorkspaceAgentTools({ locale: "en" }),
      system: "",
      messages: [{ role: "user", content: "Create a note" }],
      userRequest: "Create a note",
      callParams: {},
      maxSteps: 1,
      maxOutputTokens: 1000,
      streamFormat: "events",
      assistantId: "msg_dsml_live",
      resolvedSessionTitle: "",
      locale: "en",
      initialCitations: [],
      initialWarnings: [],
      compactHeaderCitations: "[]",
      finalizeCitations: () => [],
      onCleanupFailedUser: () => {},
      onPersistAssistant: ({ parts }) => {
        persistedParts = parts;
      },
    });
    const events = (await res.text())
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as { type: string; toolName?: string });
    expect(
      events.some(
        (e) => e.type === "tool-call" && e.toolName === "propose_create_note"
      )
    ).toBe(true);
    expect(
      events.some(
        (e) => e.type === "tool-result" && e.toolName === "propose_create_note"
      )
    ).toBe(true);
    expect(events.some((e) => e.type === "action-card")).toBe(true);
    expect(persistedParts.some((p) => p.type === "action-card")).toBe(true);
  });

  it("activates ancestor branches when switching to a nested branch message", () => {
    const db = getDb();
    const now = Date.now();
    const sessionId = "sess_nested_branch";
    db.insert(schema.chatSessions)
      .values({
        id: sessionId,
        kind: "standalone",
        title: "Nested",
        mode: "general",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    db.insert(schema.chatMessages)
      .values([
        {
          id: "u1_a",
          sessionId,
          role: "user",
          content: "Root A",
          parentMessageId: null,
          branchIndex: 0,
          isActiveBranch: 0,
          createdAt: now + 1,
        },
        {
          id: "a1_a",
          sessionId,
          role: "assistant",
          content: "Reply A",
          parentMessageId: "u1_a",
          branchIndex: 0,
          isActiveBranch: 0,
          createdAt: now + 2,
        },
        {
          id: "u1_b",
          sessionId,
          role: "user",
          content: "Root B",
          parentMessageId: null,
          branchIndex: 1,
          isActiveBranch: 1,
          createdAt: now + 3,
        },
        {
          id: "a1_b",
          sessionId,
          role: "assistant",
          content: "Reply B",
          parentMessageId: "u1_b",
          branchIndex: 0,
          isActiveBranch: 1,
          createdAt: now + 4,
        },
      ])
      .run();

    const chain = switchActiveBranch(sessionId, "a1_a");
    expect(chain.map((m) => m.id)).toEqual(["u1_a", "a1_a"]);
  });

  it("persists action-card dismissal cleanly and hydrates document session details in standalone API", () => {
    const db = getDb();
    const now = Date.now();
    db.insert(schema.documents)
      .values({
        id: "doc_1",
        title: "Linear Algebra",
        fileName: "la.pdf",
        filePath: "la.pdf",
        fileType: "pdf",
        totalUnits: 10,
        createdAt: now,
        lastOpenedAt: now,
      })
      .run();
    db.insert(schema.chatSessions)
      .values({
        id: "sess_doc_1",
        documentId: "doc_1",
        kind: "document",
        title: "Doc Session",
        mode: "standard",
        createdAt: now,
        updatedAt: now,
      })
      .run();
    db.insert(schema.chatMessages)
      .values({
        id: "msg_card_1",
        sessionId: "sess_doc_1",
        role: "assistant",
        content: "Here is a note draft.",
        partsJson: JSON.stringify([
          {
            type: "action-card",
            id: "act_1",
            status: "pending",
            data: {
              kind: "create_note",
              title: "Draft",
              contentMarkdown: "Body",
            },
          },
        ]),
        createdAt: now + 1,
      })
      .run();

    const hydrated = getStandaloneSessionById("sess_doc_1");
    expect(hydrated?.documentId).toBe("doc_1");
    expect(hydrated?.documentTitle).toBe("Linear Algebra");

    const dismissed = dismissActionCard({
      messageId: "msg_card_1",
      cardId: "act_1",
    });
    expect(dismissed.status).toBe("dismissed");
    const row = db.select().from(schema.chatMessages).all()[0];
    const parts = JSON.parse(row.partsJson) as Array<{ status?: string }>;
    expect(parts[0].status).toBe("dismissed");
  });

  it("injects CSP into HTML with head attributes or missing head and parses quoted CSV rows", () => {
    const withHeadAttr = buildSandboxedHtmlDoc({
      language: "html",
      code: `<html><head lang="en"><title>T</title></head><body>Hi</body></html>`,
    });
    expect(withHeadAttr).toContain("Content-Security-Policy");

    const withoutHead = buildSandboxedHtmlDoc({
      language: "html",
      code: `<html lang="en"><body>Hi</body></html>`,
    });
    expect(withoutHead).toContain("<head><meta http-equiv=\"Content-Security-Policy\"");

    const rows = parseCsvRows(
      `Name,Notes\n"Doe, Jane","Said ""hello, world"""\nBob,Simple`
    );
    expect(rows).toEqual([
      ["Name", "Notes"],
      ["Doe, Jane", 'Said "hello, world"'],
      ["Bob", "Simple"],
    ]);
  });

  it("accumulates chronological interleaved timeline parts and warnings accurately", () => {
    const acc = createStreamAccumulator("tmp-1", []);
    applyStreamEvent(acc, {
      type: "meta",
      messageId: "msg_real",
      model: "claude-sonnet-4",
      providerName: "Anthropic",
    });
    applyStreamEvent(acc, { type: "warning", message: "Using fallback tool" });
    applyStreamEvent(acc, { type: "reasoning-delta", text: "Plan", stepIndex: 0 });
    applyStreamEvent(acc, {
      type: "tool-result",
      id: "tc_synth",
      toolName: "google_search",
      summary: "3 results",
      outputPreview: "Result 1",
      status: "done",
      stepIndex: 0,
    });
    applyStreamEvent(acc, { type: "step-start", stepIndex: 1 });
    applyStreamEvent(acc, { type: "text-delta", text: "Final answer", stepIndex: 1 });

    const parts = buildAccumulatorParts(acc);
    expect(parts.map((p) => p.type)).toEqual([
      "reasoning",
      "tool-invocation",
      "text",
    ]);
    expect(acc.meta.warnings).toEqual(["Using fallback tool"]);
  });

  it("does not split words with stray paragraph breaks after tool calls", async () => {
    let callCount = 0;
    const model = new MockLanguageModelV3({
      doStream: async () => {
        callCount += 1;
        if (callCount === 1) {
          // Step 0: tool call with NO preceding text
          return {
            stream: convertArrayToReadableStream([
              { type: "stream-start", warnings: [] },
              {
                type: "tool-call",
                toolCallId: "tc_1",
                toolName: "lookup",
                input: JSON.stringify({ q: "os" }),
              },
              {
                type: "finish",
                finishReason: { unified: "tool-calls", raw: "tool_calls" },
                usage: {
                  inputTokens: { total: 5, noCache: 5, cacheRead: 0, cacheWrite: 0 },
                  outputTokens: { total: 5, text: 0, reasoning: 0 },
                },
              },
            ]),
          };
        }
        if (callCount === 2) {
          // Step 1: text in small chunks followed by another tool call
          return {
            stream: convertArrayToReadableStream([
              { type: "stream-start", warnings: [] },
              { type: "text-start", id: "t1" },
              { type: "text-delta", id: "t1", delta: "Kh" },
              { type: "text-delta", id: "t1", delta: "ông có tài liệu nào. Đã soạn xong:" },
              { type: "text-end", id: "t1" },
              {
                type: "tool-call",
                toolCallId: "tc_2",
                toolName: "lookup",
                input: JSON.stringify({ q: "canvas" }),
              },
              {
                type: "finish",
                finishReason: { unified: "tool-calls", raw: "tool_calls" },
                usage: {
                  inputTokens: { total: 5, noCache: 5, cacheRead: 0, cacheWrite: 0 },
                  outputTokens: { total: 10, text: 10, reasoning: 0 },
                },
              },
            ]),
          };
        }
        // Step 2: final text in small chunks after second tool call
        return {
          stream: convertArrayToReadableStream([
            { type: "stream-start", warnings: [] },
            { type: "text-start", id: "t2" },
            { type: "text-delta", id: "t2", delta: "Đã" },
            { type: "text-delta", id: "t2", delta: " so" },
            { type: "text-delta", id: "t2", delta: "ạn xong canvas." },
            { type: "text-end", id: "t2" },
            {
              type: "finish",
              finishReason: { unified: "stop", raw: "stop" },
              usage: {
                inputTokens: { total: 5, noCache: 5, cacheRead: 0, cacheWrite: 0 },
                outputTokens: { total: 10, text: 10, reasoning: 0 },
              },
            },
          ]),
        };
      },
    });

    let persistedText = "";
    const res = runChatStream({
      model,
      providerCfg: {
        id: "p",
        providerType: "openai-compatible",
        model: "gpt-4o",
        name: "Mock",
        apiKey: "",
        baseUrl: "",
        temperature: 0,
        maxTokens: 1000,
        embeddingModel: "",
        options: DEFAULT_PROVIDER_OPTIONS,
      },
      tools: {
        lookup: tool({
          description: "Lookup helper",
          inputSchema: z.object({ q: z.string() }),
          execute: async ({ q }) => ({ ok: true, summary: `Found ${q}` }),
        }),
      },
      system: "",
      messages: [{ role: "user", content: "Create OS canvas" }],
      userRequest: "Create OS canvas",
      callParams: {},
      maxSteps: 5,
      maxOutputTokens: 1000,
      streamFormat: "events",
      assistantId: "msg_no_word_split",
      resolvedSessionTitle: "",
      locale: "vi",
      initialCitations: [],
      initialWarnings: [],
      compactHeaderCitations: "[]",
      finalizeCitations: () => [],
      onCleanupFailedUser: () => {},
      onPersistAssistant: ({ text }) => {
        persistedText = text;
      },
    });

    const events = (await res.text())
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as { type: string; text?: string });
    const liveText = events
      .filter((e) => e.type === "text-delta")
      .map((e) => e.text ?? "")
      .join("");

    const expected = "Không có tài liệu nào. Đã soạn xong:\n\nĐã soạn xong canvas.";
    expect(liveText).toBe(expected);
    expect(persistedText).toBe(expected);
  });
});
