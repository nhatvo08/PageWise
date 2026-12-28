"use client";

import React from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Loader2,
  Play,
  PlayCircle,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
import { translations } from "@/lib/i18n/translations";
import type { SandboxCellKind, SandboxNotebookCell } from "../schemas";

interface SandboxNotebookViewProps {
  locale: "vi" | "en";
  cells: SandboxNotebookCell[];
  running: boolean;
  onChangeCells: (cells: SandboxNotebookCell[]) => void;
  onRunCell: (cellId: string) => void;
  onAddCell: (kind: SandboxCellKind) => void;
  onResetKernels: () => void;
  onAskAiAboutCell?: (cell: SandboxNotebookCell) => void;
}

const CELL_BADGE_COLORS: Record<SandboxCellKind, string> = {
  python: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
  javascript: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  typescript: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
  sql: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  markdown: "bg-purple-500/15 text-purple-700 dark:text-purple-300",
};

export const SandboxNotebookView = React.memo(function SandboxNotebookView({
  locale,
  cells,
  running,
  onChangeCells,
  onRunCell,
  onAddCell,
  onResetKernels,
  onAskAiAboutCell,
}: SandboxNotebookViewProps) {
  const t = translations[locale];

  const updateCellSource = (id: string, source: string) => {
    onChangeCells(cells.map((c) => (c.id === id ? { ...c, source } : c)));
  };

  const removeCell = (id: string) => {
    onChangeCells(cells.filter((c) => c.id !== id));
  };

  const moveCell = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= cells.length) return;
    const next = [...cells];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    onChangeCells(next);
  };

  const runAll = async () => {
    for (const c of cells) {
      if (c.kind !== "markdown") {
        await onRunCell(c.id);
      }
    }
  };

  return (
    <div className="flex h-full flex-col min-h-0">
      {/* Notebook Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-xs shrink-0"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex flex-wrap items-center gap-1">
          {(["python", "typescript", "sql", "markdown"] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => onAddCell(kind)}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer hover:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <Plus className="h-3 w-3" />
              <span className="capitalize">{kind === "typescript" ? "JS/TS" : kind}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={running}
            onClick={() => void runAll()}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            {running ? <Loader2 className="h-3 w-3 animate-spin" /> : <PlayCircle className="h-3.5 w-3.5" />}
            <span>{t.sandboxRunAll}</span>
          </button>
          <button
            type="button"
            onClick={onResetKernels}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] cursor-pointer hover:bg-[var(--bg-elevated)]"
            style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
            title={t.sandboxRestartKernel}
          >
            <RotateCcw className="h-3 w-3" />
            <span>{t.sandboxRestartKernel}</span>
          </button>
        </div>
      </div>

      {/* Cells List */}
      <div className="flex-1 overflow-y-auto pw-chat-scroll-subtle p-3 space-y-3">
        {cells.map((cell, idx) => (
          <div
            key={cell.id}
            className="rounded-2xl border overflow-hidden shadow-xs"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor:
                cell.lastOutcome === "error" ? "var(--danger)" : "var(--border-subtle)",
            }}
          >
            {/* Cell Header */}
            <div
              className="flex items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px]"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10.5px] opacity-65">
                  [{cell.executionCount ?? " "}]
                </span>
                <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${CELL_BADGE_COLORS[cell.kind]}`}>
                  {cell.kind}
                </span>
                {cell.durationMs !== undefined && cell.durationMs > 0 && (
                  <span className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                    {cell.durationMs}ms
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1">
                {cell.kind !== "markdown" && (
                  <button
                    type="button"
                    disabled={running}
                    onClick={() => onRunCell(cell.id)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold cursor-pointer hover:bg-[var(--bg-elevated)] disabled:opacity-45"
                    style={{ color: "var(--accent)" }}
                  >
                    <Play className="h-3 w-3" />
                    <span>{t.sandboxRun}</span>
                  </button>
                )}
                {onAskAiAboutCell && (
                  <button
                    type="button"
                    onClick={() => onAskAiAboutCell(cell)}
                    className="rounded-md p-1 cursor-pointer hover:bg-[var(--bg-elevated)]"
                    style={{ color: "var(--text-secondary)" }}
                    title={t.sandboxAskAiCell}
                  >
                    <Sparkles className="h-3 w-3" />
                  </button>
                )}
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveCell(idx, -1)}
                  className="rounded-md p-1 cursor-pointer disabled:opacity-30"
                  aria-label="Move cell up"
                >
                  <ArrowUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={idx === cells.length - 1}
                  onClick={() => moveCell(idx, 1)}
                  className="rounded-md p-1 cursor-pointer disabled:opacity-30"
                  aria-label="Move cell down"
                >
                  <ArrowDown className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => removeCell(cell.id)}
                  className="rounded-md p-1 cursor-pointer hover:bg-[var(--bg-elevated)]"
                  style={{ color: "var(--danger)" }}
                  aria-label="Delete cell"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>

            {/* Cell Editor */}
            <textarea
              rows={Math.min(18, Math.max(2, cell.source.split("\n").length + 1))}
              value={cell.source}
              onChange={(e) => updateCellSource(cell.id, e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && cell.kind !== "markdown") {
                  e.preventDefault();
                  onRunCell(cell.id);
                }
              }}
              className="block w-full resize-y px-3.5 py-2.5 font-mono text-[12.5px] leading-relaxed outline-none"
              style={{
                backgroundColor: "var(--bg-primary)",
                color: "var(--text-primary)",
              }}
            />

            {/* Markdown preview */}
            {cell.kind === "markdown" && cell.source.trim() && (
              <div
                className="border-t px-4 py-2.5 text-sm"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <RichMarkdown content={cell.source} />
              </div>
            )}

            {/* Cell Outputs */}
            {(cell.stdout || cell.stderr || (cell.images?.length ?? 0) > 0 || (cell.tables?.length ?? 0) > 0) && (
              <div
                className="border-t divide-y text-xs"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-secondary)",
                }}
              >
                {cell.stdout && (
                  <pre className="m-0 px-3.5 py-2 font-mono text-[12px] whitespace-pre-wrap overflow-x-auto">
                    {cell.stdout}
                  </pre>
                )}
                {cell.stderr && (
                  <div
                    className="px-3.5 py-2 space-y-1"
                    style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger)" }}
                  >
                    <div className="flex items-center gap-1 text-[10.5px] font-semibold uppercase">
                      <AlertTriangle className="h-3 w-3" />
                      <span>Error</span>
                    </div>
                    <pre className="m-0 font-mono text-[11.5px] whitespace-pre-wrap overflow-x-auto">
                      {cell.stderr}
                    </pre>
                  </div>
                )}
                {cell.images && cell.images.length > 0 && (
                  <div className="p-3 space-y-2">
                    {cell.images.map((img, i) => (
                      <img
                        key={`${img.name}-${i}`}
                        src={img.dataUrl}
                        alt={img.name}
                        className="max-w-full rounded-xl border bg-white"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />
                    ))}
                  </div>
                )}
                {cell.tables && cell.tables.length > 0 && (
                  <div className="p-2.5 overflow-x-auto">
                    {cell.tables.map((tbl, ti) => (
                      <table key={ti} className="w-full border-collapse font-mono text-[11px]">
                        <thead>
                          <tr>
                            {tbl.columns.map((c) => (
                              <th
                                key={c}
                                className="border-b px-2 py-1 text-left font-semibold"
                                style={{ borderColor: "var(--border-subtle)" }}
                              >
                                {c}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {tbl.rows.slice(0, 30).map((row, ri) => (
                            <tr key={ri}>
                              {row.map((val, ci) => (
                                <td key={ci} className="border-b px-2 py-1" style={{ borderColor: "var(--border-subtle)" }}>
                                  {val === null ? "NULL" : String(val)}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
});
