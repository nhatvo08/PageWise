"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  Plug,
  Plus,
  RefreshCw,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import type { ChatMcpServerDTO, McpTransportType } from "@/features/chat";

interface McpServersSectionProps {
  locale: "vi" | "en";
}

interface TestState {
  loading: boolean;
  ok?: boolean;
  latencyMs?: number;
  toolNames?: string[];
  error?: string;
}

export function McpServersSection({ locale }: McpServersSectionProps) {
  const isVi = locale === "vi";
  const [servers, setServers] = useState<ChatMcpServerDTO[]>([]);
  const [localStdioAllowed, setLocalStdioAllowed] = useState(true);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [tests, setTests] = useState<Record<string, TestState>>({});

  const [name, setName] = useState("");
  const [transport, setTransport] = useState<McpTransportType>("http");
  const [url, setUrl] = useState("");
  const [authHeader, setAuthHeader] = useState("");
  const [command, setCommand] = useState("");
  const [argsText, setArgsText] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/chat/mcp-servers");
      if (!res.ok) return;
      const data = (await res.json()) as {
        servers?: ChatMcpServerDTO[];
        localStdioAllowed?: boolean;
      };
      setServers(Array.isArray(data.servers) ? data.servers : []);
      if (typeof data.localStdioAllowed === "boolean") {
        setLocalStdioAllowed(data.localStdioAllowed);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const resetForm = () => {
    setFormOpen(false);
    setName("");
    setTransport("http");
    setUrl("");
    setAuthHeader("");
    setCommand("");
    setArgsText("");
    setErrorMsg(null);
  };

  const handleCreate = async () => {
    if (!name.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const headers = authHeader.trim()
        ? { Authorization: authHeader.trim() }
        : undefined;
      const args = argsText.trim()
        ? argsText.trim().split(/\s+/).filter(Boolean)
        : [];
      const res = await fetch("/api/chat/mcp-servers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          transport,
          url: transport !== "stdio" ? url.trim() : "",
          headers,
          command: transport === "stdio" ? command.trim() : "",
          args: transport === "stdio" ? args : [],
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to add MCP server");
        return;
      }
      resetForm();
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (s: ChatMcpServerDTO) => {
    await fetch("/api/chat/mcp-servers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: s.id, enabled: !s.enabled }),
    });
    await load();
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/chat/mcp-servers?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await load();
  };

  const handleTest = async (id: string) => {
    setTests((prev) => ({ ...prev, [id]: { loading: true } }));
    try {
      const res = await fetch("/api/chat/mcp-servers/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        latencyMs?: number;
        tools?: Array<{ name: string }>;
        error?: string;
      };
      setTests((prev) => ({
        ...prev,
        [id]: {
          loading: false,
          ok: Boolean(data.ok),
          latencyMs: data.latencyMs,
          toolNames: (data.tools ?? []).map((t) => t.name),
          error: data.error,
        },
      }));
    } catch (err) {
      setTests((prev) => ({
        ...prev,
        [id]: {
          loading: false,
          ok: false,
          error: err instanceof Error ? err.message : "Test failed",
        },
      }));
    }
  };

  return (
    <section
      className="pt-5 mt-5 border-t space-y-3"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Plug className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            {isVi
              ? `External MCP Servers (${servers.length})`
              : `External MCP Servers (${servers.length})`}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setFormOpen((v) => !v)}
          className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold cursor-pointer hover:bg-[var(--bg-secondary)]"
          style={{ borderColor: "var(--border-subtle)", color: "var(--accent)" }}
        >
          <Plus className="h-3 w-3" />
          <span>{isVi ? "Thêm MCP Server" : "Add MCP Server"}</span>
        </button>
      </div>

      {formOpen && (
        <div
          className="rounded-2xl border p-3.5 space-y-2.5"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--accent)",
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">
              {isVi ? "Kết nối MCP Server mới" : "Connect New MCP Server"}
            </span>
            <button type="button" onClick={resetForm} className="cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isVi ? "Tên server (VD: GitHub MCP)" : "Server name (e.g. GitHub MCP)"}
              className="rounded-xl border px-3 py-1.5 text-xs outline-none"
              style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
            />
            <select
              value={transport}
              onChange={(e) => setTransport(e.target.value as McpTransportType)}
              className="rounded-xl border px-3 py-1.5 text-xs outline-none"
              style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
            >
              <option value="http">Streamable HTTP (JSON-RPC)</option>
              <option value="sse">HTTP / SSE</option>
              {localStdioAllowed && (
                <option value="stdio">
                  {isVi ? "Stdio Local Command" : "Local Stdio Command"}
                </option>
              )}
            </select>
          </div>

          {transport !== "stdio" ? (
            <>
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://mcp.example.com/mcp"
                className="w-full rounded-xl border px-3 py-1.5 font-mono text-xs outline-none"
                style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
              />
              <input
                type="password"
                value={authHeader}
                onChange={(e) => setAuthHeader(e.target.value)}
                placeholder={
                  isVi
                    ? "Header Authorization (tùy chọn, mã hóa AES-256-GCM)"
                    : "Authorization header (optional, encrypted at rest)"
                }
                className="w-full rounded-xl border px-3 py-1.5 font-mono text-xs outline-none"
                style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
              />
            </>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                value={command}
                onChange={(e) => setCommand(e.target.value)}
                placeholder="npx"
                className="rounded-xl border px-3 py-1.5 font-mono text-xs outline-none"
                style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
              />
              <input
                value={argsText}
                onChange={(e) => setArgsText(e.target.value)}
                placeholder="-y @modelcontextprotocol/server-filesystem ."
                className="rounded-xl border px-3 py-1.5 font-mono text-xs outline-none"
                style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
              />
            </div>
          )}

          {errorMsg && (
            <div className="text-[11px]" style={{ color: "var(--danger)" }}>
              {errorMsg}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={resetForm}
              className="rounded-xl border px-3 py-1 text-xs cursor-pointer"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {isVi ? "Hủy" : "Cancel"}
            </button>
            <button
              type="button"
              disabled={saving || !name.trim()}
              onClick={() => void handleCreate()}
              className="inline-flex items-center gap-1 rounded-xl px-3 py-1 text-xs font-semibold cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {saving && <Loader2 className="h-3 w-3 animate-spin" />}
              <span>{isVi ? "Lưu MCP" : "Save MCP"}</span>
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="text-xs" style={{ color: "var(--text-muted)" }}>
          {isVi ? "Đang tải MCP Servers..." : "Loading MCP Servers..."}
        </div>
      ) : servers.length === 0 ? (
        <div
          className="rounded-2xl border border-dashed px-3.5 py-3 text-[11.5px]"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          {isVi
            ? "Chưa kết nối MCP Server ngoài nào. Bạn có thể cắm thêm công cụ qua Streamable HTTP/SSE hoặc Stdio local."
            : "No external MCP servers connected yet. Add Streamable HTTP/SSE or local Stdio servers to expand AI tools."}
        </div>
      ) : (
        <div className="space-y-2">
          {servers.map((s) => {
            const st = tests[s.id];
            return (
              <div
                key={s.id}
                className="rounded-2xl border px-3.5 py-2.5 space-y-1.5"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                  opacity: s.enabled ? 1 : 0.6,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold truncate">{s.name}</span>
                      <span
                        className="rounded px-1.5 py-0.5 font-mono text-[9.5px] uppercase"
                        style={{
                          backgroundColor: "var(--bg-secondary)",
                          color: "var(--text-muted)",
                        }}
                      >
                        {s.transport}
                      </span>
                    </div>
                    <div
                      className="font-mono text-[10.5px] truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {s.transport === "stdio"
                        ? `${s.command} ${s.args.join(" ")}`
                        : s.url}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleTest(s.id)}
                      disabled={st?.loading}
                      className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] cursor-pointer hover:bg-[var(--bg-secondary)]"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      {st?.loading ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3 w-3" />
                      )}
                      <span>{isVi ? "Kiểm tra" : "Test"}</span>
                    </button>
                    <input
                      type="checkbox"
                      checked={s.enabled}
                      onChange={() => void handleToggle(s)}
                      className="cursor-pointer accent-[var(--accent)]"
                    />
                    <button
                      type="button"
                      onClick={() => void handleDelete(s.id)}
                      className="p-1 rounded-lg cursor-pointer hover:bg-[var(--danger-soft)]"
                      style={{ color: "var(--danger)" }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {st && !st.loading && (
                  <div className="flex items-center gap-1.5 text-[11px]">
                    {st.ok ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                        <span style={{ color: "var(--text-secondary)" }}>
                          {isVi
                            ? `Kết nối OK (${st.latencyMs}ms) · ${st.toolNames?.length ?? 0} tool`
                            : `Connected (${st.latencyMs}ms) · ${st.toolNames?.length ?? 0} tool(s)`}
                          {st.toolNames && st.toolNames.length > 0
                            ? `: ${st.toolNames.slice(0, 6).join(", ")}`
                            : ""}
                        </span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--danger)" }} />
                        <span style={{ color: "var(--danger)" }}>{st.error}</span>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
