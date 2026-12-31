"use client";

import { AlertTriangle } from "lucide-react";
import { computeLineDiff } from "../../../lib/text-diff";
import type { VaultSyncConflictClientItem } from "../../../vault-extras-api";

interface VaultSyncConflictsPanelProps {
  locale: "vi" | "en";
  conflicts: VaultSyncConflictClientItem[];
  expandedConflict: string | null;
  resolvingFile: string | null;
  onToggleExpand: (file: string | null) => void;
  onResolve: (file: string, resolution: "keep_db" | "keep_disk" | "keep_both") => void;
}

export function VaultSyncConflictsPanel({
  locale,
  conflicts,
  expandedConflict,
  resolvingFile,
  onToggleExpand,
  onResolve,
}: VaultSyncConflictsPanelProps) {
  const isVi = locale === "vi";
  if (conflicts.length === 0) return null;

  return (
    <section
      className="rounded-xl border p-4 space-y-3"
      style={{ backgroundColor: "var(--bg-primary)", borderColor: "#d97706" }}
    >
      <div className="flex items-center gap-2 text-xs font-bold" style={{ color: "#b45309" }}>
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span>
          {conflicts.length}{" "}
          {isVi ? "xung đột đồng bộ cần xử lý" : "sync conflict(s) awaiting resolution"}
        </span>
      </div>

      <div className="space-y-2">
        {conflicts.map((c) => {
          const isOpen = expandedConflict === c.conflictFile;
          const busy = resolvingFile === c.conflictFile;
          const diffLines = isOpen ? computeLineDiff(c.dbContent, c.diskContent) : [];

          return (
            <div
              key={c.conflictFile}
              className="rounded-lg border p-3 space-y-2"
              style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{c.title}</div>
                  <div className="font-mono text-[10.5px] truncate" style={{ color: "var(--text-muted)" }}>
                    {c.conflictFile} (+{c.addedLines} / -{c.removedLines})
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onToggleExpand(isOpen ? null : c.conflictFile)}
                    className="rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    {isOpen ? (isVi ? "Ẩn Diff" : "Hide Diff") : (isVi ? "Xem Diff" : "Compare Diff")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onResolve(c.conflictFile, "keep_db")}
                    className="rounded-lg border px-2 py-1 text-[11px] font-semibold cursor-pointer hover:bg-[var(--bg-hover)] disabled:opacity-50"
                    style={{ borderColor: "var(--accent)", color: "var(--accent)" }}
                  >
                    {isVi ? "Giữ bản PageWise" : "Keep PageWise"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onResolve(c.conflictFile, "keep_disk")}
                    className="rounded-lg border px-2 py-1 text-[11px] font-semibold cursor-pointer hover:bg-[var(--bg-hover)] disabled:opacity-50"
                    style={{ borderColor: "var(--border-strong)" }}
                  >
                    {isVi ? "Lấy bản trên máy" : "Use Local File"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onResolve(c.conflictFile, "keep_both")}
                    className="rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-hover)] disabled:opacity-50"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    {isVi ? "Giữ cả hai" : "Keep Both"}
                  </button>
                </div>
              </div>

              {isOpen && (
                <div
                  className="max-h-56 overflow-y-auto rounded-lg border p-2 font-mono text-[11px]"
                  style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
                >
                  {diffLines.slice(0, 120).map((line, idx) => (
                    <div
                      key={idx}
                      className="px-1.5 py-0.5 whitespace-pre-wrap"
                      style={{
                        backgroundColor:
                          line.kind === "added"
                            ? "rgba(34,197,94,0.14)"
                            : line.kind === "removed"
                              ? "rgba(239,68,68,0.14)"
                              : undefined,
                        color:
                          line.kind === "added"
                            ? "#15803d"
                            : line.kind === "removed"
                              ? "#b91c1c"
                              : "var(--text-secondary)",
                      }}
                    >
                      {line.kind === "added" ? "+ " : line.kind === "removed" ? "- " : "  "}
                      {line.text}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
