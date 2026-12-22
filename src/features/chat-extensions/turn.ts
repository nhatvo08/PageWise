import type { ToolSet } from "ai";
import { ApiError } from "@/shared/api/route-handler";
import { chatHookRegistry } from "@/core";
import type { PluginSurface } from "./legacy";
import type { Scope } from "./schemas";
import { resolveExtensions } from "./service";
import { runChatHooks } from "./hook-runner";
import { parseTypedCommand } from "./command-parser";

export async function prepareTurn(ctx: Scope & { surface: PluginSurface }, text: string) {
  const catalog = resolveExtensions(ctx);
  let parsed: ReturnType<typeof parseTypedCommand>;
  try { parsed = parseTypedCommand(text, catalog.commands); }
  catch (error) { throw new ApiError(400, error instanceof Error ? error.message : "Invalid command"); }
  const command = parsed?.command.slug;
  const run = (event: Parameters<typeof runChatHooks>[1], value: unknown, tool?: string) =>
    runChatHooks(catalog.hooks, event, value, { tool, command });
  const before = await run("before_send", parsed?.message ?? text);
  if (before.blocked || before.confirm) throw new ApiError(403, before.blocked || before.confirm!);
  const message = typeof before.value === "string" ? before.value : text;
  function selectTools(tools: ToolSet) {
    const names = parsed?.enabledTools;
    return names ? Object.fromEntries(Object.entries(tools).filter(([k]) =>
      names.includes(k) || names.includes(k.replace(/^custom_/, "")))) : tools;
  }
  return { catalog, parsed, message, run, selectTools, original: text,
    filterResponse: [...catalog.hooks, ...chatHookRegistry.list()].some(h => h.event === "after_response") };
}
export type PreparedTurn = Awaited<ReturnType<typeof prepareTurn>>;
