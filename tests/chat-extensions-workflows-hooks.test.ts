import { expect, it } from "vitest";
import { chatHookSpec, customCommandSpec, parseTypedCommand, runSkillAutoRouter,
  runChatHooks, skillSpec, saveItem, prepareTurn } from "@/features/chat-extensions/server";
import { isolatedExtensions, js } from "./extension-fixture";
isolatedExtensions();
it("runs workflow sub-prompts with step outputs, confirmation and response hooks", async () => {
  const { runWorkflow, customToolSpec } = await import("@/features/chat-extensions/server");
  const spec = customToolSpec.parse({ ...js, kind: "workflow", config: { steps: [
    { id: "ask", kind: "sub_prompt", prompt: "Topic: {{input.subject}}" },
    { id: "brief", kind: "sub_prompt", prompt: "Summarize {{steps.ask.output}}" },
  ] } });
  if (spec.kind !== "workflow") throw new Error();
  const progress: number[] = [];
  expect(await runWorkflow(spec.config.steps, { subject: "A" }, { prompt: async text => text,
    progress: (_,i) => progress.push(i) })).toBe("Summarize Topic: A");
  expect(progress).toEqual([1,2]);
  const hooks = [
    chatHookSpec.parse({ slug: "ask", name: "Ask", event: "before_tool_call", actionKind: "block_or_confirm",
      matcher: { regex: "write" }, config: { text: "Confirm", confirm: true } }),
    chatHookSpec.parse({ slug: "format", name: "Format", event: "after_response", actionKind: "js_sandbox",
      config: { code: "return args.trim()" } }),
  ];
  expect((await runChatHooks(hooks, "before_tool_call", { mode: "write" })).confirm).toBe("Confirm");
  expect((await runChatHooks(hooks, "after_response", "  done  ")).value).toBe("done");
});
it("parses flags and positional text, defaults and turn overrides", () => {
  const cmd = customCommandSpec.parse({ slug: "research", name: "Research",
    argsSchema: { properties: { lang: { type: "string", default: "vi", enum: ["en","vi"] },
      depth: { type: "integer" }, subject: { type: "string" } }, required: ["depth"] },
    promptTemplate: "{{args.subject}} {{lang}}", runtimeOverrides: { model: "demo", enabledTools: ["square"] } });
  expect(parseTypedCommand("/research --depth=3 deep learning", [cmd])).toMatchObject({
    message: "deep learning vi", args: { depth: 3 }, model: "demo", enabledTools: ["square"] });
  expect(() => parseTypedCommand("/research --lang=fr --depth=3 x", [cmd])).toThrow();
  expect(() => parseTypedCommand("/research --depth=3.2 x", [cmd])).toThrow();
});
it("routes triggers and bound tools", () => {
  const skill = skillSpec.parse({ name: "Data", slug: "data", instructionsMarkdown: "Read data",
    triggers: { keywords: ["stats"], fileKinds: ["csv"], projectIds: ["p"], regex: "chart.*" }, boundToolIds: ["square"] });
  for (const ctx of [{ userRequest: "STATS" }, { fileKinds: ["csv"] }, { projectId: "p" }, { userRequest: "charts" }])
    expect(runSkillAutoRouter([skill], { userRequest: "", ...ctx }).bound).toEqual(["square"]);
});
it("isolates failing hooks, applies priority, blocks and sanitizes", async () => {
  const hook = { name: "Gate", slug: "gate", actionKind: "js_sandbox", event: "before_send" };
  const hooks = [chatHookSpec.parse({ ...hook, config: { code: "throw Error()" } }),
    chatHookSpec.parse({ ...hook, config: { code: "return args+'!'" } }),
    chatHookSpec.parse({ ...hook, priority: -1, config: { code: "return args.toUpperCase()" } }),
    chatHookSpec.parse({ ...hook, event: "before_tool_call", matcher: { tool: "git" },
      actionKind: "block_or_confirm", config: { text: "Stop" } }),
    chatHookSpec.parse({ ...hook, event: "after_tool_call", config: { code: "return {ok:args.ok}" } })];
  expect((await runChatHooks(hooks, "before_send", "test")).value).toBe("TEST!");
  expect((await runChatHooks(hooks, "before_tool_call", {}, { tool: "git" })).blocked).toBe("Stop");
  expect((await runChatHooks(hooks, "after_tool_call", { ok: true, secret: "private" })).value).toEqual({ ok: true });
  saveItem("tools", js, true);
  saveItem("hooks", hooks[1], true);
  expect((await prepareTurn({ surface: "reader" }, "hello")).message).toBe("hello!");
});
