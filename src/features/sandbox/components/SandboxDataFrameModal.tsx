"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Loader2, Search, X } from "lucide-react";
import { fetchKernelDataFrameApi } from "../ide-api";
import type { DataFramePreviewPayload } from "../ide-schemas";

interface SandboxDataFrameModalProps {
  sessionId: string;
  projectId?: string | null;
  variableName: string | null;
  locale: "vi" | "en";
  onClose: () => void;
}

export const SandboxDataFrameModal = React.memo(function SandboxDataFrameModal({
  sessionId,
  projectId,
  variableName,
  locale,
  onClose,
}: SandboxDataFrameModalProps) {
  const [data, setData] = useState<DataFramePreviewPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const [filterText, setFilterText] = useState("");
  const [sortCol, setSortCol] = useState<string | undefined>(undefined);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [showStats, setShowStats] = useState(false);
  const limit = 80;

  const load = useCallback(async () => {
    if (!variableName) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchKernelDataFrameApi({
        sessionId,
        projectId,
        name: variableName,
        offset,
        limit,
        sortCol,
        sortDir,
        filter: filterText.trim() || undefined,
      });
      if (res.error || !res.payload) {
        setError(res.error || "Unable to inspect tabular data.");
      } else {
        setData(res.payload);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [filterText, offset, projectId, sessionId, sortCol, sortDir, variableName]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!variableName) return null;

  const toggleSort = (col: string) => {
    if (sortCol === col) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortCol(col);
      setSortDir("asc");
    }
    setOffset(0);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        className="flex h-[82vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 text-xs shrink-0"
          style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 font-mono">
            <span className="font-semibold text-sm" style={{ color: "var(--accent)" }}>
              {variableName}
            </span>
            {data && (
              <span style={{ color: "var(--text-muted)" }}>
                {data.type} · {data.filteredRows.toLocaleString()}/{data.totalRows.toLocaleString()}{" "}
                {locale === "vi" ? "dòng" : "rows"} × {data.totalCols}{" "}
                {locale === "vi" ? "cột" : "cols"}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div
              className="flex items-center gap-1.5 rounded-lg border px-2 py-1"
              style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
            >
              <Search className="h-3.5 w-3.5 opacity-60" />
              <input
                type="text"
                value={filterText}
                onChange={(e) => {
                  setFilterText(e.target.value);
                  setOffset(0);
                }}
                placeholder={locale === "vi" ? "Lọc dữ liệu..." : "Filter rows..."}
                className="w-40 bg-transparent text-xs outline-none"
              />
            </div>

            {data && data.stats.length > 0 && (
              <button
                type="button"
                onClick={() => setShowStats((v) => !v)}
                className="rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                style={{
                  backgroundColor: showStats ? "var(--accent-soft)" : "var(--bg-secondary)",
                  borderColor: showStats ? "var(--accent)" : "var(--border-subtle)",
                  color: showStats ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                {locale === "vi" ? "Thống kê cột" : "Column Stats"}
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-secondary)]"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-3 text-xs">
          {loading && !data ? (
            <div className="flex h-full items-center justify-center gap-2" style={{ color: "var(--text-muted)" }}>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{locale === "vi" ? "Đang tải dữ liệu..." : "Loading table..."}</span>
            </div>
          ) : error ? (
            <div className="p-4 text-center" style={{ color: "var(--danger)" }}>
              {error}
            </div>
          ) : data && showStats ? (
            <table className="w-full border-collapse font-mono text-[11.5px]">
              <thead>
                <tr style={{ backgroundColor: "var(--bg-secondary)" }}>
                  <th className="border px-2.5 py-1.5 text-left">Column</th>
                  <th className="border px-2.5 py-1.5 text-left">Dtype</th>
                  <th className="border px-2.5 py-1.5 text-right">Non-Null</th>
                  <th className="border px-2.5 py-1.5 text-right">Nulls</th>
                  <th className="border px-2.5 py-1.5 text-right">Min</th>
                  <th className="border px-2.5 py-1.5 text-right">Max</th>
                  <th className="border px-2.5 py-1.5 text-right">Mean</th>
                </tr>
              </thead>
              <tbody>
                {data.stats.map((st) => (
                  <tr key={st.name} className="hover:bg-[var(--bg-secondary)]">
                    <td className="border px-2.5 py-1 font-medium">{st.name}</td>
                    <td className="border px-2.5 py-1 opacity-75">{st.dtype}</td>
                    <td className="border px-2.5 py-1 text-right">{st.nonNull}</td>
                    <td className="border px-2.5 py-1 text-right">{st.nulls}</td>
                    <td className="border px-2.5 py-1 text-right">{st.min ?? "—"}</td>
                    <td className="border px-2.5 py-1 text-right">{st.max ?? "—"}</td>
                    <td className="border px-2.5 py-1 text-right">{st.mean ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : data ? (
            <table className="w-full border-collapse font-mono text-[11.5px]">
              <thead className="sticky top-0 z-10" style={{ backgroundColor: "var(--bg-elevated)" }}>
                <tr>
                  <th className="border px-2 py-1.5 text-right opacity-60">#</th>
                  {data.columns.map((col) => (
                    <th
                      key={col}
                      onClick={() => toggleSort(col)}
                      className="border px-2.5 py-1.5 text-left cursor-pointer hover:text-[var(--accent)] whitespace-nowrap"
                    >
                      <span className="inline-flex items-center gap-1">
                        <span>{col}</span>
                        {sortCol === col &&
                          (sortDir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row, rIdx) => (
                  <tr key={offset + rIdx} className="hover:bg-[var(--bg-secondary)]">
                    <td className="border px-2 py-1 text-right opacity-50">{offset + rIdx}</td>
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="border px-2.5 py-1 whitespace-nowrap max-w-[260px] truncate">
                        {cell === null ? <span className="opacity-45 italic">null</span> : String(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </div>

        {data && (
          <div
            className="flex items-center justify-between border-t px-4 py-2 text-[11px] shrink-0"
            style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
          >
            <span style={{ color: "var(--text-muted)" }}>
              {offset + 1}–{Math.min(offset + data.rows.length, data.filteredRows)} / {data.filteredRows}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={offset === 0 || loading}
                onClick={() => setOffset((o) => Math.max(0, o - limit))}
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 cursor-pointer disabled:opacity-40"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>{locale === "vi" ? "Trước" : "Prev"}</span>
              </button>
              <button
                type="button"
                disabled={offset + limit >= data.filteredRows || loading}
                onClick={() => setOffset((o) => o + limit)}
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 cursor-pointer disabled:opacity-40"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <span>{locale === "vi" ? "Sau" : "Next"}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
