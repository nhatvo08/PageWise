"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Activity, Clock, Coins, RefreshCw, Sparkles } from "lucide-react";
import type { RunTraceRecord } from "@/core";
import { ContextInspectorSection } from "@/features/chat";
import { translations } from "@/lib/i18n/translations";

export interface MissionControlTraceTabProps {
  sessionId: string | null;
  streaming?: boolean;
  contextWindow?: number | null;
  locale: "vi" | "en";
}

function fmtTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

export function MissionControlTraceTab({
  sessionId,
  streaming,
  contextWindow,
  locale,
}: MissionControlTraceTabProps) {
  const t = translations[locale];
  const isVi = locale === "vi";
  const [traces, setTraces] = useState<RunTraceRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const request = useRef(0);
  const load = useCallback(async () => {
    const seq = ++request.current;
    if (!sessionId) {
      setTraces([]);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `/api/chat/traces?sessionId=${encodeURIComponent(sessionId)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = (await res.json()) as { traces?: RunTraceRecord[] };
        if (seq === request.current && Array.isArray(data.traces)) setTraces(data.traces);
      }
    } catch {
      // non-fatal
    } finally {
      if (seq === request.current) setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    void load();
  }, [load, streaming]);

  const totals = traces.reduce(
    (acc, tr) => ({
      inTok: acc.inTok + tr.inputTokens,
      outTok: acc.outTok + tr.outputTokens,
      cacheTok: acc.cacheTok + tr.cacheReadTokens,
      costUsd: acc.costUsd + tr.estimatedCostUsd,
    }),
    { inTok: 0, outTok: 0, cacheTok: 0, costUsd: 0 }
  );

  return (
    <div className="p-3.5 space-y-4 text-xs overflow-y-auto pw-chat-scroll h-full">
      {/* Session Totals Strip */}
      <div className="grid grid-cols-3 gap-2">
        <div
          className="rounded-xl border p-2.5"
          style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
        >
          <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
            {isVi ? "Tổng Token" : "Total Tokens"}
          </div>
          <div className="mt-0.5 font-mono font-semibold text-sm">
            {fmtTokens(totals.inTok + totals.outTok)}
          </div>
        </div>
        <div
          className="rounded-xl border p-2.5"
          style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
        >
          <div className="text-[10px] inline-flex items-center gap-1" style={{ color: "var(--text-muted)" }}>
            <Sparkles className="h-2.5 w-2.5" />
            <span>Cache Hit</span>
          </div>
          <div className="mt-0.5 font-mono font-semibold text-sm" style={{ color: "#10b981" }}>
            {fmtTokens(totals.cacheTok)}
          </div>
        </div>
        <div
          className="rounded-xl border p-2.5"
          style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
        >
          <div className="text-[10px] inline-flex items-center gap-1" style={{ color: "var(--text-muted)" }}>
            <Coins className="h-2.5 w-2.5" />
            <span>{isVi ? "Chi phí ước tính" : "Est. Cost"}</span>
          </div>
          <div className="mt-0.5 font-mono font-semibold text-sm">
            ${totals.costUsd.toFixed(4)}
          </div>
        </div>
      </div>

      {/* Embedded Live Context Inspector */}
      {sessionId && (
        <div
          className="rounded-xl border p-3"
          style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        >
          <ContextInspectorSection
            sessionId={sessionId}
            contextWindow={contextWindow}
            locale={locale}
          />
        </div>
      )}

      {/* Durable Run Waterfall */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Activity className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
            <span>
              {t.chatMissionTraceRuns} ({traces.length})
            </span>
          </span>
          <button
            type="button"
            onClick={() => void load()}
            className="rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-secondary)]"
            title={isVi ? "Làm mới" : "Refresh"}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {traces.length === 0 ? (
          <p className="text-[11px] py-3 text-center" style={{ color: "var(--text-muted)" }}>
            {isVi
              ? "Chưa có lượt chạy bền vững nào được ghi nhận trong phiên này."
              : "No durable run traces recorded yet in this session."}
          </p>
        ) : (
          traces.map((tr) => {
            const totalMs =
              tr.finishedAt && tr.finishedAt >= tr.startedAt
                ? tr.finishedAt - tr.startedAt
                : 0;
            const maxStepMs = Math.max(
              1,
              ...(tr.steps ?? []).map((s) => s.durationMs)
            );
            return (
              <div
                key={tr.id}
                className="rounded-xl border p-2.5 space-y-2"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="rounded px-1.5 py-0.5 font-mono text-[9.5px] uppercase"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent)",
                      }}
                    >
                      {tr.executionMode}
                    </span>
                    <span className="font-mono text-[10.5px] truncate">
                      {tr.totalSteps} {isVi ? "bước" : "steps"}
                    </span>
                    {tr.compactionCount > 0 && (
                      <span className="text-[9.5px]" style={{ color: "var(--text-muted)" }}>
                        · compacted
                      </span>
                    )}
                  </div>
                  <div
                    className="flex items-center gap-2 font-mono text-[10px] shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <span className="inline-flex items-center gap-0.5">
                      <Clock className="h-3 w-3" />
                      {(totalMs / 1000).toFixed(1)}s
                    </span>
                    <span>{fmtTokens(tr.inputTokens + tr.outputTokens)} tok</span>
                  </div>
                </div>

                {tr.steps && tr.steps.length > 0 && (
                  <div className="space-y-1">
                    {tr.steps.map((s) => (
                      <div key={s.id} className="space-y-0.5">
                        <div className="flex items-center justify-between gap-2 text-[10.5px]">
                          <span className="truncate font-mono">
                            [{s.kind}] {s.name}
                          </span>
                          <span
                            className="font-mono text-[9.5px] shrink-0"
                            style={{
                              color: s.status === "error" ? "var(--danger)" : "var(--text-muted)",
                            }}
                          >
                            {s.durationMs}ms
                          </span>
                        </div>
                        <div
                          className="h-1 w-full rounded-full overflow-hidden"
                          style={{ backgroundColor: "var(--bg-secondary)" }}
                        >
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.max(4, Math.round((s.durationMs / maxStepMs) * 100))}%`,
                              backgroundColor:
                                s.status === "error" ? "var(--danger)" : "var(--accent)",
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
