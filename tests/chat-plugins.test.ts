import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { convertArrayToReadableStream, MockLanguageModelV3 } from "ai/test";
import { resetDbForTests } from "@/db";
import { DEFAULT_PROVIDER_OPTIONS } from "@/lib/ai/provider-options";
import { aiToolRegistry, evaluateToolPermission, slashCommandRegistry } from "@/core";
import { buildPluginCommands, chatPluginManifest, matchSlashCommand } from "@/features/chat";
import {
  buildChatPluginRuntime, createChatSkill, installChatPlugin, listChatPlugins,
  listPluginCommands, removeChatPlugin, runChatStream, shapeToolsForModel, updateChatPlugin,
} from "@/features/chat/server";
import { matchStandaloneSlashCommand, resolveEffectiveSlashCommands } from "@/features/standalone-chat";

const example = chatPluginManifest.parse({
  schemaVersion: 1, id: "study", name: "Study", version: "1.0.0", description: "Study toolkit",
  tools: [
    { kind: "lookup", name: "glossary", description: "Look up a term", entries: [{ key: "AI", value: "Artificial intelligence" }] },
    { kind: "template", name: "quote", description: "Format quote", template: "> {{input}}" },
    { kind: "mcp", name: "mcp_school_search", description: "Search the catalog" },
  ],
  skills: [{
    slug: "tutor", name: "Tutor", description: "Question practice",
    instructionsMarkdown: "One question at a time",
    references: [{ path: "rules.md", content: "Give a hint" }],
  }],
  commands: [{ slug: "quiz", name: "Quiz", description: "Quiz me", skill: "tutor", promptTemplate: "Practice {{input}}" }],
});
const turn = { surface: "standalone", locale: "vi", allowTools: true, mcp: {}, userRequest: "Hello" } as const;
const options = { toolCallId: "test", messages: [], context: {} };
const prev = process.env.PAGEWISE_DATA_DIR;
let directory: string;

beforeEach(() => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "pw-chat-plugins-"));
  process.env.PAGEWISE_DATA_DIR = directory;
  resetDbForTests();
});

afterEach(() => {
  resetDbForTests();
  fs.rmSync(directory, { recursive: true, force: true });
  if (prev === undefined) delete process.env.PAGEWISE_DATA_DIR;
  else process.env.PAGEWISE_DATA_DIR = prev;
});

function enable() {
  installChatPlugin(example);
  updateChatPlugin(example.id, { enabled: true });
}

