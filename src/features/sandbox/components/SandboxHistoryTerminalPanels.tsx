"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import { translations } from "@/lib/i18n/translations";
import type {
  SandboxCapabilitiesStatus,
  SandboxRunRecord,
  SandboxSnapshotItem,
} from "../schemas";
import type { SandboxConsoleEntry } from "../hooks/useSandboxWorkspace";

export function SandboxLocalTerminalTab({
  locale,
  capabilities,
  consoleLogs,
  running,
  onRunLocalCommand,
}: {
  locale: "vi" | "en";
  capabilities: SandboxCapabilitiesStatus;
  consoleLogs: SandboxConsoleEntry[];
  running: boolean;
  onRunLocalCommand: (cmd: string) => void;
}) {
  const t = translations[locale];
  const [localCmd, setLocalCmd] = useState("");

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!localCmd.trim() || running) return;
    onRunLocalCommand(localCmd);
    setLocalCmd("");
  };

  return (
    <div className="flex h-full flex-col p-3 gap-2.5 text-xs">
      <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
        {t.sandboxLocalHint} · Timeout: {capabilities.localTimeoutSec}s ·{" "}
        {capabilities.localAllowNetwork ? "Network ON" : "Network OFF"} ·{" "}
        {capabilities.localPythonAvailable
          ? `${t.sandboxLocalPythonReady} (${capabilities.localPythonVersion ?? "3.x"})`
          : t.sandboxLocalPythonMissing}
      </div>
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <input
          type="text"
          value={localCmd}
          onChange={(e) => setLocalCmd(e.target.value)}
          placeholder="node main.js / python analysis.py / dir"
          className="flex-1 rounded-xl border px-3 py-1.5 font-mono text-[12px] outline-none"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        />
        <button
          type="submit"
          disabled={running || !localCmd.trim()}
          className="rounded-xl px-3 py-1.5 text-[11.5px] font-semibold cursor-pointer disabled:opacity-50"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          {t.sandboxRun}
        </button>
      </form>
      <div
        className="flex-1 overflow-y-auto rounded-xl border p-2.5 font-mono text-[11.5px] space-y-1"
        style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-secondary)" }}
      >
        {consoleLogs
          .filter((l) => l.runtime === "local")
          .map((l) => (
            <pre
              key={l.id}
              className="m-0 whitespace-pre-wrap"
              style={{ color: l.level === "stderr" ? "var(--danger)" : "var(--text-primary)" }}
            >
              {l.text}
            </pre>
          ))}
      </div>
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
