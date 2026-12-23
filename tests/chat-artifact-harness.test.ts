import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { convertArrayToReadableStream, MockLanguageModelV3 } from "ai/test";
import type { ToolSet } from "ai";
import { getDb, resetDbForTests, schema } from "@/db";
import { DEFAULT_PROVIDER_OPTIONS } from "@/lib/ai/provider-options";
import {
  buildArtifactTools, createHarnessLoopController, extractDsmlToolCalls, filterSafeSubAgentTools,
  resolveGeneratedFile, runChatStream, shapeToolsForModel, wrapToolsWithHarness,
} from "@/features/chat/server";
import {
  createArtifactRevision, inspectFileBufferToArtifact, studioFence, validateStudioSource,
} from "@/features/artifacts/server";
import { buildArtifactRefinePrompt, detectStudioArtifactsInMarkdown, studioChatText } from "@/features/artifacts";
import type { ChatGeneratedFilePart } from "@/features/chat";

let dir: string;
const previous = process.env.PAGEWISE_DATA_DIR;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-studio-harness-"));
  process.env.PAGEWISE_DATA_DIR = dir;
  resetDbForTests();
  for (const id of ["active", "other"]) {
    getDb().insert(schema.chatSessions).values({
      id, kind: "standalone", title: id, createdAt: 1, updatedAt: 1,
    }).run();
  }
});
afterEach(() => {
  resetDbForTests();
  fs.rmSync(dir, { recursive: true, force: true });
  if (previous === undefined) delete process.env.PAGEWISE_DATA_DIR;
  else process.env.PAGEWISE_DATA_DIR = previous;
});

function studio(history: { role: string; content: string }[] = []) {
  return buildArtifactTools({
    locale: "vi", sessionId: "active", existingRows: history.map((row, i) => ({
      ...row, id: String(i), partsJson: "[]",
    })),
  });
}
async function call(tools: ToolSet, name: string, args: object) {
  return await tools[name].execute!(args, { toolCallId: "tc", context: {}, messages: [] }) as {
    ok: boolean; error?: string; content?: string; __pwArtifact: string; __pwGeneratedFile: ChatGeneratedFilePart;
  };
}

describe("Studio tools", () => {
  it("uses the active session's newest revision and applies edits atomically without losing the tail", async () => {
    const prefix = "abc ".repeat(5000);
    for (const sessionId of ["active", "other"]) {
      createArtifactRevision({
        sessionId, source: "user", artifactKey: "paper", title: "Paper", kind: "markdown", codeLang: "markdown",
        content: sessionId === "active" ? prefix + "my change\nend" : "unrelated", metadata: { aiCountBefore: 1 },
      });
    }
    const tools = studio([{ role: "assistant", content: '```markdown id="paper"\nold\n```' }]);
    expect(await call(tools, "read_artifact", { id: "paper", offset: 20000, limit: 9 }))
      .toMatchObject({ content: "my change", nextOffset: 20009 });
    const edits = [{ find: "my change", replace: "new $&" }];
    expect(await call(tools, "write_artifact", { id: "paper", edits: [...edits, { find: "abc", replace: "" }] }))
      .toMatchObject({ ok: false });
    const updated = await call(tools, "write_artifact", { id: "paper", edits });
    expect(detectStudioArtifactsInMarkdown(updated.__pwArtifact)[0]).toMatchObject({
      artifactKey: "paper", title: "Paper", code: prefix + "new $&\nend",
    });
  });

  it("keeps a draft with nested Markdown fences and filename keys intact", async () => {
    const source = '# Intro\n```ts\nconst a = 42;\n```\nClosing';
    const artifact = {
      id: "gen:1", title: 'Bài "A".docx', artifactKey: "docx:bài a.docx", code: "old",
      kind: "docx" as const, codeLang: "docx", source: "ai" as const, totalVersions: 1, version: 1,
    };
    const prompt = buildArtifactRefinePrompt({ artifact, latestCode: source, locale: "vi", instruction: "Đổi tiêu đề" });
    const tools = studio([{ role: "user", content: prompt }]);
    const result = await call(tools, "write_artifact", {
      id: artifact.artifactKey, edits: [{ find: "Intro", replace: "Hello" }],
    });
    const parsed = detectStudioArtifactsInMarkdown(result.__pwArtifact);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      title: artifact.title, artifactKey: artifact.artifactKey, code: source.replace("Intro", "Hello"),
    });
  });

  it("exports rich XLSX directly from the validated source without echoing it", async () => {
    const tools = studio();
    const sheet = {
      name: "Sales", rows: [["Q", "kg"], ["Q1", 4], ["Total", "=SUM(B2:B2)"]],
      styles: { A1: { bold: true, fill: "#ddeeff" } }, freeze: true, widths: { "0": 140 },
    };
    expect(await call(tools, "write_artifact", {
      id: "sales", language: "xlsx", title: "Sales", content: JSON.stringify({ sheets: [sheet] }),
    })).toMatchObject({ ok: true });
    const result = await call(tools, "create_artifact_file", { artifactId: "sales", fileName: "sales.csv", format: "xlsx" });
    expect(result.ok).toBe(true);
    const { fileName, storedFileName } = result.__pwGeneratedFile;
    expect(fileName).toBe("sales.xlsx");
    const inspected = await inspectFileBufferToArtifact({
      id: "a", fileName, fileUrl: "", origin: "generated_file",
      buffer: fs.readFileSync(resolveGeneratedFile(storedFileName)!.filePath),
    });
    expect(JSON.parse(inspected.code).sheets[0]).toMatchObject({
      name: "Sales", rows: sheet.rows, freeze: true, styles: { A1: { bold: true } },
    });
    expect(await call(tools, "create_artifact_file", { fileName: "blank.docx", format: "docx" })).toMatchObject({ ok: false });
  });

  it.each([
    ["design", "{}"], ["chart", '{"labels":["a"],"values":[1,2]}'],
    ["whiteboard", '{"cards":[{"text":"a"}]}'], ["flashcards", '{"cards":[]}'],
    ["xlsx", '{"sheets":[{"name":"S","rows":[[1]],"widths":{"A":55}}]}'],
    ["pptx", '{"slides":[{"title":"A","scene":{"layers":[]}}]}'],
  ])("rejects damaged %s input", (format, source) => expect(() => validateStudioSource(format, source)).toThrow());

  it("keeps artifacts available in small tool sets and excludes writes from delegation", () => {
    const tools = studio();
    const many = Object.fromEntries(Array.from({ length: 42 }, (_, i) => ["misc" + i, tools.read_artifact]));
    const shaped = shapeToolsForModel({ ...many, ...tools },
      { supportsFunctionCalling: true, providerType: "openai-compatible" }, { maxTools: 4 });
    expect(Object.keys(shaped.tools!)).toEqual(expect.arrayContaining(Object.keys(tools)));
    expect(Object.keys(filterSafeSubAgentTools(tools))).toEqual(["read_artifact"]);
  });
});

