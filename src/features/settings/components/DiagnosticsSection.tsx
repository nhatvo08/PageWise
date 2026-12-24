"use client";

import { ClipperSection } from "./ClipperSection";
import { DataBackupSection } from "./DataBackupSection";
import React, { useCallback, useEffect, useState } from "react";
import { Activity, Database, Flag, RefreshCw, ShieldAlert } from "lucide-react";
import { EXPERIMENTAL_FLAG_CATALOG } from "../ai-routing-types";
import {
  fetchDiagnosticsLogsApi,
  fetchDiagnosticsSummaryApi,
  manageDiagnosticsLogsApi,
  type DiagnosticsLogItem,
  type DiagnosticsSummaryData,
} from "../diagnostics-api";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import type { AppSettingsValues, SaveIndicatorState } from "../types";
import { DiagnosticsLogsTable } from "./DiagnosticsLogsTable";
import { SaveStatusBadge } from "./SaveStatusBadge";

export interface DiagnosticsSectionProps {
  locale: "vi" | "en";
  appSettings: AppSettingsValues;
  saveStatus: SaveIndicatorState;
  onUpdate: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
}

export function DiagnosticsSection({
  locale,
  appSettings,
  saveStatus,
  onUpdate,
}: DiagnosticsSectionProps) {
  const isVi = locale === "vi";
  const [summary, setSummary] = useState<DiagnosticsSummaryData | null>(null);
  const [logs, setLogs] = useState<DiagnosticsLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [taskFilter, setTaskFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [clearingLogs, setClearingLogs] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sum, list] = await Promise.all([
        fetchDiagnosticsSummaryApi(),
        fetchDiagnosticsLogsApi({
          task: taskFilter,
          status: statusFilter,
          search,
          limit: 100,
        }),
      ]);
      setSummary(sum);
      setLogs(list);
    } finally {
      setLoading(false);
    }
  }, [taskFilter, statusFilter, search]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handlePrune = async () => {
    await manageDiagnosticsLogsApi("prune");
    await loadAll();
  };

  const handleClear = () => {
    setClearConfirmOpen(true);
  };

  const confirmClearLogs = async () => {
    setClearingLogs(true);
    try {
      await manageDiagnosticsLogsApi("clear");
      await loadAll();
      setClearConfirmOpen(false);
    } finally {
      setClearingLogs(false);
    }
  };

  const toggleFlag = (flagId: string) => {
    const current = appSettings.experimentalFlags[flagId] ?? false;
    onUpdate(
      {
        experimentalFlags: {
          ...appSettings.experimentalFlags,
          [flagId]: !current,
        },
      },
      { immediate: true }
    );
  };

  return (
    <div className="space-y-5">
      <DataBackupSection />
      <ClipperSection />
      {/* KPI Cards */}
      <section
        className="rounded-xl border p-5 space-y-4"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4" style={{ color: "var(--accent)" }} />
            <h2 className="text-base font-semibold">
              {isVi ? "Tổng quan Token, Chi phí & Chẩn đoán" : "Token, Cost & Diagnostics Overview"}
            </h2>
            <SaveStatusBadge status={saveStatus} />
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer hover:bg-[var(--bg-secondary)]"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{isVi ? "Làm mới" : "Refresh"}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {[
            {
              label: isVi ? "Tổng yêu cầu" : "Total requests",
              value: summary ? String(summary.totals.requests) : "—",
              sub: summary ? `${summary.totals.ok} ok · ${summary.totals.errors} err` : "",
            },
            {
              label: isVi ? "Độ trễ TB" : "Avg latency",
              value: summary ? `${summary.totals.avgLatencyMs}ms` : "—",
              sub: summary ? `${summary.totals.fallbacks} fallbacks` : "",
            },
            {
              label: isVi ? "Tổng Token" : "Total tokens",
              value: summary
                ? (summary.totals.inputTokens + summary.totals.outputTokens).toLocaleString()
                : "—",
              sub: summary
                ? `${summary.totals.inputTokens.toLocaleString()} in / ${summary.totals.outputTokens.toLocaleString()} out`
                : "",
            },
            {
              label: isVi ? "Chi phí ước tính" : "Est. cost (USD)",
              value: summary ? `$${summary.totals.estimatedCostUsd.toFixed(4)}` : "—",
              sub: isVi ? "Theo bảng giá tham chiếu" : "Reference estimate",
            },
          ].map((card) => (
            <div
              key={card.label}
              className="rounded-lg border p-3"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {card.label}
              </div>
              <div className="mt-1 text-base font-bold font-mono">{card.value}</div>
              {card.sub && (
                <div className="mt-0.5 text-[10px] font-mono" style={{ color: "var(--text-muted)" }}>
                  {card.sub}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Privacy & Retention */}
        <div
          className="rounded-lg border p-3.5 space-y-3"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <label className="flex items-start gap-2.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={appSettings.diagDebugPayloadLogging}
              onChange={(e) =>
                onUpdate(
                  { diagDebugPayloadLogging: e.target.checked },
                  { immediate: true }
                )
              }
              className="mt-0.5 accent-[var(--accent)]"
            />
            <span>
              <span className="font-semibold inline-flex items-center gap-1.5">
                <ShieldAlert className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                <span>
                  {isVi
                    ? "Ghi nội dung chi tiết (Debug Payload Logging)"
                    : "Record prompt/response previews (Debug mode)"}
                </span>
              </span>
              <span className="block mt-0.5 text-[11px]" style={{ color: "var(--text-muted)" }}>
                {isVi
                  ? "Mặc định tắt để bảo vệ quyền riêng tư. Khi bật, mọi API key & secret vẫn tự động bị che (***REDACTED***)."
                  : "Off by default for privacy. Even when enabled, API keys and secrets are automatically redacted."}
              </span>
            </span>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1 text-xs">
              <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
                {isVi ? "Thời gian lưu log (ngày)" : "Log retention (days)"}
              </span>
              <input
                type="number"
                min={1}
                max={90}
                value={appSettings.diagLogRetentionDays}
                onChange={(e) =>
                  onUpdate({
                    diagLogRetentionDays: Math.max(
                      1,
                      Math.min(90, Math.trunc(Number(e.target.value) || 7))
                    ),
                  })
                }
                className="w-full rounded-lg border px-3 py-1.5 text-xs font-mono outline-none"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
                {isVi ? "Số bản ghi tối đa" : "Max retained entries"}
              </span>
              <input
                type="number"
                min={50}
                max={5000}
                step={50}
                value={appSettings.diagLogMaxEntries}
                onChange={(e) =>
                  onUpdate({
                    diagLogMaxEntries: Math.max(
                      50,
                      Math.min(5000, Math.trunc(Number(e.target.value) || 500))
                    ),
                  })
                }
                className="w-full rounded-lg border px-3 py-1.5 text-xs font-mono outline-none"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </label>
          </div>
        </div>
      </section>

      {/* Feature Flags */}
      <section
        className="rounded-xl border p-5 space-y-3"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-2">
          <Flag className="h-4 w-4" style={{ color: "var(--accent)" }} />
          <h3 className="text-sm font-semibold">
            {isVi ? "Experimental Feature Flags" : "Experimental Feature Flags"}
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {EXPERIMENTAL_FLAG_CATALOG.map((flag) => {
            const enabled = appSettings.experimentalFlags[flag.id] ?? flag.defaultValue;
            return (
              <label
                key={flag.id}
                className="rounded-lg border p-3 flex items-start gap-2.5 cursor-pointer text-xs"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: enabled ? "var(--accent)" : "var(--border-subtle)",
                }}
              >
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={() => toggleFlag(flag.id)}
                  className="mt-0.5 accent-[var(--accent)]"
                />
                <span>
                  <span className="font-semibold block">
                    {isVi ? flag.labelVi : flag.labelEn}
                  </span>
                  <span className="block mt-0.5 text-[11px]" style={{ color: "var(--text-muted)" }}>
                    {isVi ? flag.descVi : flag.descEn}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </section>

      {/* DB / Index Stats */}
      {summary && (
        <section
          className="rounded-xl border p-5 space-y-3"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4" style={{ color: "var(--accent)" }} />
            <h3 className="text-sm font-semibold">
              {isVi ? "Sức khỏe dữ liệu & chỉ mục SQLite" : "SQLite Data & Index Health"}
            </h3>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {Object.entries(summary.dbStats).map(([key, count]) => (
              <div
                key={key}
                className="rounded-lg border px-3 py-2 flex items-center justify-between gap-2 text-[11px]"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <span className="truncate font-mono" style={{ color: "var(--text-secondary)" }}>
                  {key}
                </span>
                <span className="font-mono font-semibold">{count}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Logs Table */}
      <DiagnosticsLogsTable
        locale={locale}
        logs={logs}
        loading={loading}
        taskFilter={taskFilter}
        statusFilter={statusFilter}
        search={search}
        onTaskFilterChange={setTaskFilter}
        onStatusFilterChange={setStatusFilter}
        onSearchChange={setSearch}
        onPrune={() => void handlePrune()}
        onClear={handleClear}
      />

      <ConfirmDialog
        open={clearConfirmOpen}
        title={isVi ? "Xóa toàn bộ nhật ký AI?" : "Clear all AI request logs?"}
        description={
          isVi
            ? "Thao tác này sẽ xóa toàn bộ lịch sử nhật ký yêu cầu AI hiện có."
            : "This will permanently remove all stored AI request logs."
        }
        confirmLabel={isVi ? "Xóa nhật ký" : "Clear logs"}
        cancelLabel={isVi ? "Hủy" : "Cancel"}
        danger
        loading={clearingLogs}
        onCancel={() => {
          if (!clearingLogs) setClearConfirmOpen(false);
        }}
        onConfirm={() => void confirmClearLogs()}
      />
    </div>
  );
}
