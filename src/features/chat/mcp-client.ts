import { spawn } from "node:child_process";
import { jsonSchema, tool, type ToolSet } from "ai";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { sanitizeExternalJsonSchema } from "@/lib/ai/json-schema-compat";
import { safeJsonParse } from "@/lib/utils";
import { resolveSafeExternalUrl } from "@/lib/security/url-guard";
import {
  getMcpServerDecryptedSecrets,
  getMcpServerRowById,
  isLocalStdioMcpAllowed,
} from "./mcp-service";

export interface DiscoveredMcpTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

const MAX_MCP_TOOL_OUTPUT_CHARS = 16_000;

interface JsonRpcResponse {
  jsonrpc?: string;
  id?: number | string;
  result?: unknown;
  error?: { code?: number; message?: string };
}

function parseMaybeSseJsonRpc(rawText: string, expectedId: number): JsonRpcResponse {
  const trimmed = rawText.trim();
  if (trimmed.startsWith("{")) {
    return JSON.parse(trimmed) as JsonRpcResponse;
  }
  // Parse text/event-stream data frames
  let lastParsed: JsonRpcResponse | null = null;
  for (const line of trimmed.split(/\r?\n/)) {
    if (!line.startsWith("data:")) continue;
    const payload = line.slice(5).trim();
    if (!payload || payload === "[DONE]") continue;
    try {
      const obj = JSON.parse(payload) as JsonRpcResponse;
      if (obj.id === expectedId) return obj;
      lastParsed = obj;
    } catch {
      // ignore non-JSON SSE line
    }
  }
  if (lastParsed) return lastParsed;
  throw new Error("Invalid JSON-RPC response from MCP server");
}

function isLocalhostUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    return (
      u.hostname === "localhost" ||
      u.hostname === "127.0.0.1" ||
      u.hostname === "::1"
    );
  } catch {
    return false;
  }
}

async function callHttpMcpRpc(opts: {
  url: string;
  headers: Record<string, string>;
  method: string;
  params?: Record<string, unknown>;
  timeoutMs: number;
  sessionHeader?: string;
}): Promise<{ response: JsonRpcResponse; sessionHeader?: string }> {
  const id = Math.floor(Math.random() * 1_000_000) + 1;
  const body = JSON.stringify({
    jsonrpc: "2.0",
    id,
    method: opts.method,
    params: opts.params ?? {},
  });

  const reqHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    ...opts.headers,
    ...(opts.sessionHeader ? { "Mcp-Session-Id": opts.sessionHeader } : {}),
  };

  if (!(isLocalhostUrl(opts.url) && isLocalStdioMcpAllowed())) {
    await resolveSafeExternalUrl(opts.url);
  }
  const res = await fetch(opts.url, {
    method: "POST",
    headers: reqHeaders,
    body,
    redirect: "error",
    signal: AbortSignal.timeout(opts.timeoutMs),
  });

  if (!res.ok) {
    throw new Error(`MCP HTTP ${res.status} ${res.statusText}`);
  }
  const text = await res.text();
  const parsed = parseMaybeSseJsonRpc(text, id);
  if (parsed.error) {
    throw new Error(parsed.error.message || `MCP error ${parsed.error.code ?? ""}`);
  }
  return {
    response: parsed,
    sessionHeader: res.headers.get("mcp-session-id") ?? opts.sessionHeader,
  };
}

async function callStdioMcpSession(opts: {
  command: string;
  args: string[];
  env: Record<string, string>;
  method: string;
  params?: Record<string, unknown>;
  timeoutMs: number;
}): Promise<unknown> {
  if (!isLocalStdioMcpAllowed()) {
    throw new Error("Local stdio MCP servers are disabled in cloud mode");
  }
  return new Promise((resolve, reject) => {
    const child = spawn(opts.command, opts.args, {
      env: { ...process.env, ...opts.env },
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });

    let settled = false;
    let buffer = "";
    let stderrText = "";
    let sentMain = false;

    const cleanup = () => {
      try {
        child.kill();
      } catch {
        // ignore
      }
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(`MCP stdio timeout after ${opts.timeoutMs}ms`));
    }, opts.timeoutMs);

    const finish = (err?: Error, result?: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      if (err) reject(err);
      else resolve(result);
    };

    child.on("error", (err) => finish(err));
    child.stderr.on("data", (chunk: Buffer) => {
      stderrText += chunk.toString("utf8").slice(0, 1000);
    });
    child.on("exit", (code) => {
      if (!settled) {
        finish(
          new Error(
            `MCP stdio exited with code ${code ?? "unknown"}${stderrText ? `: ${stderrText.trim()}` : ""}`
          )
        );
      }
    });

    child.stdout.on("data", (chunk: Buffer) => {
      buffer += chunk.toString("utf8");
      let nl = buffer.indexOf("\n");
      while (nl !== -1) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (line.startsWith("{")) {
          try {
            const msg = JSON.parse(line) as JsonRpcResponse;
            if (msg.id === 1 && !sentMain) {
              sentMain = true;
              child.stdin.write(
                `${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`
              );
              child.stdin.write(
                `${JSON.stringify({
                  jsonrpc: "2.0",
                  id: 2,
                  method: opts.method,
                  params: opts.params ?? {},
                })}\n`
              );
            } else if (msg.id === 2) {
              if (msg.error) {
                finish(new Error(msg.error.message || "MCP stdio error"));
              } else {
                finish(undefined, msg.result);
              }
              return;
            }
          } catch {
            // ignore non-JSON stdout line
          }
        }
        nl = buffer.indexOf("\n");
      }
    });

    // Send initialize handshake
    child.stdin.write(
      `${JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2024-11-05",
          capabilities: {},
          clientInfo: { name: "PageWise", version: "1.0.0" },
        },
      })}\n`
    );
  });
}

