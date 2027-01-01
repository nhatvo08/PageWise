"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  FileDiff,
  GitBranch,
  RefreshCw,
  Square,
  Trash2,
  XCircle,
} from "lucide-react";
import type { SubagentRunRecord } from "@/core";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
import { dispatchSandboxChanged } from "@/features/sandbox";
import { translations } from "@/lib/i18n/translations";
import { MarkdownDiffView } from "./MarkdownDiffView";

export interface SubagentTranscriptViewProps {
  subagentId: string;
  sessionId?: string | null;
  projectId?: string | null;
  locale?: "vi" | "en";
  onApplied?: () => void;
}

function SubagentProposedDiffsSection({
  run,
  t,
  locale,
  busy,
  onPerformAction,
}: {
  run: SubagentRunRecord;
  t: (typeof translations)[keyof typeof translations];
  locale: "vi" | "en";
  busy: boolean;
  onPerformAction: (action: "apply_diff" | "discard_diff") => void;
}) {
  return (
    <div
      className="rounded-xl border p-2.5 space-y-2"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: run.diffStatus === "pending" ? "var(--accent)" : "var(--border-subtle)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <FileDiff className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span>
            {t.chatSubagentProposedDiffs} ({run.proposedDiffs.length})
          </span>
        </span>
        {run.diffStatus === "pending" ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => onPerformAction("apply_diff")}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: "var(--accent)", color: "#fff" }}
            >
              <Check className="h-3 w-3" />
              <span>{t.chatSubagentApplyDiff}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onPerformAction("discard_diff")}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] cursor-pointer disabled:opacity-50"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
            >
              <Trash2 className="h-3 w-3" />
              <span>{t.chatSubagentDiscardDiff}</span>
            </button>
          </div>
        ) : (
          <span
            className="inline-flex items-center gap-1 text-[10.5px] font-medium"
            style={{ color: run.diffStatus === "applied" ? "#10b981" : "var(--text-muted)" }}
          >
            {run.diffStatus === "applied" ? (
              <CheckCircle2 className="h-3 w-3" />
            ) : (
              <XCircle className="h-3 w-3" />
            )}
            <span>
              {run.diffStatus === "applied"
                ? t.chatSubagentDiffApplied
                : t.chatSubagentDiffDiscarded}
            </span>
          </span>
        )}
      </div>

      <div className="space-y-2">
        {run.proposedDiffs.map((diff) => (
          <div key={diff.relativePath} className="space-y-1">
            <div className="flex items-center gap-1.5 font-mono text-[10.5px]">
              <GitBranch className="h-3 w-3 shrink-0" style={{ color: "var(--accent)" }} />
              <span className="truncate">{diff.relativePath}</span>
              <span
                className="rounded px-1 text-[9.5px] uppercase"
                style={{ backgroundColor: "var(--bg-primary)", color: "var(--text-muted)" }}
              >
                {diff.status}
              </span>
            </div>
            <MarkdownDiffView
              before={diff.before ?? ""}
              after={diff.after ?? ""}
              locale={locale}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export function SubagentTranscriptView({
  subagentId,
  sessionId,
  projectId,
  locale = "vi",
  onApplied,
}: SubagentTranscriptViewProps) {
  const t = translations[locale];
  const isVi = locale === "vi";
  const [run, setRun] = useState<SubagentRunRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/chat/subagents/${encodeURIComponent(subagentId)}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        setError(isVi ? "Không tải được chi tiết Sub-agent." : "Could not load sub-agent trace.");
        return;
      }
      const data = (await res.json()) as { run?: SubagentRunRecord };
      if (data.run) setRun(data.run);
    } catch {
      setError(isVi ? "Lỗi kết nối." : "Network error.");
    } finally {
      setLoading(false);
    }
  }, [isVi, subagentId]);

  useEffect(() => {
    void load();
  }, [load]);

  const performAction = async (action: "apply_diff" | "discard_diff" | "abort") => {
    if (!run || busy) return;
    setBusy(true);
    setError(null);
    try {
      const body =
        action === "apply_diff"
          ? {
              action,
              sessionId: sessionId || run.parentSessionId,
              projectId: projectId ?? null,
            }
          : { action };
      const res = await fetch(`/api/chat/subagents/${encodeURIComponent(run.id)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        run?: SubagentRunRecord;
      };
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      if (data.run) setRun(data.run);
      if (action === "apply_diff") {
        dispatchSandboxChanged({ reason: "subagent_diff_applied" });
        onApplied?.();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="p-3 text-xs" style={{ color: "var(--text-muted)" }}>
        {isVi ? "Đang tải transcript Sub-agent..." : "Loading sub-agent transcript..."}
      </div>
    );
  }

  if (!run) {
    return (
      <div className="p-3 text-xs" style={{ color: "var(--text-muted)" }}>
        {error || (isVi ? "Không tìm thấy Sub-agent." : "Sub-agent not found.")}
      </div>
    );
  }

  return (
    <div className="space-y-3 text-xs">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span
            className="rounded-md px-1.5 py-0.5 font-mono text-[10px] uppercase"
            style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
          >
            {run.agentType}
          </span>
          <span className="font-semibold truncate" style={{ color: "var(--text-primary)" }}>
            {run.role}
          </span>
          {run.mode === "background" && (
            <span
              className="rounded-full px-1.5 py-0.5 text-[9.5px]"
              style={{ backgroundColor: "var(--bg-secondary)", color: "var(--text-muted)" }}
            >
              bg
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[10px]" style={{ color: "var(--text-muted)" }}>
            {(run.durationMs / 1000).toFixed(1)}s
            {run.inputTokens + run.outputTokens > 0
              ? ` · ${run.inputTokens + run.outputTokens} tok`
              : ""}
          </span>
          <button
            type="button"
            onClick={() => void load()}
            className="rounded p-1 cursor-pointer hover:bg-[var(--bg-secondary)]"
            title={isVi ? "Làm mới" : "Refresh"}
          >
            <RefreshCw className="h-3 w-3" />
          </button>
          {run.status === "running" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void performAction("abort")}
              className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] cursor-pointer"
              style={{ borderColor: "var(--danger)", color: "var(--danger)" }}
            >
              <Square className="h-2.5 w-2.5" />
              <span>{isVi ? "Dừng" : "Stop"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Tool Trace Pills */}
      {run.toolCalls.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {run.toolCalls.map((tc, i) => (
            <span
              key={`${tc.toolName}-${i}`}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-mono"
              style={{
                backgroundColor: "var(--bg-secondary)",
                color: tc.status === "error" ? "var(--danger)" : "var(--text-secondary)",
              }}
            >
              {tc.status === "done" ? "✓" : tc.status === "error" ? "✕" : "…"} {tc.label || tc.toolName}
            </span>
          ))}
        </div>
      )}

      {run.proposedDiffs.length > 0 && (
        <SubagentProposedDiffsSection
          run={run}
          t={t}
          locale={locale}
          busy={busy}
          onPerformAction={(act) => void performAction(act)}
        />
      )}

      {/* Conversation Transcript */}
      <div className="space-y-2">
        {run.messages.map((msg, idx) => (
          <div
            key={idx}
            className="rounded-xl border px-3 py-2"
            style={{
              backgroundColor:
                msg.role === "user" ? "var(--bg-secondary)" : "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div
              className="text-[10px] font-semibold uppercase mb-1"
              style={{ color: "var(--text-muted)" }}
            >
              {msg.role === "user" ? (isVi ? "Yêu cầu" : "Task") : run.role}
            </div>
            <div className="chat-prose text-[11.5px]">
              <RichMarkdown content={msg.text} />
            </div>
          </div>
        ))}
      </div>

      {error && (
        <p className="text-[11px]" style={{ color: "var(--danger)" }}>
          {error}
        </p>
      )}
    </div>
  );
}
