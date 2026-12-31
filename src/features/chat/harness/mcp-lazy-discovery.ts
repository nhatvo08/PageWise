import type { ToolSet } from "ai";

export interface LazyMcpPartition {
  eagerTools: ToolSet;
  deferredMcpToolNames: string[];
  directoryPromptHint: string;
}

/**
 * Prevents large MCP server catalogs from flooding the active tool schema window.
 * Keeps up to `maxEagerMcpTools` priority MCP tools active eagerly, while deferring
 * remaining `mcp_*` tools for on-demand activation via `discover_workspace_tools`.
 */
export function partitionLazyMcpTools(args: {
  allTools: ToolSet;
  priorityTools?: readonly string[];
  maxEagerMcpTools?: number;
  locale: "vi" | "en";
}): LazyMcpPartition {
  const maxEager = Math.max(0, args.maxEagerMcpTools ?? 6);
  const prioritySet = new Set(args.priorityTools ?? []);

  const eagerTools: ToolSet = {};
  const mcpEntries: Array<[string, ToolSet[string]]> = [];

  for (const [name, def] of Object.entries(args.allTools)) {
    if (name.startsWith("mcp_")) {
      mcpEntries.push([name, def]);
    } else {
      eagerTools[name] = def;
    }
  }

  // Sort priority MCP tools first
  mcpEntries.sort(([a], [b]) => {
    const pa = prioritySet.has(a) ? 0 : 1;
    const pb = prioritySet.has(b) ? 0 : 1;
    return pa - pb || a.localeCompare(b);
  });

  const eagerMcp = mcpEntries.slice(0, maxEager);
  const deferredMcp = mcpEntries.slice(maxEager);

  for (const [name, def] of eagerMcp) {
    eagerTools[name] = def;
  }

  const deferredMcpToolNames = deferredMcp.map(([name]) => name);
  const directoryPromptHint =
    deferredMcpToolNames.length > 0
      ? args.locale === "vi"
        ? `[MCP Lazy Discovery]: Còn ${deferredMcpToolNames.length} công cụ MCP sẵn sàng nạp theo nhu cầu (${deferredMcpToolNames.slice(0, 12).join(", ")}${deferredMcpToolNames.length > 12 ? ", ..." : ""}). Gọi \`discover_workspace_tools\` với từ khóa tên server/chức năng để mở khóa khi cần.`
        : `[MCP Lazy Discovery]: ${deferredMcpToolNames.length} additional MCP tools are deferred (${deferredMcpToolNames.slice(0, 12).join(", ")}${deferredMcpToolNames.length > 12 ? ", ..." : ""}). Call \`discover_workspace_tools\` with the server or capability keyword to activate them on demand.`
      : "";

  return {
    eagerTools,
    deferredMcpToolNames,
    directoryPromptHint,
  };
}
