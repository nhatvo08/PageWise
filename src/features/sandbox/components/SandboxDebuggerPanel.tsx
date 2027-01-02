"use client";

import React, { useState } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  Bug,
  Play,
  Square,
  Trash2,
} from "lucide-react";
import type { PythonDebugPausedState } from "../ide-schemas";

interface SandboxDebuggerPanelProps {
  locale: "vi" | "en";
  pausedState: PythonDebugPausedState | null;
  breakpoints: Record<string, number[]>;
  running: boolean;
  onStartDebug: () => void;
  onDebugCommand: (cmd: "continue" | "next" | "step" | "return" | "stop") => void;
  onClearBreakpoints: () => void;
  onJumpToFileLine?: (file: string, line: number) => void;
}

export const SandboxDebuggerPanel = React.memo(function SandboxDebuggerPanel({
  locale,
  pausedState,
  breakpoints,
  running,
  onStartDebug,
  onDebugCommand,
  onClearBreakpoints,
  onJumpToFileLine,
}: SandboxDebuggerPanelProps) {
  const [selectedFrameIdx, setSelectedFrameIdx] = useState(0);

  const activeFrame = pausedState?.frames[selectedFrameIdx] ?? pausedState?.frames[0] ?? null;
  const totalBps = Object.values(breakpoints).reduce((sum, list) => sum + list.length, 0);

  return (
    <div className="flex h-full flex-col text-xs">
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-2.5 py-1.5 shrink-0"
        style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-1">
          {!pausedState ? (
            <button
              type="button"
              disabled={running}
              onClick={onStartDebug}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-45"
              style={{ backgroundColor: "var(--accent)", color: "var(--accent-foreground)" }}
            >
              <Bug className="h-3.5 w-3.5" />
              <span>{locale === "vi" ? "Bắt đầu Debug" : "Start Debug"}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onDebugCommand("continue")}
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer hover:border-[var(--accent)]"
                style={{ borderColor: "var(--border-subtle)", color: "var(--accent)" }}
                title="Continue (F5)"
              >
                <Play className="h-3 w-3" />
                <span>Continue</span>
              </button>
              <button
                type="button"
                onClick={() => onDebugCommand("next")}
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] cursor-pointer hover:border-[var(--accent)]"
                style={{ borderColor: "var(--border-subtle)" }}
                title="Step Over (F10)"
              >
                <ArrowRight className="h-3 w-3" />
                <span>Over</span>
              </button>
              <button
                type="button"
                onClick={() => onDebugCommand("step")}
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] cursor-pointer hover:border-[var(--accent)]"
                style={{ borderColor: "var(--border-subtle)" }}
                title="Step Into (F11)"
              >
                <ArrowDownToLine className="h-3 w-3" />
                <span>Into</span>
              </button>
              <button
                type="button"
                onClick={() => onDebugCommand("return")}
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] cursor-pointer hover:border-[var(--accent)]"
                style={{ borderColor: "var(--border-subtle)" }}
                title="Step Out (Shift+F11)"
              >
                <ArrowUpFromLine className="h-3 w-3" />
                <span>Out</span>
              </button>
              <button
                type="button"
                onClick={() => onDebugCommand("stop")}
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] cursor-pointer"
                style={{ borderColor: "var(--danger)", color: "var(--danger)" }}
                title="Stop Debugging"
              >
                <Square className="h-3 w-3" />
                <span>Stop</span>
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 text-[11px]" style={{ color: "var(--text-muted)" }}>
          <span>
            {totalBps} {locale === "vi" ? "điểm dừng" : "breakpoint(s)"}
          </span>
          {totalBps > 0 && (
            <button
              type="button"
              onClick={onClearBreakpoints}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 cursor-pointer hover:bg-[var(--bg-elevated)]"
              title={locale === "vi" ? "Xóa tất cả điểm dừng" : "Clear all breakpoints"}
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {!pausedState ? (
        <div className="flex-1 overflow-auto p-3 space-y-2.5">
          <p className="text-[11.5px]" style={{ color: "var(--text-muted)" }}>
            {locale === "vi"
              ? "Nhấn vào cột bên trái số dòng trong Editor để đặt chấm đỏ Breakpoint, sau đó nhấn Bắt đầu Debug để chạy từng dòng và soi biến cục bộ."
              : "Click the gutter left of line numbers in the Editor to toggle red Breakpoints, then click Start Debug to step through execution and inspect local frames."}
          </p>
          {totalBps > 0 && (
            <div className="space-y-1">
              <div className="text-[10.5px] font-semibold uppercase" style={{ color: "var(--text-muted)" }}>
                Breakpoints
              </div>
              {Object.entries(breakpoints).map(([file, lines]) =>
                lines.map((ln) => (
                  <button
                    key={`${file}:${ln}`}
                    type="button"
                    onClick={() => onJumpToFileLine?.(file, ln)}
                    className="flex w-full items-center gap-2 rounded-lg border px-2.5 py-1 text-left font-mono text-[11px] cursor-pointer hover:border-[var(--accent)]"
                    style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
                  >
                    <span className="text-red-500">●</span>
                    <span>
                      {file}:{ln}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="grid flex-1 min-h-0 grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--border-subtle)] overflow-hidden">
          <div className="overflow-y-auto p-2 space-y-1">
            <div className="text-[10.5px] font-semibold uppercase px-1" style={{ color: "var(--text-muted)" }}>
              Call Stack ({pausedState.reason})
            </div>
            {pausedState.exceptionText && (
              <div className="rounded-lg p-2 font-mono text-[11px]" style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger)" }}>
                {pausedState.exceptionText}
              </div>
            )}
            {pausedState.frames.map((frame, i) => (
              <button
                key={`${frame.file}:${frame.line}:${i}`}
                type="button"
                onClick={() => {
                  setSelectedFrameIdx(i);
                  onJumpToFileLine?.(frame.file, frame.line);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left font-mono text-[11px] cursor-pointer"
                style={{
                  backgroundColor: i === selectedFrameIdx ? "var(--accent-soft)" : "transparent",
                  color: i === selectedFrameIdx ? "var(--accent)" : "var(--text-primary)",
                }}
              >
                <span className="truncate font-medium">{frame.functionName}</span>
                <span className="opacity-70 shrink-0">
                  {frame.file}:{frame.line}
                </span>
              </button>
            ))}
          </div>

          <div className="overflow-y-auto p-2 space-y-1">
            <div className="text-[10.5px] font-semibold uppercase px-1" style={{ color: "var(--text-muted)" }}>
              Locals ({activeFrame?.locals.length ?? 0})
            </div>
            {activeFrame?.locals.length ? (
              activeFrame.locals.map((v) => (
                <div
                  key={v.name}
                  className="flex items-start justify-between gap-2 rounded-md px-2 py-1 font-mono text-[11px] hover:bg-[var(--bg-secondary)]"
                >
                  <span className="font-semibold shrink-0" style={{ color: "var(--accent)" }}>
                    {v.name}
                  </span>
                  <span className="truncate opacity-85" title={v.repr}>
                    {v.repr}
                  </span>
                </div>
              ))
            ) : (
              <div className="px-2 py-3 text-[11px]" style={{ color: "var(--text-muted)" }}>
                {locale === "vi" ? "Không có biến cục bộ." : "No local variables."}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
});
