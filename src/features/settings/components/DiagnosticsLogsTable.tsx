"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronUp, Loader2, Trash2 } from "lucide-react";
import type { DiagnosticsLogItem } from "../diagnostics-api";

export interface DiagnosticsLogsTableProps {
  locale: "vi" | "en";
  logs: DiagnosticsLogItem[];
  loading: boolean;
  taskFilter: string;
  statusFilter: string;
  search: string;
  onTaskFilterChange: (next: string) => void;
  onStatusFilterChange: (next: string) => void;
  onSearchChange: (next: string) => void;
  onPrune: () => void;
  onClear: () => void;
}

const STATUS_STYLE: Record<
  DiagnosticsLogItem["status"],
  { bg: string; fg: string }
> = {
  ok: { bg: "rgba(16,185,129,0.14)", fg: "#10b981" },
  fallback: { bg: "rgba(245,158,11,0.14)", fg: "#f59e0b" },
  error: { bg: "var(--danger-soft)", fg: "var(--danger)" },
  aborted: { bg: "var(--bg-secondary)", fg: "var(--text-muted)" },
};

export function DiagnosticsLogsTable({
  locale,
  logs,
  loading,
  taskFilter,
  statusFilter,
  search,
  onTaskFilterChange,
  onStatusFilterChange,
  onSearchChange,
  onPrune,
  onClear,
}: DiagnosticsLogsTableProps) {
  const isVi = locale === "vi";
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <section
      className="rounded-xl border p-5 space-y-3"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">
          {isVi ? `Nhật ký gọi AI (${logs.length})` : `AI Request Logs (${logs.length})`}
        </h3>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onPrune}
            className="rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-secondary)]"
            style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
          >
            {isVi ? "Dọn log cũ" : "Prune old"}
          </button>
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer hover:bg-[var(--danger-soft)]"
            style={{ borderColor: "var(--danger)", color: "var(--danger)" }}
          >
            <Trash2 className="h-3 w-3" />
            <span>{isVi ? "Xóa hết" : "Clear all"}</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <input
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={isVi ? "Lọc model, provider, lỗi..." : "Filter model, provider, error..."}
          className="rounded-lg border px-3 py-1.5 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        />
        <select
          value={taskFilter}
          onChange={(e) => onTaskFilterChange(e.target.value)}
          className="rounded-lg border px-2.5 py-1.5 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <option value="all">{isVi ? "Mọi tác vụ" : "All tasks"}</option>
          {["readerChat", "standaloneChat", "quickAi", "summary", "flashcards", "quiz", "mindmap", "studioAudio", "noteAi", "ocr", "rerank", "queryRewrite"].map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value)}
          className="rounded-lg border px-2.5 py-1.5 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <option value="all">{isVi ? "Mọi trạng thái" : "All statuses"}</option>
          <option value="ok">ok</option>
          <option value="fallback">fallback</option>
          <option value="error">error</option>
          <option value="aborted">aborted</option>
        </select>
      </div>

      {loading ? (
        <div className="py-6 flex items-center justify-center gap-2 text-xs" style={{ color: "var(--text-muted)" }}>
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>{isVi ? "Đang tải nhật ký..." : "Loading logs..."}</span>
        </div>
      ) : logs.length === 0 ? (
        <div
          className="rounded-lg border px-4 py-6 text-center text-xs"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          {isVi
            ? "Chưa có bản ghi nhật ký AI nào khớp bộ lọc."
            : "No AI request logs match the current filters."}
        </div>
      ) : (
        <div className="space-y-1.5">
          {logs.map((log) => {
            const expanded = expandedId === log.id;
            const st = STATUS_STYLE[log.status];
            const hasDetails = Boolean(
              log.errorMessage || log.promptPreview || log.responsePreview
            );
            return (
              <div
                key={log.id}
                className="rounded-lg border overflow-hidden"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <button
                  type="button"
                  onClick={() => hasDetails && setExpandedId(expanded ? null : log.id)}
                  className={`w-full px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-left text-[11.5px] ${
                    hasDetails ? "cursor-pointer hover:bg-[var(--bg-secondary)]" : "cursor-default"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase"
                      style={{ backgroundColor: st.bg, color: st.fg }}
                    >
                      {log.status}
                    </span>
                    <span className="font-semibold">{log.task}</span>
                    <code className="font-mono text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                      {log.model || "—"}
                    </code>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                    <span>{log.latencyMs}ms</span>
                    <span>{log.inputTokens + log.outputTokens} tok</span>
                    {log.estimatedCostUsd !== null && (
                      <span>${log.estimatedCostUsd.toFixed(4)}</span>
                    )}
                    <span>{new Date(log.createdAt).toLocaleTimeString()}</span>
                    {hasDetails && (
                      expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </div>
                </button>
                {expanded && hasDetails && (
                  <div
                    className="border-t px-3 py-2.5 space-y-2 text-[11px] font-mono"
                    style={{
                      backgroundColor: "var(--bg-secondary)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {log.errorMessage && (
                      <div style={{ color: "var(--danger)" }}>
                        <strong>Error:</strong> {log.errorMessage}
                      </div>
                    )}
                    {log.promptPreview && (
                      <div>
                        <strong style={{ color: "var(--text-muted)" }}>Prompt:</strong>
                        <pre className="mt-1 whitespace-pre-wrap break-words">{log.promptPreview}</pre>
                      </div>
                    )}
                    {log.responsePreview && (
                      <div>
                        <strong style={{ color: "var(--text-muted)" }}>Response:</strong>
                        <pre className="mt-1 whitespace-pre-wrap break-words">{log.responsePreview}</pre>
                      </div>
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