async function runMcpMethod(
  row: typeof schema.chatMcpServers.$inferSelect,
  method: string,
  params: Record<string, unknown>,
  timeoutMs: number
): Promise<unknown> {
  const secrets = getMcpServerDecryptedSecrets(row);
  if (row.transport === "stdio") {
    return callStdioMcpSession({
      command: row.command,
      args: safeJsonParse<string[]>(row.argsJson, []),
      env: secrets.env,
      method,
      params,
      timeoutMs,
    });
  }

  // Streamable HTTP / SSE: initialize first, then call method
  let sessionHeader: string | undefined;
  try {
    const init = await callHttpMcpRpc({
      url: row.url,
      headers: secrets.headers,
      method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "PageWise", version: "1.0.0" },
      },
      timeoutMs: Math.min(timeoutMs, 5_000),
    });
    sessionHeader = init.sessionHeader;
  } catch {
    // Some stateless HTTP MCP endpoints allow direct tools/list without initialize
  }

  const res = await callHttpMcpRpc({
    url: row.url,
    headers: secrets.headers,
    method,
    params,
    timeoutMs,
    sessionHeader,
  });
  return res.response.result;
}

export async function discoverMcpToolsForRow(
  row: typeof schema.chatMcpServers.$inferSelect,
  timeoutMs = 5_000
): Promise<DiscoveredMcpTool[]> {
  const result = (await runMcpMethod(row, "tools/list", {}, timeoutMs)) as {
    tools?: Array<{
      name?: string;
      description?: string;
      inputSchema?: Record<string, unknown>;
    }>;
  };
  const rawTools = Array.isArray(result?.tools) ? result.tools : [];
  return rawTools
    .filter((t) => typeof t.name === "string" && t.name.trim())
    .map((t) => ({
      name: t.name!.trim(),
      description: String(t.description || ""),
      inputSchema:
        t.inputSchema && typeof t.inputSchema === "object"
          ? t.inputSchema
          : { type: "object", properties: {} },
    }));
}

export async function testMcpServerConnection(id: string): Promise<{
  ok: boolean;
  latencyMs: number;
  tools: DiscoveredMcpTool[];
  error?: string;
}> {
  const row = getMcpServerRowById(id);
  if (!row) {
    return { ok: false, latencyMs: 0, tools: [], error: "MCP server not found" };
  }
  const started = Date.now();
  try {
    const tools = await discoverMcpToolsForRow(row, 10_000);
    return { ok: true, latencyMs: Date.now() - started, tools };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      tools: [],
      error: err instanceof Error ? err.message : "MCP connection failed",
    };
  }
}

export async function buildExternalMcpTools(): Promise<ToolSet> {
  const db = getDb();
  const rows = db
    .select()
    .from(schema.chatMcpServers)
    .where(eq(schema.chatMcpServers.enabled, 1))
    .all();

  if (rows.length === 0) return {};

  const assembled: ToolSet = {};
  await Promise.all(
    rows.map(async (row) => {
      if (row.transport === "stdio" && !isLocalStdioMcpAllowed()) return;
      try {
        const discovered = await discoverMcpToolsForRow(row, 4_000);
        const allowList = safeJsonParse<string[]>(row.allowedToolsJson, []);
        const allowSet = allowList.length > 0 ? new Set(allowList) : null;

        for (const t of discovered.slice(0, 30)) {
          if (allowSet && !allowSet.has(t.name)) continue;
          const safeToolKey = `mcp_${row.slug}_${t.name.replace(/[^a-zA-Z0-9_]/g, "_")}`.slice(
            0,
            64
          );
          assembled[safeToolKey] = tool({
            description: `[MCP: ${row.name}] ${t.description || t.name}`.slice(0, 500),
            inputSchema: jsonSchema<Record<string, unknown>>(
              sanitizeExternalJsonSchema(t.inputSchema)
            ),
            execute: async (inputArgs) => {
              try {
                const rawResult = await runMcpMethod(
                  row,
                  "tools/call",
                  { name: t.name, arguments: inputArgs ?? {} },
                  15_000
                );
                const text =
                  typeof rawResult === "string"
                    ? rawResult
                    : JSON.stringify(rawResult, null, 2);
                return {
                  ok: true,
                  server: row.name,
                  tool: t.name,
                  summary: `${row.name} · ${t.name}`,
                  content: text.slice(0, MAX_MCP_TOOL_OUTPUT_CHARS),
                };
              } catch (err) {
                return {
                  ok: false,
                  server: row.name,
                  tool: t.name,
                  error: err instanceof Error ? err.message : "MCP tool call failed",
                };
              }
            },
          });
        }
      } catch {
        // Never let an unreachable MCP server break chat generation
      }
    })
  );

  return assembled;
}
