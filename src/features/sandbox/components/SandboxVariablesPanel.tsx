"use client";

import React, { useMemo, useState } from "react";
import { RefreshCw, Search, Table2 } from "lucide-react";
import type { KernelVariableInfo } from "../ide-schemas";
import { SandboxDataFrameModal } from "./SandboxDataFrameModal";

interface SandboxVariablesPanelProps {
  sessionId: string;
  projectId?: string | null;
  locale: "vi" | "en";
  variables: KernelVariableInfo[];
  loading: boolean;
  onRefresh: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const SandboxVariablesPanel = React.memo(function SandboxVariablesPanel({
  sessionId,
  projectId,
  locale,
  variables,
  loading,
  onRefresh,
}: SandboxVariablesPanelProps) {
  const [filter, setFilter] = useState("");
  const [inspectingVar, setInspectingVar] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return variables;
    return variables.filter(
      (v) => v.name.toLowerCase().includes(q) || v.type.toLowerCase().includes(q)
    );
  }, [variables, filter]);

  return (
    <div className="flex h-full flex-col text-xs">
      <div
        className="flex items-center justify-between gap-2 border-b px-2.5 py-1.5 shrink-0"
        style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
      >
        <div
          className="flex flex-1 items-center gap-1.5 rounded-lg border px-2 py-1"
          style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        >
          <Search className="h-3 w-3 opacity-55 shrink-0" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={
              locale === "vi" ? "Lọc biến trong RAM kernel..." : "Filter live kernel variables..."
            }
            className="w-full bg-transparent text-[11.5px] outline-none"
          />
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] cursor-pointer hover:border-[var(--accent)]"
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
        >
          <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
          <span>{locale === "vi" ? "Làm mới" : "Refresh"}</span>
        </button>
      </div>

      <div className="flex-1 overflow-auto pw-chat-scroll-subtle">
        {filtered.length === 0 ? (
          <div className="py-8 px-4 text-center text-[11.5px]" style={{ color: "var(--text-muted)" }}>
            {locale === "vi"
              ? "Chưa có biến nào trong bộ nhớ Kernel. Chạy mã Python trên Native Kernel để theo dõi biến, mảng NumPy và bảng Pandas trực tiếp tại đây."
              : "No variables in kernel memory yet. Run Python code on the Native Kernel to inspect live variables, NumPy arrays, and Pandas DataFrames here."}
          </div>
        ) : (
          <table className="w-full border-collapse font-mono text-[11.5px]">
            <thead
              className="sticky top-0 z-10 text-left text-[10.5px] uppercase"
              style={{ backgroundColor: "var(--bg-elevated)", color: "var(--text-muted)" }}
            >
              <tr>
                <th className="border-b px-2.5 py-1.5">Name</th>
                <th className="border-b px-2.5 py-1.5">Type</th>
                <th className="border-b px-2.5 py-1.5">Shape / Len</th>
                <th className="border-b px-2.5 py-1.5">Size</th>
                <th className="border-b px-2.5 py-1.5">Value</th>
                <th className="border-b px-2 py-1.5 text-right">Data</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((v) => (
                <tr
                  key={v.name}
                  className="border-b hover:bg-[var(--bg-secondary)]"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <td className="px-2.5 py-1.5 font-semibold" style={{ color: "var(--accent)" }}>
                    {v.name}
                  </td>
                  <td className="px-2.5 py-1.5 opacity-80 whitespace-nowrap">{v.type}</td>
                  <td className="px-2.5 py-1.5 whitespace-nowrap">
                    {v.shape ?? (v.length !== null ? `len=${v.length}` : "—")}
                  </td>
                  <td className="px-2.5 py-1.5 whitespace-nowrap opacity-75">
                    {formatBytes(v.sizeBytes)}
                  </td>
                  <td className="px-2.5 py-1.5 max-w-[260px] truncate opacity-90" title={v.repr}>
                    {v.repr}
                  </td>
                  <td className="px-2 py-1.5 text-right">
                    {v.previewable && (
                      <button
                        type="button"
                        onClick={() => setInspectingVar(v.name)}
                        className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-sans font-medium cursor-pointer hover:border-[var(--accent)]"
                        style={{
                          backgroundColor: "var(--accent-soft)",
                          borderColor: "var(--accent)",
                          color: "var(--accent)",
                        }}
                      >
                        <Table2 className="h-3 w-3" />
                        <span>{locale === "vi" ? "Xem bảng" : "View"}</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <SandboxDataFrameModal
        sessionId={sessionId}
        projectId={projectId}
        variableName={inspectingVar}
        locale={locale}
        onClose={() => setInspectingVar(null)}
      />
    </div>
  );
});
