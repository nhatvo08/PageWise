"use client";

import React from "react";
import {
  CheckCircle2,
  Loader2,
  RefreshCw,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import type { ChatMcpServerDTO, McpTransportType } from "@/features/chat";

export interface McpTestState {
  loading: boolean;
  ok?: boolean;
  latencyMs?: number;
  toolNames?: string[];
  error?: string;
}

interface McpAddServerFormProps {
  isVi: boolean;
  localStdioAllowed: boolean;
  name: string;
  transport: McpTransportType;
  url: string;
  authHeader: string;
  command: string;
  argsText: string;
  saving: boolean;
  errorMsg: string | null;
  onNameChange: (val: string) => void;
  onTransportChange: (val: McpTransportType) => void;
  onUrlChange: (val: string) => void;
  onAuthHeaderChange: (val: string) => void;
  onCommandChange: (val: string) => void;
  onArgsTextChange: (val: string) => void;
  onCancel: () => void;
  onSubmit: () => void;
}

export function McpAddServerForm({
  isVi,
  localStdioAllowed,
  name,
  transport,
  url,
  authHeader,
  command,
  argsText,
  saving,
  errorMsg,
  onNameChange,
  onTransportChange,
  onUrlChange,
  onAuthHeaderChange,
  onCommandChange,
  onArgsTextChange,
  onCancel,
  onSubmit,
}: McpAddServerFormProps) {
  return (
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
        <button type="button" onClick={onCancel} className="cursor-pointer">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <input
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder={isVi ? "Tên server (VD: GitHub MCP)" : "Server name (e.g. GitHub MCP)"}
          className="rounded-xl border px-3 py-1.5 text-xs outline-none"
          style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
        />
        <select
          value={transport}
          onChange={(e) => onTransportChange(e.target.value as McpTransportType)}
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
            onChange={(e) => onUrlChange(e.target.value)}
            placeholder="https://mcp.example.com/mcp"
            className="w-full rounded-xl border px-3 py-1.5 font-mono text-xs outline-none"
            style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
          />
          <input
            type="password"
            value={authHeader}
            onChange={(e) => onAuthHeaderChange(e.target.value)}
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
            onChange={(e) => onCommandChange(e.target.value)}
            placeholder="npx"
            className="rounded-xl border px-3 py-1.5 font-mono text-xs outline-none"
            style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
          />
          <input
            value={argsText}
            onChange={(e) => onArgsTextChange(e.target.value)}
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
          onClick={onCancel}
          className="rounded-xl border px-3 py-1 text-xs cursor-pointer"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {isVi ? "Hủy" : "Cancel"}
        </button>
        <button
          type="button"
          disabled={saving || !name.trim()}
          onClick={onSubmit}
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
  );
}

interface McpServerCardProps {
  server: ChatMcpServerDTO;
  testState?: McpTestState;
  isVi: boolean;
  onTest: (id: string) => void;
  onToggle: (server: ChatMcpServerDTO) => void;
  onDelete: (id: string) => void;
}

export function McpServerCard({
  server: s,
  testState: st,
  isVi,
  onTest,
  onToggle,
  onDelete,
}: McpServerCardProps) {
  return (
    <div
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
            onClick={() => onTest(s.id)}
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
            onChange={() => onToggle(s)}
            className="cursor-pointer accent-[var(--accent)]"
          />
          <button
            type="button"
            onClick={() => onDelete(s.id)}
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
}
