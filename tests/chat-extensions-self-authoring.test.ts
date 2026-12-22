import { expect, it } from "vitest";
import { getDb, schema } from "@/db";
import { approveExtensionAction, buildMetaTools, listItems, savePreferences, saveSecret } from "@/features/chat-extensions/server";
import { isolatedExtensions, js } from "./extension-fixture";

isolatedExtensions();
const ctx = { surface: "reader" as const };
function call(key: string, draft: unknown, sampleArgs?: unknown, tools = buildMetaTools(ctx)) {
  return tools[key].execute!({ draft, sampleArgs }, { toolCallId: "test", messages: [], context: {} });
}
it("keeps secret material out of discovery and only auto-activates passing safe tools", async () => {
  saveSecret({ key: "DEMO", value: "never-return", allowedDomains: ["example.com"] });
  const summary = JSON.stringify(await call("inspect_chat_extensions", {}));
  expect(summary).toContain("DEMO");
  expect(summary).not.toContain("never-return");
  savePreferences({ autoApproveSafe: true });
  const meta = buildMetaTools(ctx);
  expect(await call("test_custom_tool_draft", js, { n: 5 }, meta)).toMatchObject({ ok: true, output: 25 });
  expect(await call("propose_upsert_custom_tool", js, undefined, meta)).toMatchObject({ activated: true });
  for (const draft of [
    { ...js, config: { code: "throw Error('broken')" } },
    { ...js, kind: "http", config: { url: "https://example.com", allowedDomains: ["example.com"] } },
    { ...js, kind: "cli", config: { command: "git", args: ["status"] } },
  ]) expect(await call("propose_upsert_custom_tool", draft, { n: 1 })).toHaveProperty("__pwActionCard");
  expect(listItems("tools")[0].spec.kind).toBe("js_sandbox");
  savePreferences({ metaTools: false });
  expect(buildMetaTools(ctx)).toEqual({});
});
it.each([
  ["custom_tool", "tools", js],
  ["skill", "skills", { slug: "skill", name: "Skill", instructionsMarkdown: "Guide" }],
  ["command", "commands", { slug: "cmd", name: "Cmd", promptTemplate: "Test" }],
  ["hook","hooks",{ slug: "hook", name: "Hook", event: "before_send", actionKind: "block_or_confirm", config: { text: "Stop" } }],
  ["plugin_bundle","plugins",{ schemaVersion: 2, id: "plugin", name: "Math", version: "1.0.0", tools: [js] }],
] as const)("approves %s once from saved assistant data", async (kind,key,spec) => {
  const response = await call("propose_upsert_" + kind, spec, { n: 2 }) as { __pwActionCard: unknown };
  const db = getDb();
  db.insert(schema.chatSessions).values({ id: "s", title: "Test", createdAt: 1, updatedAt: 1 }).run();
  const parts = [{ id: "c", type: "action-card", status: "pending", data: response.__pwActionCard }];
  db.insert(schema.chatMessages).values({ id: "m", sessionId: "s", role: "assistant", content: "", createdAt: 2,
    partsJson: JSON.stringify(parts) }).run();
  const approval = { messageId: "m", cardId: "c", decision: "enable" };
  await approveExtensionAction(approval);
  expect(listItems(key)[0].enabled).toBe(true);
  await expect(approveExtensionAction(approval)).rejects.toThrow(/resolved/);
});