describe("Chat harness", () => {
  it("blocks concurrent identical invocations, preserves failure state and reserves synthesis", async () => {
    const controller = createHarnessLoopController({ maxSteps: 2, hasTools: true, locale: "vi" });
    const execute = vi.fn(async () => ({ ok: false, error: "x".repeat(5000) }));
    const tools = wrapToolsWithHarness({
      tools: { lookup: { ...studio().read_artifact, execute } }, locale: "en",
      doomLoopGuard: controller.doomLoopGuard, loopState: controller.state, maxOutputChars: 500,
    });
    const [first, second] = await Promise.all([call(tools, "lookup", { a: 1 }), call(tools, "lookup", { a: 1 })]);
    expect(execute).toHaveBeenCalledTimes(1);
    expect(first).toMatchObject({ ok: false, truncated: true });
    expect(second).toMatchObject({ ok: false, blockedByHarness: true });
    expect(await controller.prepareStep({ stepNumber: 1 })).toEqual({ activeTools: [] });
  });

  it("drops incomplete DSML instead of persisting hidden arguments", () => {
    expect(extractDsmlToolCalls("Intro<｜DSML｜ calls><｜DSML｜ invoke name='read_artifact'>partial").cleanedText).toBe("Intro");
  });

  it.each(["events", "text"] as const)("delivers the same validated artifact once over %s and in history", async streamFormat => {
    const content = JSON.stringify({ labels: ["A", "B"], values: [1, 2] });
    const input = { id: "growth", title: "Growth", language: "chart", content };
    const prompts: string[] = [];
    const model = new MockLanguageModelV3({
      doStream: async ({ prompt }) => {
        prompts.push(JSON.stringify(prompt));
        const first = prompts.length === 1;
        return { stream: convertArrayToReadableStream([
          { type: "stream-start", warnings: [] },
          ...(first ? [{
            type: "tool-call" as const, toolCallId: "chart", toolName: "write_artifact",
            input: JSON.stringify({ ...input, content: streamFormat === "text" ? content : JSON.parse(content) }),
          }] : [
            { type: "text-start" as const, id: "t" },
            { type: "text-delta" as const, id: "t", delta: "Done" },
            { type: "text-end" as const, id: "t" },
          ]),
          { type: "finish", finishReason: { unified: first ? "tool-calls" : "stop", raw: "stop" },
            usage: { inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
              outputTokens: { total: 10, text: 10, reasoning: 0 } } },
        ]) };
      },
    });
    const persisted = vi.fn();
    const response = runChatStream({
      model, tools: studio(), streamFormat, maxSteps: 2, maxOutputTokens: 4000, locale: "en",
      providerCfg: { id: "p", providerType: "openai-compatible", model: "mock", name: "Mock", apiKey: "",
        baseUrl: "", temperature: 0, maxTokens: 4096, embeddingModel: "", options: DEFAULT_PROVIDER_OPTIONS },
      system: "", messages: [{ role: "user", content: "Create chart" }], callParams: {},
      assistantId: "a", sessionId: "active", resolvedSessionTitle: "", initialCitations: [],
      initialWarnings: [], compactHeaderCitations: "[]", finalizeCitations: () => [],
      onCleanupFailedUser: vi.fn(), onPersistAssistant: persisted,
    });
    const raw = await response.text();
    const live = streamFormat === "text" ? raw : raw.trim().split("\n").map(line => JSON.parse(line))
      .filter(ev => ev.type === "text-delta").map(ev => ev.text).join("");
    expect(prompts).toHaveLength(2);
    expect(prompts[1]).not.toContain("__pwArtifact");
    expect(live).toBe("Done\n\n" + studioFence(input));
    expect(studioChatText(live)).toBe("Done");
    expect(studioChatText("```ts\nexample\n```\n" + live)).toBe("```ts\nexample\n```\nDone");
    expect(persisted).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ text: live }));
  });
});
