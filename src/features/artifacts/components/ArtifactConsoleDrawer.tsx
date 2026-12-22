"use client";

import React, { useState } from "react";
import { translations } from "@/lib/i18n/translations";
import { fieldStyle } from "./ArtifactControls";
import { Sparkles, Terminal, Trash2, X } from "lucide-react";

export interface ArtifactConsoleEntry {
  level: "log" | "warn" | "error";
  message: string;
  ts: number;
}

interface ArtifactConsoleDrawerProps {
  entries: ArtifactConsoleEntry[];
  locale: "vi" | "en";
  onClear: () => void;
  onClose: () => void;
  onAskAiFixErrors?: () => void;
}

export const ArtifactConsoleDrawer = React.memo(function ArtifactConsoleDrawer({
  entries,
  locale,
  onClear,
  onClose,
  onAskAiFixErrors,
}: ArtifactConsoleDrawerProps) {
  const isVi = locale === "vi";
  const [filter, setFilter] = useState("");
  const [level, setLevel] = useState("");
  const visible = entries.filter(e => (!level || level === e.level) && e.message.toLowerCase().includes(filter.toLowerCase()));
  const hasErrors = entries.some((e) => e.level === "error");

  return (
    <div
      className="flex h-40 flex-col border-t shrink-0"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: "var(--border-strong)",
      }}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1 text-[11px] shrink-0"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-1.5 font-mono font-semibold">
          <Terminal className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span>Console ({visible.length}/{entries.length})</span>
        </div>

        <input type="search" className={fieldStyle + " w-28 flex-1"} placeholder={translations[locale].studioFilter}
          value={filter} onChange={e => setFilter(e.target.value)}/>
        <select className={fieldStyle} value={level} aria-label="Console" onChange={e => setLevel(e.target.value)}>
          <option value="">*</option><option>log</option><option>warn</option><option>error</option>
        </select>
        <div className="flex items-center gap-1.5">
          {hasErrors && onAskAiFixErrors && (
            <button
              type="button"
              onClick={onAskAiFixErrors}
              className="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer"
              style={{
                borderColor: "var(--danger)",
                color: "var(--danger)",
                backgroundColor: "var(--bg-primary)",
              }}
            >
              <Sparkles className="h-3 w-3" />
              <span>{isVi ? "Nhờ AI sửa lỗi" : "Ask AI to fix"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClear}
            className="rounded p-1 cursor-pointer opacity-70 hover:opacity-100"
            title={isVi ? "Xóa log" : "Clear console"}
          >
            <Trash2 className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 cursor-pointer opacity-70 hover:opacity-100"
            title={isVi ? "Đóng Console" : "Close Console"}
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-2 font-mono text-[11px] space-y-1">
        {entries.length === 0 ? (
          <div className="opacity-50 px-1">
            {isVi ? "Chưa có log từ sandbox." : "No console output yet."}
          </div>
        ) : (
          visible.map((entry, idx) => {
            const color =
              entry.level === "error"
                ? "var(--danger)"
                : entry.level === "warn"
                  ? "#d97706"
                  : "var(--text-primary)";
            const bg =
              entry.level === "error"
                ? "var(--danger-soft)"
                : entry.level === "warn"
                  ? "rgba(217, 119, 6, 0.1)"
                  : "transparent";

            return (
              <div
                key={`${entry.ts}-${idx}`}
                className="flex items-start gap-2 rounded px-1.5 py-0.5 whitespace-pre-wrap break-all"
                style={{ color, backgroundColor: bg }}
              >
                <span className="uppercase text-[9.5px] font-bold opacity-75 shrink-0 mt-0.5">
                  [{entry.level}]
                </span>
                <span>{entry.message}</span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
});
