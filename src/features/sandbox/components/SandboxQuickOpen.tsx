"use client";

import React, { useEffect, useMemo, useState } from "react";
import { FileCode2, Search } from "lucide-react";
import type { SandboxFileEntry } from "../schemas";

interface SandboxQuickOpenProps {
  open: boolean;
  files: SandboxFileEntry[];
  locale: "vi" | "en";
  onClose: () => void;
  onSelectFile: (relPath: string) => void;
}

export const SandboxQuickOpen = React.memo(function SandboxQuickOpen({
  open,
  files,
  locale,
  onClose,
  onSelectFile,
}: SandboxQuickOpenProps) {
  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIdx(0);
    }
  }, [open]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return files.slice(0, 20);
    return files
      .filter((f) => f.relativePath.toLowerCase().includes(q))
      .slice(0, 20);
  }, [files, query]);

  if (!open) return null;

  const pick = (relPath: string) => {
    onSelectFile(relPath);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 pt-[12vh] px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center gap-2 border-b px-3 py-2.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <Search className="h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              else if (e.key === "ArrowDown") {
                e.preventDefault();
                setSelectedIdx((i) => Math.min(Math.max(0, matches.length - 1), i + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSelectedIdx((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter" && matches[selectedIdx]) {
                e.preventDefault();
                pick(matches[selectedIdx].relativePath);
              }
            }}
            placeholder={
              locale === "vi"
                ? "Tìm tệp nhanh trong Workspace (Ctrl+P)..."
                : "Quick open file in Workspace (Ctrl+P)..."
            }
            className="flex-1 bg-transparent text-xs outline-none font-mono"
            style={{ color: "var(--text-primary)" }}
          />
        </div>

        <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
          {matches.length === 0 ? (
            <div className="py-6 text-center text-xs" style={{ color: "var(--text-muted)" }}>
              {locale === "vi" ? "Không tìm thấy tệp phù hợp." : "No matching files."}
            </div>
          ) : (
            matches.map((file, idx) => (
              <button
                key={file.id}
                type="button"
                onClick={() => pick(file.relativePath)}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-mono cursor-pointer transition-colors"
                style={{
                  backgroundColor: idx === selectedIdx ? "var(--accent-soft)" : "transparent",
                  color: idx === selectedIdx ? "var(--accent)" : "var(--text-primary)",
                }}
              >
                <span className="flex items-center gap-2 truncate">
                  <FileCode2 className="h-3.5 w-3.5 shrink-0 opacity-75" />
                  <span className="truncate">{file.relativePath}</span>
                </span>
                <span className="text-[10px] opacity-65 shrink-0">
                  {file.size < 1024 ? `${file.size} B` : `${(file.size / 1024).toFixed(1)} KB`}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
});
