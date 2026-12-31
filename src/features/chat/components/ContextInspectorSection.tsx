"use client";

import React, { useEffect, useState } from "react";
import { Database, Layers, ShieldCheck, Sparkles } from "lucide-react";
import type { ContextInspectionReport } from "@/core";
import { translations } from "@/lib/i18n/translations";

export interface ContextInspectorSectionProps {
  sessionId: string;
  contextWindow?: number | null;
  locale: "vi" | "en";
}

const BUCKET_COLORS: Record<string, string> = {
  static_system: "#6366f1",
  rules: "#8b5cf6",
  memories: "#ec4899",
  rag: "#06b6d4",
  workspace_files: "#10b981",
  history: "#f59e0b",
  tool_outputs: "#ef4444",
};

function fmtTok(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

export function ContextInspectorSection({
  sessionId,
  contextWindow,
  locale,
}: ContextInspectorSectionProps) {
  const t = translations[locale];
  const [report, setReport] = useState<ContextInspectionReport | null>(null);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ sessionId, locale });
    if (contextWindow) params.set("contextWindow", String(contextWindow));
    void fetch(`/api/chat/context-inspect?${params.toString()}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { report?: ContextInspectionReport } | null) => {
        if (active && data?.report) setReport(data.report);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [sessionId, contextWindow, locale]);

  if (!report) return null;

  const nonZeroBuckets = report.buckets.filter((b) => b.tokens > 0);

  return (
    <div
      className="pt-2 border-t space-y-2 text-[10.5px]"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 font-semibold" style={{ color: "var(--text-primary)" }}>
          <Layers className="h-3 w-3" style={{ color: "var(--accent)" }} />
          <span>{t.chatContextBreakdown}</span>
        </span>
        <span
          className="font-mono text-[9.5px] rounded px-1.5 py-0.5"
          style={{
            backgroundColor: "var(--bg-secondary)",
            color: "var(--text-muted)",
          }}
          title={t.chatContextCachePrefixHint}
        >
          prefix #{report.staticPrefixHash}
        </span>
      </div>

      {/* Stacked proportion bar */}
      <div
        className="flex h-2 w-full overflow-hidden rounded-full"
        style={{ backgroundColor: "var(--bg-secondary)" }}
      >
        {nonZeroBuckets.map((b) => (
          <div
            key={b.id}
            style={{
              width: `${Math.max(2, b.percent)}%`,
              backgroundColor: BUCKET_COLORS[b.id] ?? "var(--accent)",
            }}
            title={`${locale === "vi" ? b.labelVi : b.labelEn}: ${fmtTok(b.tokens)} tok (${b.percent}%)`}
          />
        ))}
      </div>

      <div className="grid grid-cols-2 gap-x-2 gap-y-1">
        {nonZeroBuckets.map((b) => (
          <div key={b.id} className="flex items-center justify-between gap-1 min-w-0">
            <span className="inline-flex items-center gap-1 truncate" style={{ color: "var(--text-secondary)" }}>
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: BUCKET_COLORS[b.id] ?? "var(--accent)" }}
              />
              <span className="truncate">{locale === "vi" ? b.labelVi : b.labelEn}</span>
            </span>
            <span className="font-mono text-[9.5px] shrink-0" style={{ color: "var(--text-muted)" }}>
              {fmtTok(b.tokens)}
            </span>
          </div>
        ))}
      </div>

      <div
        className="flex flex-wrap items-center justify-between gap-1.5 pt-1 text-[10px]"
        style={{ color: "var(--text-muted)" }}
      >
        <span className="inline-flex items-center gap-1">
          <ShieldCheck className="h-3 w-3" />
          <span>
            {report.loadedRules.length} {t.chatContextRulesCount}
          </span>
        </span>
        <span className="inline-flex items-center gap-1">
          <Database className="h-3 w-3" />
          <span>
            {report.loadedMemoriesCount} {t.chatContextMemoriesCount}
          </span>
        </span>
        {report.cacheReadTokens > 0 && (
          <span className="inline-flex items-center gap-1 font-mono" style={{ color: "#10b981" }}>
            <Sparkles className="h-3 w-3" />
            <span>
              {fmtTok(report.cacheReadTokens)} {t.chatContextCacheHit}
            </span>
          </span>
        )}
      </div>
    </div>
  );
}
