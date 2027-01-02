"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  RotateCcw,
  ShieldAlert,
  Square,
  Trash2,
} from "lucide-react";
import { translations } from "@/lib/i18n/translations";
import { sendTerminalActionApi } from "../ide-api";
import { dispatchSandboxChanged } from "../runtimes/sandbox-events";
import type {
  SandboxCapabilitiesStatus,
  SandboxRunRecord,
  SandboxSnapshotItem,
} from "../schemas";
import type { SandboxConsoleEntry } from "../hooks/useSandboxWorkspaceHelpers";

const ANSI_COLORS: Record<number, string> = {
  30: "#64748b", 31: "#ef4444", 32: "#10b981", 33: "#f59e0b",
  34: "#3b82f6", 35: "#a855f7", 36: "#06b6d4", 37: "#e2e8f0",
  90: "#94a3b8", 91: "#f87171", 92: "#34d399", 93: "#fbbf24",
  94: "#60a5fa", 95: "#c084fc", 96: "#22d3ee", 97: "#f8fafc",
};

function renderAnsiText(text: string): React.ReactNode {
  const parts = text.split(/\x1b\[([0-9;]*)m/);
  if (parts.length === 1) return text;
  const nodes: React.ReactNode[] = [];
  let color: string | undefined;
  let bold = false;
  for (let i = 0; i < parts.length; i += 1) {
    if (i % 2 === 1) {
      const codes = parts[i].split(";").map((c) => Number.parseInt(c || "0", 10));
      for (const code of codes) {
        if (code === 0) { color = undefined; bold = false; }
        else if (code === 1) bold = true;
        else if (ANSI_COLORS[code]) color = ANSI_COLORS[code];
      }
    } else if (parts[i]) {
      nodes.push(
        <span key={i} style={{ color, fontWeight: bold ? 600 : undefined }}>
          {parts[i]}
        </span>
      );
    }
  }
  return nodes;
}

interface TermLine {
  id: string;
  type: "stdout" | "stderr" | "info" | "exit";
  text: string;
}

export function SandboxLocalTerminalTab({
  sessionId,
  projectId,
  locale,
  capabilities,
}: {
  sessionId: string;
  projectId?: string | null;
  locale: "vi" | "en";
  capabilities: SandboxCapabilitiesStatus;
  consoleLogs?: SandboxConsoleEntry[];
  running?: boolean;
  onRunLocalCommand?: (cmd: string) => void;
}) {
  const t = translations[locale];
  const [lines, setLines] = useState<TermLine[]>([]);
  const [cmdInput, setCmdInput] = useState("");
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const [histIdx, setHistIdx] = useState(-1);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!capabilities.localRuntimeAllowedByEnv || !capabilities.localRuntimeEnabled || !sessionId || sessionId === "draft") {
      return;
    }
    const qs = new URLSearchParams({ sessionId });
    if (projectId) qs.set("projectId", projectId);
    const es = new EventSource(`/api/sandbox/terminal?${qs.toString()}`);

    es.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data) as {
          type: "stdout" | "stderr" | "info" | "exit" | "synced_files";
          text?: string;
        };
        if (data.type === "synced_files") {
          dispatchSandboxChanged({ sessionId, reason: "terminal-sync" });
          return;
        }
        const lineType: TermLine["type"] = data.type;
        if (data.text) {
          const textVal = data.text;
          setLines((prev) => [
            ...prev.slice(-300),
            { id: `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, type: lineType, text: textVal },
          ]);
        }
      } catch {
        // ignore malformed sse chunk
      }
    };

    return () => {
      es.close();
    };
  }, [capabilities.localRuntimeAllowedByEnv, capabilities.localRuntimeEnabled, projectId, sessionId]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines]);

  if (!capabilities.localRuntimeAllowedByEnv) {
    return (
      <div className="p-3 text-xs">
        <div
          className="rounded-xl border p-3.5"
          style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-secondary)" }}
        >
          <div className="font-semibold flex items-center gap-1.5">
            <ShieldAlert className="h-4 w-4 text-amber-500" />
            <span>{t.sandboxLocalBlockedPublic}</span>
          </div>
        </div>
      </div>
    );
  }

  if (!capabilities.localRuntimeEnabled) {
    return (
      <div className="p-3 text-xs">
        <div
          className="rounded-xl border p-3.5 space-y-1.5"
          style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-secondary)" }}
        >
          <div className="font-semibold flex items-center gap-1.5">
            <ShieldAlert className="h-4 w-4 text-amber-500" />
            <span>{t.sandboxLocalDisabledTitle}</span>
          </div>
          <p style={{ color: "var(--text-muted)" }}>{t.sandboxLocalDisabledDesc}</p>
        </div>
      </div>
    );
  }

  const submitCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = cmdInput.trim();
    if (!trimmed) return;
    setErrMsg(null);
    setCmdHistory((prev) => [trimmed, ...prev.slice(0, 49)]);
    setHistIdx(-1);
    setCmdInput("");
    try {
      await sendTerminalActionApi({ action: "input", sessionId, projectId, data: trimmed });
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowUp" && cmdHistory.length > 0) {
      e.preventDefault();
      const next = Math.min(cmdHistory.length - 1, histIdx + 1);
      setHistIdx(next);
      setCmdInput(cmdHistory[next]);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (histIdx <= 0) {
        setHistIdx(-1);
        setCmdInput("");
      } else {
        const next = histIdx - 1;
        setHistIdx(next);
        setCmdInput(cmdHistory[next]);
      }
    }
  };

  return (
    <div className="flex h-full flex-col text-xs">
      <div
        className="flex items-center justify-between gap-2 border-b px-2.5 py-1 text-[10.5px] shrink-0"
        style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}
      >
        <span className="truncate">
          {t.sandboxLocalHint} · {capabilities.localAllowNetwork ? "Network ON" : "Network OFF"} ·{" "}
          {capabilities.localPythonAvailable
            ? `${t.sandboxLocalPythonReady} (${capabilities.localPythonVersion ?? "3.x"})`
            : t.sandboxLocalPythonMissing}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => void sendTerminalActionApi({ action: "interrupt", sessionId })}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 cursor-pointer hover:bg-[var(--bg-elevated)]"
            style={{ color: "var(--danger)" }}
            title="Send Ctrl+C"
          >
            <Square className="h-2.5 w-2.5 fill-current" />
            <span>Ctrl+C</span>
          </button>
          <button
            type="button"
            onClick={() => setLines([])}
            className="rounded p-1 cursor-pointer hover:bg-[var(--bg-elevated)]"
            title="Clear terminal"
          >
            <Trash2 className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => {
              setLines([]);
              void sendTerminalActionApi({ action: "restart", sessionId, projectId });
            }}
            className="rounded p-1 cursor-pointer hover:bg-[var(--bg-elevated)]"
            title="Restart shell"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto pw-chat-scroll-subtle p-2.5 font-mono text-[11.5px] leading-relaxed"
        style={{ backgroundColor: "var(--bg-primary)" }}
      >
        {lines.map((l) => (
          <pre
            key={l.id}
            className="m-0 whitespace-pre-wrap break-words"
            style={{
              color:
                l.type === "stderr"
                  ? "var(--danger)"
                  : l.type === "info"
                    ? "var(--accent)"
                    : "var(--text-primary)",
            }}
          >
            {renderAnsiText(l.text)}
          </pre>
        ))}
        {errMsg && (
          <div className="mt-1 text-[11px]" style={{ color: "var(--danger)" }}>
            {errMsg}
          </div>
        )}
      </div>

      <form
        onSubmit={submitCommand}
        className="flex items-center gap-2 border-t px-2.5 py-1.5 shrink-0"
        style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
      >
        <span className="font-mono text-[12px] font-bold" style={{ color: "var(--accent)" }}>
          $
        </span>
        <input
          type="text"
          value={cmdInput}
          onChange={(e) => setCmdInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="python main.py / pytest / uv pip list / dir"
          className="flex-1 bg-transparent font-mono text-[12px] outline-none"
          style={{ color: "var(--text-primary)" }}
        />
        <button
          type="submit"
          disabled={!cmdInput.trim()}
          className="rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-45"
          style={{ backgroundColor: "var(--accent)", color: "var(--accent-foreground)" }}
        >
          {t.sandboxRun}
        </button>
      </form>
    </div>
  );
}

export function SandboxHistoryTab({
  locale,
  snapshots,
  runs,
  onRestoreSnapshot,
  onClearRuns,
}: {
  locale: "vi" | "en";
  snapshots: SandboxSnapshotItem[];
  runs: SandboxRunRecord[];
  onRestoreSnapshot: (snapshotId: string) => void;
  onClearRuns: () => void;
}) {
  const t = translations[locale];

  return (
    <div className="h-full overflow-y-auto pw-chat-scroll-subtle p-3 space-y-4 text-xs">
      <section className="space-y-1.5">
        <h4 className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
          {t.sandboxSnapshotsTitle} ({snapshots.length})
        </h4>
        {snapshots.length === 0 ? (
          <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            {t.sandboxNoSnapshots}
          </p>
        ) : (
          <div className="space-y-1">
            {snapshots.map((snap) => (
              <div
                key={snap.id}
                className="flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5"
                style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-secondary)" }}
              >
                <div className="min-w-0">
                  <div className="truncate font-medium">{snap.label}</div>
                  <div className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                    {snap.source.toUpperCase()} · {snap.fileCount} files ·{" "}
                    {new Date(snap.createdAt).toLocaleTimeString()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRestoreSnapshot(snap.id)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-medium cursor-pointer hover:border-[var(--accent)]"
                  style={{ borderColor: "var(--border-subtle)", color: "var(--accent)" }}
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{t.sandboxRestore}</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-1.5">
        <div className="flex items-center justify-between">
          <h4 className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
            {t.sandboxRunsTitle} ({runs.length})
          </h4>
          {runs.length > 0 && (
            <button
              type="button"
              onClick={onClearRuns}
              className="text-[10.5px] cursor-pointer hover:underline"
              style={{ color: "var(--text-muted)" }}
            >
              {t.sandboxClearRuns}
            </button>
          )}
        </div>
        {runs.map((r) => (
          <div
            key={r.id}
            className="rounded-xl border px-2.5 py-1.5 space-y-0.5"
            style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-secondary)" }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-medium">
                {r.outcome === "ok" ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5" style={{ color: "var(--danger)" }} />
                )}
                <span className="font-mono">{r.runtime}</span>
                {r.entryFile && <span className="opacity-70">· {r.entryFile}</span>}
              </span>
              <span className="inline-flex items-center gap-1 text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                <Clock className="h-3 w-3" />
                {r.durationMs}ms · {r.trigger.toUpperCase()}
              </span>
            </div>
            {(r.stdout || r.stderr) && (
              <pre
                className="m-0 line-clamp-2 font-mono text-[11px] opacity-80 whitespace-pre-wrap"
                style={{ color: r.stderr ? "var(--danger)" : "var(--text-secondary)" }}
              >
                {r.stderr || r.stdout}
              </pre>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
