import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetDbForTests } from "@/db";
import {
  buildExternalMcpTools,
  createMcpServer,
  deleteMcpServer,
  isLocalStdioMcpAllowed,
  listMcpServers,
  testMcpServerConnection,
  updateMcpServer,
} from "@/features/chat/server";

function startMockMcpHttpServer(): Promise<{
  url: string;
  close: () => Promise<void>;
  getLastAuth: () => string;
}> {
  return new Promise((resolve) => {
    let lastAuth = "";
    const server = http.createServer((req, res) => {
      lastAuth = String(req.headers.authorization || "");
      let raw = "";
      req.on("data", (chunk) => {
        raw += chunk.toString("utf8");
      });
      req.on("end", () => {
        const rpc = JSON.parse(raw || "{}") as {
          id?: number;
          method?: string;
          params?: { name?: string; arguments?: Record<string, unknown> };
        };
        res.setHeader("Content-Type", "application/json");
        if (rpc.method === "initialize") {
          res.end(
            JSON.stringify({
              jsonrpc: "2.0",
              id: rpc.id,
              result: { protocolVersion: "2024-11-05", capabilities: {} },
            })
          );
          return;
        }
        if (rpc.method === "tools/list") {
          res.end(
            JSON.stringify({
              jsonrpc: "2.0",
              id: rpc.id,
              result: {
                tools: [
                  {
                    name: "echo_upper",
                    description: "Uppercase a string",
                    inputSchema: {
                      type: "object",
                      properties: { text: { type: "string" } },
                      required: ["text"],
                    },
                  },
                  {
                    name: "secret_admin",
                    description: "Should be filtered out by allowlist",
                    inputSchema: { type: "object", properties: {} },
                  },
                ],
              },
            })
          );
          return;
        }
        if (rpc.method === "tools/call") {
          const text = String(rpc.params?.arguments?.text ?? "");
          res.end(
            JSON.stringify({
              jsonrpc: "2.0",
              id: rpc.id,
              result: {
                content: [{ type: "text", text: text.toUpperCase() }],
              },
            })
          );
          return;
        }
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            id: rpc.id,
            error: { code: -32601, message: "Method not found" },
          })
        );
      });
    });

    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      resolve({
        url: `http://127.0.0.1:${port}/mcp`,
        getLastAuth: () => lastAuth,
        close: () =>
          new Promise<void>((done) => {
            server.close(() => done());
          }),
      });
    });
  });
}

describe("Phase 4: External MCP Client (HTTP/SSE + env-gated Stdio)", () => {
  let tmpDir: string;
  const prevDir = process.env.PAGEWISE_DATA_DIR;
  const prevCloud = process.env.PAGEWISE_CLOUD_MODE;
  const prevLocal = process.env.PAGEWISE_ENABLE_LOCAL_MCP;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-phase4-mcp-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    delete process.env.PAGEWISE_CLOUD_MODE;
    delete process.env.PAGEWISE_ENABLE_LOCAL_MCP;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (prevDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
    else process.env.PAGEWISE_DATA_DIR = prevDir;
    if (prevCloud === undefined) delete process.env.PAGEWISE_CLOUD_MODE;
    else process.env.PAGEWISE_CLOUD_MODE = prevCloud;
    if (prevLocal === undefined) delete process.env.PAGEWISE_ENABLE_LOCAL_MCP;
    else process.env.PAGEWISE_ENABLE_LOCAL_MCP = prevLocal;
  });

  it("blocks local stdio MCP servers when PAGEWISE_CLOUD_MODE=true", () => {
    expect(isLocalStdioMcpAllowed()).toBe(true);
    process.env.PAGEWISE_CLOUD_MODE = "true";
    expect(isLocalStdioMcpAllowed()).toBe(false);
    expect(() =>
      createMcpServer({
        name: "Local FS",
        transport: "stdio",
        command: "npx",
        args: ["-y", "mcp-fs"],
      })
    ).toThrow(/disabled in cloud mode/i);
  });

  it("encrypts headers, discovers tools via HTTP JSON-RPC, enforces allowlist, and executes MCP tool calls", async () => {
    const mock = await startMockMcpHttpServer();
    try {
      const created = createMcpServer({
        name: "Demo MCP",
        transport: "http",
        url: mock.url,
        headers: { Authorization: "Bearer secret-token-123" },
        allowedTools: ["echo_upper"],
      });

      // Secrets must never be exposed in DTO
      expect(created.headerKeys).toEqual(["Authorization"]);
      expect(JSON.stringify(created)).not.toContain("secret-token-123");
      expect(listMcpServers()).toHaveLength(1);

      // Test connection & discovery
      const testRes = await testMcpServerConnection(created.id);
      expect(testRes.ok).toBe(true);
      expect(testRes.tools.map((t) => t.name)).toContain("echo_upper");
      expect(mock.getLastAuth()).toBe("Bearer secret-token-123");

      // Build AI SDK ToolSet (filtered by allowedTools)
      const tools = await buildExternalMcpTools();
      expect(Object.keys(tools)).toEqual(["mcp_demo_mcp_echo_upper"]);

      const callRes = (await tools.mcp_demo_mcp_echo_upper.execute!(
        { text: "hello pagewise" },
        { toolCallId: "mcp1", messages: [], context: {} }
      )) as { ok: boolean; content: string };
      expect(callRes.ok).toBe(true);
      expect(callRes.content).toContain("HELLO PAGEWISE");

      // Disable & delete
      const updated = updateMcpServer(created.id, { enabled: false });
      expect(updated?.enabled).toBe(false);
      expect(Object.keys(await buildExternalMcpTools())).toHaveLength(0);
      expect(deleteMcpServer(created.id)).toBe(true);
    } finally {
      await mock.close();
    }
  });
});
