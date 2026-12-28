"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, BarChart3, Coins, Cpu, RefreshCw } from "lucide-react";
import type { AppSettingsValues } from "@/features/settings";
import type { ChatUsageSummaryDTO } from "@/features/chat";

interface ChatSettingsUsageTabProps {
  appSettings: AppSettingsValues;
  locale: "vi" | "en";
  onUpdateSettings: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
}

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function formatUsd(n: number): string {
  if (n <= 0) return "$0.00";
  if (n < 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(2)}`;
}

function surfaceLabel(task: string, isVi: boolean): string {
  if (task === "readerChat") return isVi ? "Reader Chat (Tài liệu)" : "Reader Chat";
  if (task === "courseChat") return isVi ? "Course Chat (Khóa học)" : "Course Chat";
  if (task === "standaloneChat") return isVi ? "Chat AI độc lập" : "Standalone Chat";
  return task;
}

export function ChatSettingsUsageTab({
  appSettings,
  locale,
  onUpdateSettings,
}: ChatSettingsUsageTabProps) {
  const isVi = locale === "vi";
  const [days, setDays] = useState<7 | 30>(30);
  const [data, setData] = useState<ChatUsageSummaryDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [budgetDraft, setBudgetDraft] = useState(
    appSettings.chatRoutingConfig.monthlyBudgetUsd?.toString() ?? ""
  );

  const loadUsage = useCallback(async (rangeDays: number) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/chat/usage?days=${rangeDays}`);
      if (res.ok) {
        setData((await res.json()) as ChatUsageSummaryDTO);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsage(days);
  }, [days, loadUsage]);

  const handleSaveBudget = () => {
    const parsed = Number(budgetDraft);
    const nextBudget =
      budgetDraft.trim() && Number.isFinite(parsed) && parsed > 0
        ? Math.round(parsed * 100) / 100
        : null;
    onUpdateSettings(
      {
        chatRoutingConfig: {
          ...appSettings.chatRoutingConfig,
          monthlyBudgetUsd: nextBudget,
        },
      },
      { immediate: true }
    );
    void loadUsage(days);
  };

  const maxDayTokens = Math.max(
    1,
    ...(data?.byDay.map((d) => d.inputTokens + d.outputTokens) ?? [1])
  );
  const overBudget =
    data?.budgetUtilizationPct !== null &&
    data?.budgetUtilizationPct !== undefined &&
    data.budgetUtilizationPct >= 85;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-full border p-0.5 text-xs" style={{ borderColor: "var(--border-subtle)" }}>
          {([7, 30] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className="rounded-full px-3 py-1 font-medium cursor-pointer transition-colors"
              style={{
                backgroundColor: days === d ? "var(--accent-soft)" : "transparent",
                color: days === d ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              {isVi ? `${d} ngày` : `${d} days`}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void loadUsage(days)}
          className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs cursor-pointer hover:bg-[var(--bg-secondary)]"
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>{isVi ? "Làm mới" : "Refresh"}</span>
        </button>
      </div>

      {overBudget && data && (
        <div
          className="flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-xs"
          style={{
            backgroundColor: "var(--danger-soft)",
            borderColor: "var(--danger)",
            color: "var(--danger)",
          }}
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            {isVi
              ? `Chi phí ước tính (${formatUsd(data.totals.estimatedCostUsd)}) đã đạt ${data.budgetUtilizationPct}% ngân sách ${formatUsd(data.monthlyBudgetUsd ?? 0)}.`
              : `Estimated spend (${formatUsd(data.totals.estimatedCostUsd)}) reached ${data.budgetUtilizationPct}% of your ${formatUsd(data.monthlyBudgetUsd ?? 0)} budget.`}
          </span>
        </div>
      )}

      {/* KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl border p-3.5" style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}>
          <div className="flex items-center gap-1.5 text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
            <Coins className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>{isVi ? "Chi phí ước tính" : "Estimated cost"}</span>
          </div>
          <div className="mt-1.5 text-xl font-bold font-mono">
            {data ? formatUsd(data.totals.estimatedCostUsd) : "—"}
          </div>
          <div className="mt-0.5 text-[11px]" style={{ color: "var(--text-muted)" }}>
            {data ? `${data.totals.requests} ${isVi ? "lượt chat" : "chat turns"}` : ""}
          </div>
        </div>

        <div className="rounded-2xl border p-3.5" style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}>
          <div className="flex items-center gap-1.5 text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
            <BarChart3 className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>{isVi ? "Input / Output Tokens" : "Input / Output Tokens"}</span>
          </div>
          <div className="mt-1.5 text-lg font-bold font-mono">
            {data
              ? `${formatTokens(data.totals.inputTokens)} / ${formatTokens(data.totals.outputTokens)}`
              : "—"}
          </div>
          <div className="mt-0.5 text-[11px]" style={{ color: "var(--text-muted)" }}>
            {data
              ? `${isVi ? "Tổng" : "Total"} ${formatTokens(data.totals.inputTokens + data.totals.outputTokens)}`
              : ""}
          </div>
        </div>

        <div className="rounded-2xl border p-3.5 space-y-1.5" style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}>
          <div className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
            {isVi ? "Ngân sách cảnh báo (USD / kỳ)" : "Soft budget alert (USD)"}
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min="0"
              step="1"
              value={budgetDraft}
              onChange={(e) => setBudgetDraft(e.target.value)}
              placeholder={isVi ? "VD: 15" : "e.g. 15"}
              className="w-full rounded-lg border px-2 py-1 text-xs font-mono outline-none"
              style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
            />
            <button
              type="button"
              onClick={handleSaveBudget}
              className="rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer shrink-0"
              style={{ backgroundColor: "var(--accent)", color: "var(--accent-foreground)" }}
            >
              {isVi ? "Lưu" : "Save"}
            </button>
          </div>
        </div>
      </div>

      {/* Daily chart */}
      <section className="rounded-2xl border p-4 space-y-2.5" style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}>
        <div className="text-xs font-semibold">
          {isVi ? `Lưu lượng Token theo ngày (${days} ngày gần nhất)` : `Daily Token Volume (Last ${days} days)`}
        </div>
        {!data || data.byDay.length === 0 ? (
          <p className="text-xs py-4 text-center" style={{ color: "var(--text-muted)" }}>
            {isVi ? "Chưa có dữ liệu sử dụng Chat trong giai đoạn này." : "No chat usage recorded in this period."}
          </p>
        ) : (
          <div className="flex items-end gap-1 h-28 pt-2">
            {data.byDay.slice(-21).map((d) => {
              const total = d.inputTokens + d.outputTokens;
              const pct = Math.max(8, Math.round((total / maxDayTokens) * 100));
              return (
                <div
                  key={d.date}
                  className="flex-1 flex flex-col items-center gap-1 h-full justify-end group"
                  title={`${d.date}: ${formatTokens(total)} tok · ${formatUsd(d.estimatedCostUsd)} (${d.requests} req)`}
                >
                  <div
                    className="w-full rounded-t transition-opacity group-hover:opacity-100 opacity-80"
                    style={{ height: `${pct}%`, backgroundColor: "var(--accent)" }}
                  />
                  <span className="text-[9px] font-mono opacity-60 hidden sm:inline">
                    {d.date.slice(8)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Breakdown by Model & Surface */}
      {data && (data.byModel.length > 0 || data.bySurface.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-2xl border p-3.5 space-y-2" style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}>
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <Cpu className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>{isVi ? "Theo Model" : "By Model"}</span>
            </div>
            <div className="space-y-1.5 text-xs">
              {data.byModel.slice(0, 8).map((m) => (
                <div key={`${m.providerName}-${m.model}`} className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium" title={`${m.providerName} · ${m.model}`}>
                    {m.model}
                  </span>
                  <span className="font-mono text-[11px] shrink-0" style={{ color: "var(--text-muted)" }}>
                    {formatTokens(m.inputTokens + m.outputTokens)} · {formatUsd(m.estimatedCostUsd)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border p-3.5 space-y-2" style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}>
            <div className="text-xs font-semibold">
              {isVi ? "Theo bề mặt Chat" : "By Chat Surface"}
            </div>
            <div className="space-y-1.5 text-xs">
              {data.bySurface.map((s) => (
                <div key={s.task} className="flex items-center justify-between gap-2">
                  <span className="truncate">{surfaceLabel(s.task, isVi)}</span>
                  <span className="font-mono text-[11px] shrink-0" style={{ color: "var(--text-muted)" }}>
                    {s.requests} req · {formatUsd(s.estimatedCostUsd)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
