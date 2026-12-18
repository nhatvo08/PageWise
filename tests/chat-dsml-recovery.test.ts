import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { convertArrayToReadableStream, MockLanguageModelV3 } from "ai/test";
import { resetDbForTests } from "@/db";
import {
  DsmlTextStreamFilter,
  extractDsmlToolCalls,
  runChatStream,
  type ChatMessagePart,
} from "@/features/chat/server";
import { buildWorkspaceAgentTools } from "@/features/standalone-chat/server";
import { DEFAULT_PROVIDER_OPTIONS } from "@/lib/ai/provider-options";

const sampleDsml = `<｜DSML｜ calls>
<｜DSML｜ invoke name="propose_create_note">
<｜DSML｜ parameter name="title" string="true">Spec &amp; Plan</｜DSML｜ parameter>
<｜DSML｜ parameter name="contentMarkdown" string="true"># Spec

Body</｜DSML｜ parameter>
<｜DSML｜ parameter name="isPinned" string="false">true</｜DSML｜ parameter>
<｜DSML｜ parameter name="properties" string="false">[{"key":"level","value":"A"}]</｜DSML｜ parameter>
</｜DSML｜ invoke>
</｜DSML｜ calls>`;

describe("DeepSeek DSML recovery", () => {
  let dir: string;
  const previousDir = process.env.PAGEWISE_DATA_DIR;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-dsml-"));
    process.env.PAGEWISE_DATA_DIR = dir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(dir, { recursive: true, force: true });
    if (previousDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
    else process.env.PAGEWISE_DATA_DIR = previousDir;
  });

  it("extracts tool calls, decodes values and strips raw markup", () => {
    const result = extractDsmlToolCalls(`Before\n${sampleDsml}\nAfter`);
    expect(result.hadMarkup).toBe(true);
    expect(result.calls).toHaveLength(1);
    expect(result.calls[0].name).toBe("propose_create_note");
    expect(result.calls[0].args).toMatchObject({
      title: "Spec & Plan",
      contentMarkdown: "# Spec\n\nBody",
      isPinned: true,
      properties: [{ key: "level", value: "A" }],
    });
    expect(result.cleanedText).toBe("Before\n\nAfter");
  });

  it("filters DSML split across chunks without damaging normal markup", () => {
    const filter = new DsmlTextStreamFilter();
    const emitted: string[] = [];
    const chunks = [
      "Answer ",
      "<div>",
      "</div> ",
      sampleDsml.slice(0, 23),
      sampleDsml.slice(23),
      " tail",
    ];
    for (const chunk of chunks) {
      filter.push(chunk, (text) => emitted.push(text));
    }
    filter.flush((text) => emitted.push(text));
    expect(emitted.join("")).toBe("Answer <div></div>  tail");
  });

  it("turns text-embedded DSML into a durable note action card", async () => {
    const answer = `Mình sẽ soạn ghi chú.\n${sampleDsml}`;
    const model = new MockLanguageModelV3({
      doStream: async () => ({
        stream: convertArrayToReadableStream([
          { type: "stream-start", warnings: [] },
          { type: "text-start", id: "t" },
          { type: "text-delta", id: "t", delta: answer },
          { type: "text-end", id: "t" },
          {
            type: "finish",
            finishReason: { unified: "stop", raw: "stop" },
            usage: {
              inputTokens: { total: 12, noCache: 12, cacheRead: 0, cacheWrite: 0 },
              outputTokens: { total: 8, text: 8, reasoning: 0 },
            },
          },
        ]),
      }),
    });
    let persisted: {
      text: string;
      parts: ChatMessagePart[];
    } | null = null;
    const response = runChatStream({
      model,
      providerCfg: {
        id: "p",
        providerType: "openai-compatible",
        model: "mock",
        name: "Mock",
        apiKey: "",
        baseUrl: "",
        temperature: 0,
        maxTokens: 1000,
        embeddingModel: "",
        options: DEFAULT_PROVIDER_OPTIONS,
      },
      tools: buildWorkspaceAgentTools({ locale: "vi" }),
      system: "",
      messages: [{ role: "user", content: "Tạo ghi chú" }],
      userRequest: "Tạo ghi chú",
      callParams: {},
      maxSteps: 1,
      maxOutputTokens: 1000,
      streamFormat: "events",
      assistantId: "assistant",
      resolvedSessionTitle: "",
      locale: "vi",
      initialCitations: [],
      initialWarnings: [],
      compactHeaderCitations: "[]",
      finalizeCitations: () => [],
      onCleanupFailedUser: () => {},
      onPersistAssistant: ({ text, parts }) => {
        persisted = { text, parts };
      },
    });

    const events = (await response.text())
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as Record<string, unknown>);
    const streamedText = events
      .filter((event) => event.type === "text-delta")
      .map((event) => String(event.text))
      .join("");
    expect(streamedText).not.toContain("DSML");
    expect(events.some((event) => event.type === "error")).toBe(false);
    expect(persisted).not.toBeNull();
    const saved = persisted as unknown as {
      text: string;
      parts: ChatMessagePart[];
    };
    expect(saved.text).toContain("Mình sẽ soạn ghi chú.");
    expect(saved.text).not.toContain("DSML");
    expect(saved.parts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: "action-card",
          data: expect.objectContaining({
            kind: "create_note",
            title: "Spec & Plan",
          }),
        }),
      ])
    );
  });
});
