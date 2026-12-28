"use client";

import React from "react";
import { Database, Loader2, Play, Table2 } from "lucide-react";
import { translations } from "@/lib/i18n/translations";
import type { SandboxSqlSchemaTable, SandboxSqlTableResult } from "../schemas";

interface SandboxSqlPanelProps {
  locale: "vi" | "en";
  schema: SandboxSqlSchemaTable[];
  sqlQuery: string;
  results: SandboxSqlTableResult[];
  running: boolean;
  onChangeSql: (sql: string) => void;
  onRunSql: (sql: string) => void;
}

export const SandboxSqlPanel = React.memo(function SandboxSqlPanel({
  locale,
  schema,
  sqlQuery,
  results,
  running,
  onChangeSql,
  onRunSql,
}: SandboxSqlPanelProps) {
  const t = translations[locale];

  return (
    <div className="flex h-full flex-col gap-2 overflow-auto p-3 text-xs">
      {/* Loaded Tables Strip */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className="inline-flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          <Database className="h-3 w-3" />
          {t.sandboxSqlTables} ({schema.length}):
        </span>
        {schema.length === 0 ? (
          <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            {t.sandboxSqlEmpty}
          </span>
        ) : (
          schema.map((tbl) => (
            <button
              key={tbl.name}
              type="button"
              onClick={() => onChangeSql(`SELECT * FROM "${tbl.name}" LIMIT 50;`)}
              className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10.5px] cursor-pointer hover:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              title={`${tbl.sourceFile} (${tbl.columns.map((c) => `${c.name}:${c.type}`).join(", ")})`}
            >
              <Table2 className="h-3 w-3 text-amber-500" />
              <span>{tbl.name}</span>
              <span className="opacity-60">({tbl.rowCount})</span>
            </button>
          ))
        )}
      </div>

      {/* SQL Query Input */}
      <div className="flex flex-col gap-1.5">
        <textarea
          rows={3}
          value={sqlQuery}
          onChange={(e) => onChangeSql(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              onRunSql(sqlQuery);
            }
          }}
          placeholder="SELECT * FROM sales LIMIT 20;"
          className="w-full rounded-xl border p-2.5 font-mono text-[12px] outline-none resize-y"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        />
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={running || !sqlQuery.trim()}
            onClick={() => onRunSql(sqlQuery)}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11.5px] font-semibold cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            <span>{t.sandboxRunSql}</span>
          </button>
        </div>
      </div>

      {/* Result Tables */}
      {results.map((res, idx) => (
        <div
          key={`${idx}-${res.statement.slice(0, 24)}`}
          className="rounded-xl border overflow-hidden"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-primary)",
          }}
        >
          <div
            className="flex items-center justify-between px-3 py-1.5 text-[10.5px] border-b"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
          >
            <span className="font-mono truncate">{res.statement}</span>
            <span className="shrink-0 ml-2">
              {res.rowCount} {t.sandboxSqlRows}
              {res.truncated ? " (500 max)" : ""}
            </span>
          </div>
          <div className="overflow-x-auto max-h-60">
            <table className="w-full border-collapse text-left font-mono text-[11.5px]">
              <thead>
                <tr style={{ backgroundColor: "var(--bg-elevated)" }}>
                  {res.columns.map((col) => (
                    <th
                      key={col}
                      className="border-b px-2.5 py-1.5 font-semibold whitespace-nowrap"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {res.rows.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className="border-b last:border-b-0 hover:bg-[var(--bg-secondary)]"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="px-2.5 py-1 whitespace-nowrap">
                        {cell === null ? (
                          <span className="italic opacity-45">NULL</span>
                        ) : (
                          String(cell)
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
});