describe("Chat plugins", () => {
  it("rejects ambiguous manifests, executable fields, broken references and oversize payloads", () => {
    for (const patch of [
      { schemaVersion: 2 }, { id: "../" }, { enabled: true }, { script: "example" },
      { tools: [], skills: [], commands: [] }, { tools: [example.tools[0], example.tools[0]] },
      { tools: [{ ...example.tools[0], url: "https://example.org" }] },
      { commands: [{ ...example.commands[0], slug: "tutor" }] },
      { commands: [{ ...example.commands[0], skill: "missing" }] },
      { skills: [{ ...example.skills[0], references: Array.from({ length: 6 }, (_, i) => ({
        path: String(i), content: "日".repeat(9000),
      })) }] },
    ]) expect(chatPluginManifest.safeParse({ ...example, ...patch }).success).toBe(false);
  });

  it("persists disabled installs, prevents clobbering, scopes commands and revokes edited packages", async () => {
    installChatPlugin({ ...example, surfaces: ["reader"] });
    expect(() => installChatPlugin(example)).toThrow(/already installed/);
    expect(listPluginCommands("reader")).toEqual([]);
    updateChatPlugin("study", { enabled: true });
    resetDbForTests();
    expect(listPluginCommands("standalone")).toEqual([]);
    expect(listPluginCommands("reader")).toHaveLength(2);
    expect((await buildChatPluginRuntime(turn)).tools.plugin_study_glossary).toBeUndefined();
    expect((await buildChatPluginRuntime({ ...turn, surface: "reader" })).tools.plugin_study_glossary).toBeDefined();
    expect(() => updateChatPlugin("study", { manifest: { ...example, id: "other" } })).toThrow();
    updateChatPlugin("study", { manifest: example });
    expect(listChatPlugins()[0].enabled).toBe(false);
    expect(listPluginCommands("reader")).toEqual([]);
    removeChatPlugin("study");
    expect(listChatPlugins()).toEqual([]);
  });

  it("resolves slash commands on both surfaces and loads only the exact skill", async () => {
    enable();
    const entries = listPluginCommands("reader");
    expect(JSON.stringify(entries)).not.toContain("Give a hint");
    const plugins = buildPluginCommands(entries);
    const commands = resolveEffectiveSlashCommands([], [], [], plugins);
    const hit = matchStandaloneSlashCommand("/study-quiz $&", commands)!;
    const question = hit.cmd.buildPrompt(hit.arg, "en");
    expect(question).toBe("[Skill: /study-tutor] Practice $&");
    const reader = matchSlashCommand("/STUDY-QUIZ $&", plugins)!;
    expect(reader.cmd.buildPrompt(reader.arg, "vi", 2)).toBe(question);
    expect(matchSlashCommand("/study-tutor", plugins)?.cmd.id).toBe("plugin:study-tutor");
    expect(slashCommandRegistry.has("plugin:study-tutor")).toBe(false);
    const off = await buildChatPluginRuntime({ ...turn, userRequest: question, allowTools: false });
    expect(off.tools).toEqual({});
    expect(off.skillsSummaryBlock).toContain("One question at a time");
    expect(off.skillsSummaryBlock).not.toContain("load_skill");
    const other = await buildChatPluginRuntime({ ...turn, userRequest: "/study-tutor-extra" });
    expect(other.skillsSummaryBlock).not.toContain("One question at a time");
    expect(other.skillsSummaryBlock).toContain("study-tutor");
    expect(await other.tools.load_skill.execute!({ slug: "study-tutor" }, options)).toMatchObject({
      instructions: "One question at a time", references: ["rules.md"],
    });
    const ref = { slug: "study-tutor", path: "rules.md" };
    expect(await other.tools.read_skill_reference.execute!(ref, options)).toMatchObject({ content: "Give a hint" });
    updateChatPlugin("study", { enabled: false });
    const disabled = await buildChatPluginRuntime(turn);
    expect(await disabled.tools.read_skill_reference.execute!(ref, options)).toMatchObject({ ok: false });
    expect(disabled.skillsSummaryBlock).not.toContain("study-tutor");
  });

  it("executes local tools through scoped plugin sockets without inventing MCP permissions", async () => {
    enable();
    const { tools, priorityTools } = await buildChatPluginRuntime(turn);
    expect(tools.mcp_school_search).toBeUndefined();
    expect(aiToolRegistry.has("study")).toBe(false);
    expect(await tools.plugin_study_glossary.execute!({ key: "ai" }, options)).toEqual({
      ok: true, value: "Artificial intelligence",
    });
    expect(await tools.plugin_study_quote.execute!({ input: "$&" }, options)).toMatchObject({ text: "> $&" });
    const linked = await buildChatPluginRuntime({ ...turn, mcp: { mcp_school_search: tools.plugin_study_quote } });
    expect(linked.tools.mcp_school_search.execute).toBe(tools.plugin_study_quote.execute);
    expect(linked.tools.mcp_school_search.description).toContain("Search the catalog");
    expect(evaluateToolPermission("mcp_school_search", { deniedTools: ["mcp_school_search"] }).decision).toBe("deny");
    const many = Object.fromEntries(Array.from({ length: 50 }, (_, i) => ["test" + i, tools.plugin_study_quote]));
    const shaped = shapeToolsForModel({ ...many, ...tools }, {
      providerType: "openai-compatible", supportsFunctionCalling: true,
    }, { priorityTools });
    expect(shaped.tools?.plugin_study_quote).toBeDefined();
    expect(shaped.tools?.load_skill).toBeDefined();
  });

  it.each([false, true])("routes model calls through the harness with denied = %s", async (denied) => {
    enable();
    const name = "plugin_study_glossary";
    const { tools, skillsSummaryBlock } = await buildChatPluginRuntime(turn);
    const prompts: string[] = [];
    const model = new MockLanguageModelV3({
      doStream: async ({ prompt }) => {
        prompts.push(JSON.stringify(prompt));
        const call = prompts.length === 1;
        return {
          stream: convertArrayToReadableStream([
            { type: "stream-start", warnings: [] },
            ...(call ? [{
              type: "tool-call" as const, toolCallId: "lookup", toolName: name,
              input: JSON.stringify({ key: "AI" }),
            }] : [
              { type: "text-start" as const, id: "a" },
              { type: "text-delta" as const, id: "a", delta: "Done" },
              { type: "text-end" as const, id: "a" },
            ]),
            {
              type: "finish", finishReason: { unified: call ? "tool-calls" : "stop", raw: "stop" },
              usage: {
                inputTokens: { total: 12, noCache: 12, cacheRead: 0, cacheWrite: 0 },
                outputTokens: { total: 8, text: 8, reasoning: 0 },
              },
            },
          ]),
        };
      },
    });
    const response = runChatStream({
      model, providerCfg: {
        id: "test", providerType: "openai-compatible", model: "mock", name: "Mock",
        apiKey: "", baseUrl: "", temperature: 0, maxTokens: 1000, embeddingModel: "",
        options: DEFAULT_PROVIDER_OPTIONS,
      },
      tools, system: skillsSummaryBlock, messages: [{ role: "user", content: "AI" }], userRequest: "AI",
      callParams: {}, maxSteps: 2, maxOutputTokens: 1000, streamFormat: "events",
      assistantId: "assistant", sessionId: "session", resolvedSessionTitle: "", locale: "en",
      pauseOnDangerousTools: true, permissionPolicy: { deniedTools: denied ? [name] : [] },
      initialCitations: [], initialWarnings: [], compactHeaderCitations: "[]",
      finalizeCitations: () => [], onCleanupFailedUser: () => {}, onPersistAssistant: () => {},
    });
    const events = (await response.text()).trim().split("\n").map((line) => JSON.parse(line));
    expect(events.some((e) => e.type === "tool-result" && e.toolName === name)).toBe(true);
    expect(prompts).toHaveLength(2);
    expect(prompts[1]).toContain(denied ? "denied" : "Artificial intelligence");
    if (denied) expect(prompts[1]).not.toContain("Artificial intelligence");
  });

  it("protects existing skills from collisions", () => {
    createChatSkill({ slug: "study-tutor", name: "My tutor", instructionsMarkdown: "Custom" });
    installChatPlugin(example);
    expect(() => updateChatPlugin("study", { enabled: true })).toThrow(/already uses/);
    expect(listChatPlugins()[0].enabled).toBe(false);
  });
});
