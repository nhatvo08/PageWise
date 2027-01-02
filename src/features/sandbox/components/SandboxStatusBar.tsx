"use client";

import React from "react";
import { Cpu, Gauge, MemoryStick, Terminal, Wand2, Zap } from "lucide-react";
import type { KernelStatsSnapshot, PythonEnvDescriptor } from "../ide-schemas";
import type { PythonEngineMode } from "../hooks/useSandboxWorkspaceHelpers";

interface SandboxStatusBarProps {
  locale: "vi" | "en";
  pythonEngine: PythonEngineMode;
  kernelStats: KernelStatsSnapshot | null;
  activeEnv: PythonEnvDescriptor | null;
  running: boolean;
  debugging: boolean;
  lastDurationMs: number | null;
  cursorPos: { line: number; col: number };
  isPythonActive: boolean;
  onOpenPackages: () => void;
  onFormatCode: () => void;
}

export const SandboxStatusBar = React.memo(function SandboxStatusBar({
  locale,
  pythonEngine,
  kernelStats,
  activeEnv,
  running,
  debugging,
  lastDurationMs,
  cursorPos,
  isPythonActive,
  onOpenPackages,
  onFormatCode,
}: SandboxStatusBarProps) {
  const isLocal = pythonEngine === "local";
  const statusDot = debugging
    ? "#f59e0b"
    : running
      ? "#3b82f6"
      : kernelStats?.alive
        ? "#10b981"
        : "#94a3b8";

  const statusText = debugging
    ? locale === "vi"
      ? "Debug đang tạm dừng"
      : "Debug Paused"
    : running
      ? locale === "vi"
        ? "Đang chạy..."
        : "Running..."
      : isLocal
        ? kernelStats?.alive
          ? locale === "vi"
            ? "Kernel Warm"
            : "Kernel Warm"
          : locale === "vi"
            ? "Native Sẵn sàng"
            : "Native Ready"
        : "Pyodide WASM";

  const duration = lastDurationMs ?? kernelStats?.lastDurationMs ?? null;

  return (
    <div
      className="flex items-center justify-between gap-2 border-t px-2.5 py-1 text-[10.5px] font-mono shrink-0 select-none overflow-x-auto"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
        color: "var(--text-muted)",
      }}
    >
      <div className="flex items-center gap-3 shrink-0">
        <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: "var(--text-primary)" }}>
          <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: statusDot }} />
          <span>{statusText}</span>
        </span>

        {isLocal && (
          <button
            type="button"
            onClick={onOpenPackages}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 cursor-pointer hover:bg-[var(--bg-secondary)]"
            style={{ color: activeEnv?.kind === "workspace_venv" ? "var(--accent)" : "var(--text-secondary)" }}
            title={activeEnv?.executable ?? "Select Python Environment"}
          >
            <Terminal className="h-3 w-3" />
            <span>
              {activeEnv?.label ??
                (kernelStats?.pythonVersion ? `Python ${kernelStats.pythonVersion}` : "Python 3")}
            </span>
          </button>
        )}

        {duration !== null && duration >= 0 && (
          <span className="inline-flex items-center gap-1" title="Last execution duration">
            <Zap className="h-3 w-3 text-amber-500" />
            <span>{duration}ms</span>
          </span>
        )}

        {isLocal && kernelStats && kernelStats.rssMb > 0 && (
          <span className="inline-flex items-center gap-1" title="Kernel RSS memory">
            <MemoryStick className="h-3 w-3" />
            <span>{kernelStats.rssMb.toFixed(1)} MB</span>
          </span>
        )}

        {isLocal && kernelStats && kernelStats.executionCount > 0 && (
          <span className="hidden md:inline-flex items-center gap-1" title="Warm executions">
            <Gauge className="h-3 w-3" />
            <span>#{kernelStats.executionCount}</span>
          </span>
        )}
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {isPythonActive && isLocal && (
          <button
            type="button"
            onClick={onFormatCode}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 cursor-pointer hover:bg-[var(--bg-secondary)]"
            style={{ color: "var(--text-secondary)" }}
            title="Format Python (Shift+Alt+F)"
          >
            <Wand2 className="h-3 w-3" />
            <span>{activeEnv?.tools.ruff ? "Ruff" : "Format"}</span>
          </button>
        )}
        {activeEnv?.tools.jedi && isPythonActive && (
          <span className="hidden sm:inline-flex items-center gap-1 text-emerald-500" title="Jedi IntelliSense active">
            <Cpu className="h-3 w-3" />
            <span>Jedi</span>
          </span>
        )}
        <span>
          Ln {cursorPos.line}, Col {cursorPos.col}
        </span>
      </div>
    </div>
  );
});
