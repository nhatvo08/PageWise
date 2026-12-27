"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plug, Plus } from "lucide-react";
import type { ChatMcpServerDTO, McpTransportType } from "@/features/chat";
import {
  McpAddServerForm,
  McpServerCard,
  type McpTestState,
} from "./McpServersSectionParts";

interface McpServersSectionProps {
  locale: "vi" | "en";
}

async function runMcpServerTest(id: string): Promise<McpTestState> {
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
    return {
      loading: false,
      ok: Boolean(data.ok),
      latencyMs: data.latencyMs,
      toolNames: (data.tools ?? []).map((t) => t.name),
      error: data.error,
    };
  } catch (err) {
    return {
      loading: false,
      ok: false,
      error: err instanceof Error ? err.message : "Test failed",
    };
  }
}

export function McpServersSection({ locale }: McpServersSectionProps) {
  const isVi = locale === "vi";
  const [servers, setServers] = useState<ChatMcpServerDTO[]>([]);
  const [localStdioAllowed, setLocalStdioAllowed] = useState(true);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [tests, setTests] = useState<Record<string, McpTestState>>({});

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
    const result = await runMcpServerTest(id);
    setTests((prev) => ({ ...prev, [id]: result }));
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
        <McpAddServerForm
          isVi={isVi}
          localStdioAllowed={localStdioAllowed}
          name={name}
          transport={transport}
          url={url}
          authHeader={authHeader}
          command={command}
          argsText={argsText}
          saving={saving}
          errorMsg={errorMsg}
          onNameChange={setName}
          onTransportChange={setTransport}
          onUrlChange={setUrl}
          onAuthHeaderChange={setAuthHeader}
          onCommandChange={setCommand}
          onArgsTextChange={setArgsText}
          onCancel={resetForm}
          onSubmit={() => void handleCreate()}
        />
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
          {servers.map((s) => (
            <McpServerCard
              key={s.id}
              server={s}
              testState={tests[s.id]}
              isVi={isVi}
              onTest={(id) => void handleTest(id)}
              onToggle={(server) => void handleToggle(server)}
              onDelete={(id) => void handleDelete(id)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
