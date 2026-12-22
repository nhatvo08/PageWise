import { expect, it, vi } from "vitest";
import { getDb, schema } from "@/db";
import { listSecrets, resolveExtensions, securityTier, testDraft } from "@/features/chat-extensions/server";
import * as network from "@/lib/security/safe-fetch";
import { buildChatPluginRuntime } from "@/features/chat/server";
import { customToolSpec, executeTool, saveItem, savePreferences, saveSecret } from "@/features/chat-extensions/server";
import { isolatedExtensions, js } from "./extension-fixture";

isolatedExtensions();
it("scopes overrides and encrypted credentials without leaking plaintext or retaining rotated values", () => {
  const db = getDb();
  const row = { name: "Study", createdAt: 1, updatedAt: 1 };
  db.insert(schema.chatProjects).values({ ...row, id: "p" }).run();
  db.insert(schema.chatAssistants).values({ ...row, id: "a" }).run();
  for (const scope of ["global","project","assistant"]) {
    const ids = { projectId: "p", assistantId: "a" };
    saveItem("tools", { ...js, ...ids, scope, name: scope }, true);
    for (const value of ["first-private","second-private"]) saveSecret({
      key: "TOKEN", allowedDomains: ["example.org"], scope, ...ids, value,
    });
  }
  const ctx = { surface: "standalone" as const, projectId: "p", assistantId: "a" };
  expect(resolveExtensions(ctx).tools[0].name).toBe("assistant");
  expect(resolveExtensions({ ...ctx, assistantId: null }).tools[0].name).toBe("project");
  expect(resolveExtensions({ surface: "reader" }).tools[0].name).toBe("global");
  expect(listSecrets(ctx)).toMatchObject([{ scope: "assistant", hasValue: true }]);
  expect(listSecrets()).toHaveLength(3);
  expect(JSON.stringify(listSecrets())).not.toContain("private");
  expect(JSON.stringify(db.select().from(schema.chatExtensionSecrets).all())).not.toContain("private");
});
it("propagates workflow tiers and denies nested live calls during self-tests", async () => {
  const shell = customToolSpec.parse({ slug: "shell", name: "CLI", kind: "cli", config: { command: "git", args: ["status"] } });
  const wf = customToolSpec.parse({ slug: "chain", name: "Chain", kind: "workflow",
    config: { steps: [{ id: "a", kind: "tool_call", tool: "shell" }] } });
  expect(securityTier(wf,[shell])).toBe("local_shell");
  expect(await testDraft(wf, {}, { tools: [shell] })).toMatchObject({ ok: false });
  savePreferences({ enableCli: true });
  vi.stubEnv("PAGEWISE_ENABLE_LOCAL_MCP", "1");
  vi.stubEnv("PAGEWISE_CLOUD_MODE", "1");
  await expect(executeTool(shell, {})).rejects.toThrow(/disabled/);
});
it("validates nested objects and array items, preserves defaults and mocks HTTP without a request", async () => {
  const spec = customToolSpec.parse({ ...js, inputSchema: { properties: {
    lineItems: { type: "array", items: { type: "object", properties: { n: { type: "integer" } }, required: ["n"] } },
    active: { type: "boolean", default: true }, tag: { type: "string", enum: ["a","b"] },
  } }, config: { code: "return args" } });
  await expect(executeTool(spec, { lineItems: [{ n: 1.5 }] })).rejects.toThrow();
  await expect(executeTool(spec, { tag: "c" })).rejects.toThrow();
  expect(await executeTool(spec, { lineItems: [{ n: 2 }] })).toMatchObject({ active: true });
  const request = vi.spyOn(network, "fetchExternalWithPinnedDns");
  const report = await testDraft({ slug: "fetch", name: "Fetch", kind: "http", config: {
    url: "https://example.org", allowedDomains: ["example.org"], headers: { key: "{{secret.A}}" },
    mock: { items: [{ title: "first" },{ title: "second" }] }, jsonPath: "$.items[*].title",
  } }, {});
  expect(report).toMatchObject({ ok: true, output: { mock: true, result: ["first","second"] } });
  expect(request).not.toHaveBeenCalled();
});
it("pins REST requests, filters secrets, selects JSON and blocks redirects to private hosts", async () => {
  const allowedDomains = ["example.com"];
  saveSecret({ key: "DEMO", value: "hidden-key", allowedDomains });
  const request = vi.spyOn(network, "fetchExternalWithPinnedDns").mockImplementation(async (url, opts) => {
    expect(opts?.headers?.Authorization).toBe("Bearer hidden-key");
    return { response: Response.json({ items: ["hidden-key"] }), url: new URL(url) };
  });
  const http = (url: string, domains = allowedDomains) => customToolSpec.parse({ ...js, kind: "http",
    config: { url, allowedDomains: domains, headers: { Authorization: "Bearer {{secret.DEMO}}" }, jsonPath: "$.items[0]" } });
  await expect(executeTool(http("https://example.com"), { n: 1 })).resolves.toBe("[REDACTED]");
  await expect(executeTool(http("https://other.com"), { n: 1 })).rejects.toThrow(/Domain/);
  await expect(executeTool(http("http://127.0.0.1", ["127.0.0.1"]), { n: 1 })).rejects.toThrow();
  expect(request).toHaveBeenCalledTimes(1);
});
it("validates nested data, workspace IO, sandbox timeout and v2 on both surfaces", async () => {
  const writeOutput = vi.fn();
  const spec = customToolSpec.parse({ ...js, config: {
    code: "workspace.writeOutput('x',workspace.readText('y')); return {n: args.n}" } });
  const workspace = { list: () => ["y"], readText: () => "ok", writeOutput: (...args: string[]) => {
    writeOutput(...args); return { fileName: "x", url: "x", size: 2 };
  } };
  expect(await executeTool(spec, { n: 3 }, { workspace })).toEqual({ n: 3 });
  expect(writeOutput).toHaveBeenCalledWith("x","ok");
  await expect(executeTool(spec, { n: "3" })).rejects.toThrow();
  await expect(executeTool(customToolSpec.parse({ ...js, config: { code: "while(true){}", timeoutMs: 100 } }), { n: 1 }))
    .rejects.toThrow(/timed out/);
  saveItem("plugins", { schemaVersion: 2, id: "math", name: "Math", version: "1.0.0", tools: [js] }, true);
  for (const surface of ["reader","standalone"] as const) {
    const runtime = await buildChatPluginRuntime({ surface, userRequest: "", allowTools: true, locale: "vi", mcp: {} });
    expect(runtime.tools.custom_square).toBeDefined();
  }
});
it("follows typed outputs, forward branches and stops recursive calls", async () => {
  const wf = customToolSpec.parse({ ...js, slug: "chain", kind: "workflow", config: { steps: [
    { id: "a", kind: "tool_call", tool: "square", args: { n: "{{input.n}}" } },
    { id: "b", kind: "branch", condition: "{{steps.a.output}}", equals: 9, then: "d" },
    { id: "c", kind: "tool_call", tool: "chain", args: { n: 1 } },
    { id: "d", kind: "js_transform", code: "return args.steps.a.output + 1" },
  ] } });
  const ctx = { tools: [wf, customToolSpec.parse(js)] };
  expect(await executeTool(wf, { n: 3 }, ctx)).toBe(10);
  await expect(executeTool(wf, { n: 1 }, ctx)).rejects.toThrow(/recursion/);
});
it("gates local processes, prompts and bounds execution", async () => {
  const cli = (confirmOnExecute: boolean) => customToolSpec.parse({ ...js, kind: "cli", confirmOnExecute,
    config: { command: "node", args: ["-e", "setTimeout(()=>{},5000)"], timeoutMs: 150 } });
  savePreferences({ enableCli: true });
  await expect(executeTool(cli(true), { n: 1 })).rejects.toThrow(/disabled/);
  savePreferences({ enableCli: true, commands: ["node"] });
  expect(await executeTool(cli(true), { n: 1 })).toHaveProperty("__pwActionCard");
  await expect(executeTool(cli(false), { n: 1 })).rejects.toThrow(/timed out/);
  vi.stubEnv("PAGEWISE_PUBLIC", "1");
  await expect(executeTool(cli(false), { n: 1 })).rejects.toThrow(/disabled/);
});
