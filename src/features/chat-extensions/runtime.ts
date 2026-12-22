import { tool, type ToolSet } from "ai";
import { getDb, schema } from "@/db";
import type { PluginSurface } from "./legacy";
import type { Scope } from "./schemas";
import type { PreparedTurn } from "./turn";
import { resolveExtensions } from "./service";
import { buildInputSchema } from "./engines/schema-builder";
import { executeTool, isCard, type EngineContext } from "./engines/workflow-engine";

export type TurnContext = Scope & {
  surface: PluginSurface;
  sessionId?: string;
  userRequest: string;
  turn?: PreparedTurn;
  fileKinds?: string[];
  locale: "vi" | "en";
  allowTools: boolean;
  mcp: ToolSet;
  prompt?: EngineContext["prompt"];
};
export function buildExtensionRuntime(ctx: TurnContext, workspace: () => {
  bridge: EngineContext["workspace"]; generatedFiles: unknown[];
}) {
  const catalog = ctx.turn?.catalog ?? resolveExtensions(ctx);
  const tools: ToolSet = {};
  const engine: EngineContext = { projectId: ctx.projectId, assistantId: ctx.assistantId,
    tools: ctx.allowTools ? catalog.tools : [], prompt: ctx.prompt,
    mcp: async (key, args) => {
      const execute = tools[key]?.execute;
      if (!execute) throw new Error("MCP tool unavailable or domain mismatch");
      return execute(args, { toolCallId: crypto.randomUUID(), messages: [], context: {} });
    },
  };
  if (ctx.allowTools) for (const spec of catalog.tools) {
    if (spec.kind === "mcp") {
      const { tool: key, allowedDomains } = spec.config;
      const servers = getDb().select().from(schema.chatMcpServers).all();
      const server = servers.filter(s => s.enabled && key.startsWith("mcp_" + s.slug + "_"))
        .sort((a,b) => b.slug.length - a.slug.length)[0];
      if (server && server.transport !== "stdio" && Object.hasOwn(ctx.mcp, key)
        && URL.canParse(server.url) && allowedDomains.includes(new URL(server.url).hostname)) {
        tools[key] = Object.assign({}, ctx.mcp[key], { description: spec.description || spec.name });
      }
      continue;
    }
    tools["custom_" + spec.slug] = tool({
      description: spec.name + " · " + spec.description,
      inputSchema: buildInputSchema(spec.inputSchema),
      execute: async args => {
        const { bridge, generatedFiles } = workspace();
        const logs: string[] = [];
        const output = await executeTool(spec, args, { ...engine, logs, workspace: bridge });
        if (isCard(output) && (spec.kind === "cli" || spec.kind === "workflow")) return output;
        return { ok: true, output, logs, ...(generatedFiles.length ? { __pwGeneratedFiles: generatedFiles } : {}) };
      },
    });
  }
  return { catalog, tools, engine, workspace };
}
